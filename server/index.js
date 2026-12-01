import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import { randomBytes } from 'node:crypto';
import { PrismaClient } from '@prisma/client';

const app = express();
const port = Number(process.env.PORT || 3001);
const jwtSecret = process.env.JWT_SECRET || 'presencehub-development-secret';
app.use(cors());
app.use(express.json({ limit: '32kb' }));

const workspaceFeatureKeys = ['sessionsEnabled', 'qrAttendanceEnabled', 'automaticAbsencesEnabled', 'reportsEnabled', 'justificationsEnabled', 'attendanceAlertsEnabled', 'recurringSessionsEnabled'];
const demoWorkspaces = [
  { id: 1, code: 'etablissement-demo', name: 'Établissement Démo', type: 'school', active: true, sessionsEnabled: true, qrAttendanceEnabled: true, automaticAbsencesEnabled: true, reportsEnabled: true, justificationsEnabled: true, attendanceAlertsEnabled: true, recurringSessionsEnabled: true },
  { id: 2, code: 'centre-formation-demo', name: 'Centre de formation Démo', type: 'training_center', active: true, sessionsEnabled: true, qrAttendanceEnabled: true, automaticAbsencesEnabled: true, reportsEnabled: true, justificationsEnabled: true, attendanceAlertsEnabled: true, recurringSessionsEnabled: true }
];
const demoEntities = [
  { id: 1, firstName: 'Amina', lastName: 'Diallo', entityType: 'student', groupName: 'Terminale S', email: 'amina@example.local', workspaceId: 1, active: true },
  { id: 2, firstName: 'Thomas', lastName: 'Bernard', entityType: 'student', groupName: '2nde A', email: 'thomas@example.local', workspaceId: 1, active: true },
  { id: 3, firstName: 'Nadia', lastName: 'Martin', entityType: 'staff', groupName: 'Enseignante · Mathématiques', email: 'nadia@example.local', workspaceId: 1, active: true },
  { id: 4, firstName: 'Karim', lastName: 'Ouedraogo', entityType: 'training', groupName: 'Formation Excel avancé', email: 'karim@example.local', workspaceId: 2, active: true }
];
const demoGroupNames = [...new Set(demoEntities.map((entity) => `${entity.entityType}:${entity.groupName}`))];
const demoGroups = demoGroupNames.map((value, index) => {
  const [entityType, name] = value.split(':');
  const code = `${entityType}-${name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
  const workspaceId = entityType === 'training' ? 2 : 1;
  return { id: index + 1, code, name, entityType, academicYear: entityType === 'student' ? '2026-2027' : null, description: '', workspaceId, active: true };
});
for (const entity of demoEntities) {
  entity.groupId = demoGroups.find((group) => group.entityType === entity.entityType && group.name === entity.groupName)?.id || null;
}
const demoUsers = [
  { id: 1, name: 'Sophie Laurent', email: 'admin@presencehub.local', passwordHash: null, role: 'admin' },
  { id: 2, name: 'Utilisateur Démo', email: 'user@presencehub.local', passwordHash: null, role: 'user', workspaceId: 1 }
];
const demoAttendance = new Map();
const demoSessions = [];
const demoSchedules = [];
const demoJustifications = [];
const demoNotifications = [];
let nextEntityId = 5;
let nextUserId = 3;
let nextGroupId = demoGroups.length + 1;
let nextWorkspaceId = demoWorkspaces.length + 1;
let nextSessionId = 1;
let nextScheduleId = 1;
let nextJustificationId = 1;
let nextNotificationId = 1;
const databaseUrl = process.env.DATABASE_URL || (
  process.env.MYSQL_HOST
    ? `mysql://${encodeURIComponent(process.env.MYSQL_USER || '')}:${encodeURIComponent(process.env.MYSQL_PASSWORD || '')}@${process.env.MYSQL_HOST}:${Number(process.env.MYSQL_PORT || 3306)}/${encodeURIComponent(process.env.MYSQL_DATABASE || 'presencehub')}`
    : null
);
const database = process.env.NODE_ENV === 'test'
  ? null
  : databaseUrl ? new PrismaClient({ datasources: { db: { url: databaseUrl } } }) : null;

const publicWorkspace = (workspace) => workspace && ({
  id: workspace.id,
  code: workspace.code,
  name: workspace.name,
  type: workspace.type,
  active: workspace.active,
  sessionsEnabled: workspace.sessionsEnabled !== false,
  qrAttendanceEnabled: workspace.qrAttendanceEnabled !== false,
  automaticAbsencesEnabled: workspace.automaticAbsencesEnabled !== false,
  reportsEnabled: workspace.reportsEnabled !== false,
  justificationsEnabled: workspace.justificationsEnabled !== false,
  attendanceAlertsEnabled: workspace.attendanceAlertsEnabled !== false,
  recurringSessionsEnabled: workspace.recurringSessionsEnabled !== false
});
const publicUser = (user) => ({
  id: user.id,
  name: user.name,
  email: user.email,
  role: user.role,
  workspaceId: user.workspaceId ?? null,
  workspace: publicWorkspace(user.workspace || demoWorkspaces.find((workspace) => workspace.id === user.workspaceId))
});
const publicEntity = (entity) => {
  if (!entity) return entity;
  const { badgeToken, ...record } = entity;
  return record;
};
const getDay = (value) => {
  const date = value || new Date().toISOString().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  const parsed = new Date(`${date}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === date ? date : null;
};
const entityTypes = ['student', 'staff', 'training'];
const workspaceTypes = ['school', 'training_center'];
const attendanceStatuses = ['present', 'late', 'absent', 'excused'];
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const workspaceTypeForEntity = (entityType) => entityType === 'training' ? 'training_center' : 'school';
const groupCode = (entityType, name, academicYear) => {
  const slug = name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const year = academicYear ? `-${academicYear.replace(/[^a-zA-Z0-9]+/g, '-')}` : '';
  return `${entityType}-${slug}${year}`.slice(0, 120);
};
const newBadgeToken = () => randomBytes(24).toString('base64url');
const dateTimeFor = (date) => new Date(`${date}T00:00:00.000Z`);
const sessionDateString = (session) => session.sessionDate instanceof Date
  ? session.sessionDate.toISOString().slice(0, 10)
  : session.sessionDate;
function currentAttendanceTime() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: process.env.APP_TIMEZONE || 'Indian/Antananarivo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23'
  }).formatToParts(new Date()).reduce((result, part) => {
    if (part.type !== 'literal') result[part.type] = part.value;
    return result;
  }, {});
  return {
    date: `${parts.year}-${parts.month}-${parts.day}`,
    minutes: Number(parts.hour) * 60 + Number(parts.minute)
  };
}
const sessionSummary = (session) => ({
  ...session,
  sessionDate: sessionDateString(session),
  counts: (session.attendances || []).reduce((counts, attendance) => {
    counts[attendance.status] = (counts[attendance.status] || 0) + 1;
    return counts;
  }, {})
});

async function notifyWorkspaceAttendance(entity, attendance) {
  if (!['absent', 'late'].includes(attendance.status)) return;
  const workspace = await findWorkspace(entity.workspaceId, false);
  if (!workspace?.attendanceAlertsEnabled) return;
  const statusLabel = attendance.status === 'absent' ? 'absent' : 'en retard';
  const recipients = database
    ? await database.user.findMany({
        where: { OR: [{ role: 'admin' }, { role: 'user', workspaceId: entity.workspaceId }] },
        select: { id: true }
      })
    : demoUsers.filter((user) => user.role === 'admin' || user.workspaceId === entity.workspaceId).map((user) => ({ id: user.id }));
  const notificationData = recipients.map((recipient) => ({
    recipientId: recipient.id,
    workspaceId: entity.workspaceId,
    attendanceId: attendance.id,
    title: `Présence signalée : ${statusLabel}`,
    message: `${entity.firstName} ${entity.lastName} a été marqué(e) ${statusLabel} le ${attendance.date || sessionDateString({ sessionDate: attendance.attendanceDate })}.`
  }));
  if (database && notificationData.length) {
    await database.attendanceNotification.createMany({ data: notificationData });
  } else if (!database) {
    for (const notification of notificationData) demoNotifications.push({
      id: nextNotificationId++,
      ...notification,
      readAt: null,
      createdAt: new Date()
    });
  }
}

async function findUserByEmail(email) {
  return database ? database.user.findUnique({ where: { email }, include: { workspace: true } }) : demoUsers.find((user) => user.email === email);
}

function workspaceFilter(req) {
  if (req.user.role !== 'admin') {
    return Number.isInteger(req.user.workspaceId) ? { workspaceId: req.user.workspaceId } : { workspaceId: -1 };
  }
  const requested = req.query.workspaceId;
  if (!requested || requested === 'all') return {};
  const id = Number(requested);
  return Number.isInteger(id) && id > 0 ? { workspaceId: id } : { workspaceId: -1 };
}

function matchesWorkspaceScope(req, record) {
  const scope = workspaceFilter(req);
  return !Object.hasOwn(scope, 'workspaceId') || record.workspaceId === scope.workspaceId;
}

function targetWorkspaceId(req) {
  if (req.user.role !== 'admin') return req.user.workspaceId;
  const value = req.body?.workspaceId ?? req.query.workspaceId;
  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : null;
}

async function findWorkspace(id, activeOnly = true) {
  if (!Number.isInteger(id) || id < 1) return null;
  if (database) return database.workspace.findFirst({ where: { id, ...(activeOnly ? { active: true } : {}) } });
  return demoWorkspaces.find((workspace) => workspace.id === id && (!activeOnly || workspace.active)) || null;
}

async function assertWorkspaceFeature(req, res, feature, workspaceId = null) {
  const selectedWorkspaceId = workspaceId ?? (req.user.role === 'admin'
    ? (req.query.workspaceId && req.query.workspaceId !== 'all' ? Number(req.query.workspaceId) : null)
    : req.user.workspaceId);
  if (!selectedWorkspaceId) return true;
  const workspace = await findWorkspace(selectedWorkspaceId, false);
  if (!workspace) {
    res.status(404).json({ message: 'Espace introuvable.' });
    return false;
  }
  if (workspace[feature] === false) {
    const labels = {
      sessionsEnabled: 'Les séances planifiées sont désactivées dans les paramètres de cet espace.',
      qrAttendanceEnabled: 'Le pointage par QR est désactivé dans les paramètres de cet espace.',
      automaticAbsencesEnabled: 'Les absences automatiques sont désactivées dans les paramètres de cet espace.',
      reportsEnabled: 'Les rapports sont désactivés dans les paramètres de cet espace.',
      justificationsEnabled: 'La justification des absences est désactivée dans les paramètres de cet espace.',
      attendanceAlertsEnabled: 'Les alertes de présence sont désactivées dans les paramètres de cet espace.',
      recurringSessionsEnabled: 'La planification récurrente est désactivée dans les paramètres de cet espace.'
    };
    res.status(403).json({ message: labels[feature] || 'Cette fonctionnalité est désactivée dans cet espace.' });
    return false;
  }
  return true;
}

function authenticate(req, res, next) {
  const authorization = req.headers.authorization || '';
  const token = authorization.startsWith('Bearer ') ? authorization.slice(7) : '';
  if (!token) return res.status(401).json({ message: 'Authentification requise.' });
  try {
    req.auth = jwt.verify(token, jwtSecret);
    return next();
  } catch {
    return res.status(401).json({ message: 'Session invalide ou expirée.' });
  }
}

async function loadCurrentUser(req, res, next) {
  try {
    const user = database
      ? await database.user.findUnique({ where: { id: Number(req.auth.id) }, include: { workspace: true } })
      : demoUsers.find((candidate) => candidate.id === Number(req.auth.id));
    if (!user) return res.status(401).json({ message: 'Compte introuvable.' });
    if (user.role !== 'admin') {
      const workspace = user.workspace || await findWorkspace(user.workspaceId);
      if (!workspace || !workspace.active) return res.status(403).json({ message: 'Votre compte n’est associé à aucun espace actif. Contactez un administrateur.' });
    }
    req.user = user;
    return next();
  } catch (error) {
    return res.status(500).json({ message: 'Impossible de vérifier le compte.', detail: error.message });
  }
}

function requireAdmin(req, res, next) {
  if (req.user.role !== 'admin') return res.status(403).json({ message: 'Cette action est réservée à l’administrateur.' });
  return next();
}

async function validateWorkspaceSelection(req, res, next) {
  if (req.user.role !== 'admin' || req.query.workspaceId === undefined || req.query.workspaceId === 'all') return next();
  const id = Number(req.query.workspaceId);
  if (!Number.isInteger(id) || id < 1) return res.status(400).json({ message: 'Identifiant d’espace invalide.' });
  try {
    if (!await findWorkspace(id)) return res.status(404).json({ message: 'Espace introuvable ou inactif.' });
    return next();
  } catch (error) {
    return res.status(500).json({ message: 'Impossible de vérifier l’espace sélectionné.', detail: error.message });
  }
}

app.get('/api/health', (_req, res) => res.json({ ok: true, database: Boolean(database), service: 'presencehub-api' }));

app.get('/api/workspaces', authenticate, loadCurrentUser, async (req, res) => {
  try {
    if (req.user.role !== 'admin') {
      const workspace = req.user.workspaceId ? await findWorkspace(req.user.workspaceId) : null;
      return res.json(workspace ? [publicWorkspace(workspace)] : []);
    }
    const workspaces = database
      ? await database.workspace.findMany({ include: { _count: { select: { users: true, entities: true } } }, orderBy: [{ type: 'asc' }, { name: 'asc' }] })
      : demoWorkspaces.map((workspace) => ({
          ...publicWorkspace(workspace),
          _count: {
            users: demoUsers.filter((user) => user.workspaceId === workspace.id).length,
            entities: demoEntities.filter((entity) => entity.workspaceId === workspace.id).length
          }
        }));
    return res.json(workspaces);
  } catch (error) {
    return res.status(500).json({ message: 'Impossible de charger les espaces de gestion.', detail: error.message });
  }
});

app.post('/api/workspaces', authenticate, loadCurrentUser, requireAdmin, async (req, res) => {
  const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
  const type = req.body?.type;
  if (!name || name.length > 120 || !workspaceTypes.includes(type)) {
    return res.status(400).json({ message: 'Nom et type d’espace valides requis.' });
  }
  const code = name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 70);
  try {
    const workspace = database
      ? await database.workspace.create({ data: { code, name, type } })
      : { id: nextWorkspaceId++, code: `${code}-${Date.now()}`, name, type, active: true };
    if (!database) demoWorkspaces.push(workspace);
    return res.status(201).json(publicWorkspace(workspace));
  } catch (error) {
    if (error.code === 'P2002' || !database && demoWorkspaces.some((workspace) => workspace.code === code)) {
      return res.status(409).json({ message: 'Un espace portant ce nom existe déjà.' });
    }
    return res.status(500).json({ message: 'Impossible de créer cet espace.', detail: error.message });
  }
});

app.patch('/api/workspaces/:id', authenticate, loadCurrentUser, requireAdmin, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1) return res.status(400).json({ message: 'Identifiant d’espace invalide.' });
  const updates = {};
  if (req.body?.name !== undefined) {
    if (typeof req.body.name !== 'string' || !req.body.name.trim() || req.body.name.trim().length > 120) {
      return res.status(400).json({ message: 'Nom d’espace invalide.' });
    }
    updates.name = req.body.name.trim();
    updates.code = updates.name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 70);
  }
  if (req.body?.active !== undefined) {
    if (typeof req.body.active !== 'boolean') return res.status(400).json({ message: 'État d’espace invalide.' });
    updates.active = req.body.active;
  }
  for (const feature of workspaceFeatureKeys) {
    if (req.body?.[feature] === undefined) continue;
    if (typeof req.body[feature] !== 'boolean') return res.status(400).json({ message: `Le réglage ${feature} doit être un booléen.` });
    updates[feature] = req.body[feature];
  }
  if (req.body?.sessionsEnabled === false &&
      [req.body.qrAttendanceEnabled, req.body.automaticAbsencesEnabled, req.body.recurringSessionsEnabled].includes(true)) {
    return res.status(400).json({ message: 'Désactivez d’abord les options dépendantes ou utilisez leur désactivation automatique avec les séances.' });
  }
  if (updates.sessionsEnabled === false) {
    updates.qrAttendanceEnabled = false;
    updates.automaticAbsencesEnabled = false;
    updates.recurringSessionsEnabled = false;
  }
  if (!Object.keys(updates).length) return res.status(400).json({ message: 'Aucune modification fournie.' });
  try {
    const workspace = database
      ? await database.workspace.findUnique({ where: { id } })
      : demoWorkspaces.find((candidate) => candidate.id === id);
    if (!workspace) return res.status(404).json({ message: 'Espace introuvable.' });
    const sessionsEnabled = updates.sessionsEnabled ?? workspace.sessionsEnabled !== false;
    const qrAttendanceEnabled = updates.qrAttendanceEnabled ?? workspace.qrAttendanceEnabled !== false;
    const automaticAbsencesEnabled = updates.automaticAbsencesEnabled ?? workspace.automaticAbsencesEnabled !== false;
    const recurringSessionsEnabled = updates.recurringSessionsEnabled ?? workspace.recurringSessionsEnabled !== false;
    if (!sessionsEnabled && (qrAttendanceEnabled || automaticAbsencesEnabled || recurringSessionsEnabled)) {
      return res.status(400).json({ message: 'Le pointage QR, les absences automatiques et les récurrences nécessitent les séances planifiées.' });
    }
    if (updates.active === false) {
      const users = database
        ? await database.user.count({ where: { workspaceId: id, role: 'user' } })
        : demoUsers.filter((user) => user.workspaceId === id && user.role === 'user').length;
      if (users) return res.status(409).json({ message: 'Réaffectez les comptes utilisateurs avant de désactiver cet espace.' });
    }
    const updated = database
      ? await database.workspace.update({ where: { id }, data: updates })
      : Object.assign(workspace, updates);
    return res.json(publicWorkspace(updated));
  } catch (error) {
    if (error.code === 'P2002') return res.status(409).json({ message: 'Un espace portant déjà ce nom existe.' });
    return res.status(500).json({ message: 'Impossible de modifier cet espace.', detail: error.message });
  }
});

app.post('/api/auth/login', async (req, res) => {
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  if (!email || !password) return res.status(400).json({ message: 'Email et mot de passe requis.' });
  try {
    const user = await findUserByEmail(email);
    const validPassword = user && (user.passwordHash
      ? await bcrypt.compare(password, user.passwordHash)
      : (email === 'admin@presencehub.local' && password === 'admin123') || (email === 'user@presencehub.local' && password === 'user123'));
    if (!validPassword) return res.status(401).json({ message: 'Identifiants invalides.' });
    if (user.role !== 'admin') {
      const workspace = user.workspace || await findWorkspace(user.workspaceId);
      if (!workspace || !workspace.active) return res.status(403).json({ message: 'Votre compte n’est associé à aucun espace actif. Contactez un administrateur.' });
    }
    const token = jwt.sign({ id: user.id, role: user.role }, jwtSecret, { expiresIn: '8h' });
    return res.json({ token, user: publicUser(user) });
  } catch (error) {
    return res.status(500).json({ message: 'Impossible de se connecter.', detail: error.message });
  }
});

app.get('/api/auth/me', authenticate, loadCurrentUser, (req, res) => res.json({ user: publicUser(req.user) }));

app.get('/api/entities', authenticate, loadCurrentUser, validateWorkspaceSelection, async (req, res) => {
  const where = { active: true, ...workspaceFilter(req) };
  if (req.query.type && !entityTypes.includes(req.query.type)) return res.status(400).json({ message: 'Catégorie d’entité invalide.' });
  if (req.query.type) where.entityType = req.query.type;
  try {
    const entities = database
      ? await database.entity.findMany({ where, include: { group: true, workspace: true }, orderBy: [{ lastName: 'asc' }, { firstName: 'asc' }] })
      : demoEntities.filter((entity) => entity.active && matchesWorkspaceScope(req, entity) && (!where.entityType || entity.entityType === where.entityType))
        .map((entity) => ({ ...entity, workspace: demoWorkspaces.find((workspace) => workspace.id === entity.workspaceId) || null }));
    return res.json(entities.map((entity) => publicEntity({
      ...entity,
      groupName: entity.group?.name || entity.groupName || null
    })));
  } catch (error) {
    return res.status(500).json({ message: 'Impossible de charger les entités.', detail: error.message });
  }
});

app.get('/api/groups', authenticate, loadCurrentUser, validateWorkspaceSelection, async (req, res) => {
  const type = req.query.type || null;
  if (type && !entityTypes.includes(type)) return res.status(400).json({ message: 'Catégorie de groupe invalide.' });
  const where = { active: true, ...workspaceFilter(req), ...(type ? { entityType: type } : {}) };
  try {
    const groups = database
      ? await database.group.findMany({ where, include: { workspace: true, _count: { select: { entities: true } } }, orderBy: [{ entityType: 'asc' }, { name: 'asc' }] })
      : demoGroups.filter((group) => group.active && matchesWorkspaceScope(req, group) && (!type || group.entityType === type))
        .map((group) => ({
          ...group,
          workspace: demoWorkspaces.find((workspace) => workspace.id === group.workspaceId) || null,
          _count: { entities: demoEntities.filter((entity) => entity.groupId === group.id && entity.active).length }
        }));
    return res.json(groups);
  } catch (error) {
    return res.status(500).json({ message: 'Impossible de charger les classes, services et formations.', detail: error.message });
  }
});

app.post('/api/groups', authenticate, loadCurrentUser, validateWorkspaceSelection, requireAdmin, async (req, res) => {
  const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
  const entityType = req.body?.entityType;
  const academicYear = typeof req.body?.academicYear === 'string' ? req.body.academicYear.trim() || null : null;
  const description = typeof req.body?.description === 'string' ? req.body.description.trim() || null : null;
  if (!name || name.length > 120 || !entityTypes.includes(entityType) ||
      (req.body?.academicYear != null && typeof req.body.academicYear !== 'string') ||
      (academicYear && academicYear.length > 20) ||
      (req.body?.description != null && typeof req.body.description !== 'string') ||
      (description && description.length > 255)) {
    return res.status(400).json({ message: 'Nom, catégorie, année scolaire ou description invalide.' });
  }
  const workspaceId = targetWorkspaceId(req);
  const code = workspaceId ? `w${workspaceId}-${groupCode(entityType, name, academicYear)}`.slice(0, 120) : '';
  try {
    const workspace = await findWorkspace(workspaceId);
    if (!workspace || workspace.type !== workspaceTypeForEntity(entityType)) {
      return res.status(400).json({ message: 'Sélectionnez un espace actif compatible avec cette catégorie.' });
    }
    const group = database
      ? await database.group.create({ data: { code, name, entityType, academicYear, description, workspaceId } })
      : { id: nextGroupId++, code, name, entityType, academicYear, description, workspaceId, active: true, _count: { entities: 0 } };
    if (!database) demoGroups.push(group);
    return res.status(201).json(group);
  } catch (error) {
    if (error.code === 'P2002' || !database && demoGroups.some((group) => group.code === code)) {
      return res.status(409).json({ message: 'Ce groupe existe déjà pour cette catégorie et cette année.' });
    }
    return res.status(500).json({ message: 'Impossible de créer ce groupe.', detail: error.message });
  }
});

app.patch('/api/groups/:id', authenticate, loadCurrentUser, validateWorkspaceSelection, requireAdmin, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1) return res.status(400).json({ message: 'Identifiant invalide.' });
  const updates = {};
  if (req.body?.name !== undefined) {
    if (typeof req.body.name !== 'string' || !req.body.name.trim() || req.body.name.trim().length > 120) {
      return res.status(400).json({ message: 'Nom de groupe invalide.' });
    }
    updates.name = req.body.name.trim();
  }
  if (req.body?.academicYear !== undefined) {
    if (req.body.academicYear !== null && (typeof req.body.academicYear !== 'string' || req.body.academicYear.trim().length > 20)) {
      return res.status(400).json({ message: 'Année scolaire invalide.' });
    }
    updates.academicYear = typeof req.body.academicYear === 'string' ? req.body.academicYear.trim() || null : null;
  }
  if (req.body?.description !== undefined) {
    if (req.body.description !== null && (typeof req.body.description !== 'string' || req.body.description.trim().length > 255)) {
      return res.status(400).json({ message: 'Description invalide.' });
    }
    updates.description = typeof req.body.description === 'string' ? req.body.description.trim() || null : null;
  }
  if (!Object.keys(updates).length) return res.status(400).json({ message: 'Aucune modification fournie.' });
  try {
    const group = database
      ? await database.group.findFirst({ where: { id, ...workspaceFilter(req) } })
      : demoGroups.find((candidate) => candidate.id === id && (Object.keys(workspaceFilter(req)).length === 0 || candidate.workspaceId === workspaceFilter(req).workspaceId));
    if (!group || !group.active) return res.status(404).json({ message: 'Groupe introuvable ou inactif.' });
    const nextName = updates.name || group.name;
    const nextYear = Object.hasOwn(updates, 'academicYear') ? updates.academicYear : group.academicYear;
    updates.code = `w${group.workspaceId}-${groupCode(group.entityType, nextName, nextYear)}`.slice(0, 120);
    if (database) return res.json(await database.group.update({ where: { id }, data: updates }));
    Object.assign(group, updates);
    return res.json(group);
  } catch (error) {
    if (error.code === 'P2002') return res.status(409).json({ message: 'Un groupe de cette catégorie porte déjà ce nom pour cette année.' });
    return res.status(500).json({ message: 'Impossible de modifier ce groupe.', detail: error.message });
  }
});

app.delete('/api/groups/:id', authenticate, loadCurrentUser, validateWorkspaceSelection, requireAdmin, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1) return res.status(400).json({ message: 'Identifiant invalide.' });
  try {
    const group = database
      ? await database.group.findFirst({ where: { id, ...workspaceFilter(req) } })
      : demoGroups.find((candidate) => candidate.id === id && (Object.keys(workspaceFilter(req)).length === 0 || candidate.workspaceId === workspaceFilter(req).workspaceId));
    if (!group || !group.active) return res.status(404).json({ message: 'Groupe introuvable ou déjà inactif.' });
    const assignedCount = database
      ? await database.entity.count({ where: { groupId: id } })
      : demoEntities.filter((entity) => entity.groupId === id).length;
    if (assignedCount) return res.status(409).json({ message: 'Réaffectez les personnes de ce groupe avant de le désactiver.' });
    if (database) await database.group.update({ where: { id }, data: { active: false } });
    else group.active = false;
    return res.json({ ok: true });
  } catch (error) {
    return res.status(500).json({ message: 'Impossible de désactiver ce groupe.', detail: error.message });
  }
});

app.post('/api/entities', authenticate, loadCurrentUser, validateWorkspaceSelection, requireAdmin, async (req, res) => {
  const { firstName, lastName, entityType, groupName, email } = req.body || {};
  const groupId = req.body?.groupId === '' || req.body?.groupId == null ? null : Number(req.body.groupId);
  const workspaceId = targetWorkspaceId(req);
  const cleanEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
  if (![firstName, lastName].every((value) => typeof value === 'string' && value.trim() && value.trim().length <= 100) ||
      !entityTypes.includes(entityType) ||
      (groupName != null && typeof groupName !== 'string') ||
      (typeof groupName === 'string' && groupName.trim().length > 150) ||
      (email != null && typeof email !== 'string') ||
      (cleanEmail && (!emailPattern.test(cleanEmail) || cleanEmail.length > 180)) ||
      (groupId !== null && (!Number.isInteger(groupId) || groupId < 1))) {
    return res.status(400).json({ message: 'Prénom, nom, catégorie ou coordonnées invalides.' });
  }
  const values = {
    firstName: firstName.trim(),
    lastName: lastName.trim(),
    entityType,
    groupId,
    groupName: typeof groupName === 'string' ? groupName.trim() || null : null,
    email: cleanEmail || null,
    workspaceId,
    active: true
  };
  try {
    const workspace = await findWorkspace(workspaceId);
    if (!workspace || workspace.type !== workspaceTypeForEntity(entityType)) {
      return res.status(400).json({ message: 'Sélectionnez un espace actif compatible avec cette catégorie.' });
    }
    if (groupId !== null) {
      const group = database
        ? await database.group.findFirst({ where: { id: groupId, workspaceId, active: true } })
        : demoGroups.find((candidate) => candidate.id === groupId && candidate.workspaceId === workspaceId && candidate.active);
      if (!group || group.entityType !== entityType) return res.status(400).json({ message: 'Le groupe doit être actif, dans le même espace et appartenir à la catégorie choisie.' });
      values.groupName = group.name;
    }
    const entity = database ? await database.entity.create({ data: values }) : { id: nextEntityId++, ...values };
    if (!database) demoEntities.push(entity);
    return res.status(201).json(publicEntity(entity));
  } catch (error) {
    return res.status(400).json({ message: 'Impossible de créer cette entité. Vérifiez les données saisies.', detail: error.message });
  }
});

app.patch('/api/entities/:id', authenticate, loadCurrentUser, validateWorkspaceSelection, requireAdmin, async (req, res) => {
  const id = Number(req.params.id);
  const { firstName, lastName, entityType, groupName, email } = req.body || {};
  const groupIdProvided = Object.hasOwn(req.body || {}, 'groupId');
  const workspaceIdProvided = Object.hasOwn(req.body || {}, 'workspaceId');
  const groupId = !groupIdProvided || req.body.groupId === '' || req.body.groupId == null ? null : Number(req.body.groupId);
  const requestedWorkspaceId = !workspaceIdProvided || req.body.workspaceId === '' || req.body.workspaceId == null
    ? null
    : Number(req.body.workspaceId);
  if (!Number.isInteger(id) || id < 1 || (entityType !== undefined && !entityTypes.includes(entityType))) {
    return res.status(400).json({ message: 'Identifiant ou catégorie invalide.' });
  }
  if (workspaceIdProvided && (!Number.isInteger(requestedWorkspaceId) || requestedWorkspaceId < 1)) {
    return res.status(400).json({ message: 'Espace invalide.' });
  }
  const updates = {};
  if (firstName !== undefined) {
    if (typeof firstName !== 'string' || !firstName.trim() || firstName.trim().length > 100) return res.status(400).json({ message: 'Prénom invalide.' });
    updates.firstName = firstName.trim();
  }
  if (lastName !== undefined) {
    if (typeof lastName !== 'string' || !lastName.trim() || lastName.trim().length > 100) return res.status(400).json({ message: 'Nom invalide.' });
    updates.lastName = lastName.trim();
  }
  if (entityType !== undefined) updates.entityType = entityType;
  if (groupIdProvided) {
    if (req.body.groupId != null && req.body.groupId !== '' && (!Number.isInteger(groupId) || groupId < 1)) return res.status(400).json({ message: 'Groupe invalide.' });
    updates.groupId = groupId;
  }
  if (groupName !== undefined) {
    if (groupName !== null && (typeof groupName !== 'string' || groupName.trim().length > 150)) return res.status(400).json({ message: 'Groupe ou fonction invalide.' });
    updates.groupName = typeof groupName === 'string' ? groupName.trim() || null : null;
  }
  if (email !== undefined) {
    if (email !== null && (typeof email !== 'string' || (email.trim() && (!emailPattern.test(email.trim()) || email.trim().length > 180)))) {
      return res.status(400).json({ message: 'Adresse email invalide.' });
    }
    updates.email = typeof email === 'string' ? email.trim().toLowerCase() || null : null;
  }
  try {
    if (database) {
      const entity = await database.entity.findFirst({ where: { id, active: true, ...workspaceFilter(req) } });
      if (!entity) return res.status(404).json({ message: 'Entité introuvable.' });
      const targetWorkspaceId = workspaceIdProvided ? requestedWorkspaceId : entity.workspaceId;
      const targetType = updates.entityType || entity.entityType;
      const targetWorkspace = await findWorkspace(targetWorkspaceId);
      if (!targetWorkspace || workspaceTypeForEntity(targetType) !== targetWorkspace.type) {
        return res.status(400).json({ message: 'La catégorie ne correspond pas au type de l’espace actif choisi.' });
      }
      if (workspaceIdProvided) updates.workspaceId = targetWorkspaceId;
      if (workspaceIdProvided && targetWorkspaceId !== entity.workspaceId && !groupIdProvided) {
        updates.groupId = null;
        updates.groupName = null;
      }
      const targetGroupId = groupIdProvided ? groupId : (updates.groupId === null ? null : entity.groupId);
      if (targetGroupId !== null) {
        const group = await database.group.findUnique({ where: { id: targetGroupId } });
        if (!group || group.workspaceId !== targetWorkspaceId || (groupIdProvided && !group.active) || group.entityType !== targetType) {
          return res.status(400).json({ message: 'Le groupe doit être actif, dans le même espace et correspondre à la catégorie de l’entité.' });
        }
        updates.groupName = group.name;
      } else if (groupIdProvided) {
        updates.groupName = null;
      }
      return res.json(publicEntity(await database.entity.update({ where: { id }, data: updates, include: { group: true, workspace: true } })));
    }
    const filter = workspaceFilter(req);
    const entity = demoEntities.find((candidate) => candidate.id === id && candidate.active &&
      (!Object.keys(filter).length || candidate.workspaceId === filter.workspaceId));
    if (!entity) return res.status(404).json({ message: 'Entité introuvable.' });
    const targetWorkspaceId = workspaceIdProvided ? requestedWorkspaceId : entity.workspaceId;
    const targetType = updates.entityType || entity.entityType;
    const targetWorkspace = await findWorkspace(targetWorkspaceId);
    if (!targetWorkspace || workspaceTypeForEntity(targetType) !== targetWorkspace.type) {
      return res.status(400).json({ message: 'La catégorie ne correspond pas au type de l’espace actif choisi.' });
    }
    if (workspaceIdProvided) updates.workspaceId = targetWorkspaceId;
    if (workspaceIdProvided && targetWorkspaceId !== entity.workspaceId && !groupIdProvided) {
      updates.groupId = null;
      updates.groupName = null;
    }
    const targetGroupId = groupIdProvided ? groupId : (updates.groupId === null ? null : entity.groupId);
    if (targetGroupId !== null) {
      const group = demoGroups.find((candidate) => candidate.id === targetGroupId);
      if (!group || group.workspaceId !== targetWorkspaceId || (groupIdProvided && !group.active) || group.entityType !== targetType) {
        return res.status(400).json({ message: 'Le groupe doit être actif, dans le même espace et correspondre à la catégorie de l’entité.' });
      }
      updates.groupName = group.name;
    } else if (groupIdProvided) {
      updates.groupName = null;
    }
    Object.assign(entity, updates);
    return res.json(publicEntity(entity));
  } catch (error) {
    return res.status(400).json({ message: 'Impossible de modifier cette entité.', detail: error.message });
  }
});

app.delete('/api/entities/:id', authenticate, loadCurrentUser, validateWorkspaceSelection, requireAdmin, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1) return res.status(400).json({ message: 'Identifiant invalide.' });
  try {
    if (database) {
      const result = await database.entity.updateMany({ where: { id, active: true, ...workspaceFilter(req) }, data: { active: false } });
      if (!result.count) return res.status(404).json({ message: 'Entité introuvable.' });
    } else {
      const filter = workspaceFilter(req);
      const entity = demoEntities.find((candidate) => candidate.id === id && candidate.active &&
        (!Object.keys(filter).length || candidate.workspaceId === filter.workspaceId));
      if (!entity) return res.status(404).json({ message: 'Entité introuvable.' });
      entity.active = false;
    }
    return res.json({ ok: true });
  } catch (error) {
    return res.status(500).json({ message: 'Impossible de supprimer cette entité.', detail: error.message });
  }
});

app.get('/api/entities/:id', authenticate, loadCurrentUser, validateWorkspaceSelection, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1) return res.status(400).json({ message: 'Identifiant invalide.' });
  try {
    const entity = database
      ? await database.entity.findFirst({ where: { id, ...workspaceFilter(req) }, include: { group: true, workspace: true } })
      : demoEntities.find((candidate) => candidate.id === id &&
        (!Object.keys(workspaceFilter(req)).length || candidate.workspaceId === workspaceFilter(req).workspaceId));
    if (!entity) return res.status(404).json({ message: 'Entité introuvable.' });
    return res.json(publicEntity({ ...entity, groupName: entity.group?.name || entity.groupName || null }));
  } catch (error) {
    return res.status(500).json({ message: 'Impossible de charger cette entité.', detail: error.message });
  }
});

app.get('/api/entities/:id/badge', authenticate, loadCurrentUser, validateWorkspaceSelection, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1) return res.status(400).json({ message: 'Identifiant invalide.' });
  try {
    if (database) {
      const entity = await database.entity.findFirst({ where: { id, active: true, ...workspaceFilter(req) } });
      if (!entity) return res.status(404).json({ message: 'Fiche active introuvable.' });
      if (!await assertWorkspaceFeature(req, res, 'qrAttendanceEnabled', entity.workspaceId)) return;
      const token = entity.badgeToken || newBadgeToken();
      const updated = entity.badgeToken
        ? entity
        : await database.entity.update({ where: { id }, data: { badgeToken: token } });
      return res.json({ entityId: id, badgeToken: updated.badgeToken });
    }
    const filter = workspaceFilter(req);
    const entity = demoEntities.find((candidate) => candidate.id === id && candidate.active &&
      (!Object.hasOwn(filter, 'workspaceId') || candidate.workspaceId === filter.workspaceId));
    if (!entity) return res.status(404).json({ message: 'Fiche active introuvable.' });
    if (!await assertWorkspaceFeature(req, res, 'qrAttendanceEnabled', entity.workspaceId)) return;
    entity.badgeToken ||= newBadgeToken();
    return res.json({ entityId: id, badgeToken: entity.badgeToken });
  } catch (error) {
    return res.status(500).json({ message: 'Impossible de générer le badge QR.', detail: error.message });
  }
});

app.post('/api/entities/:id/badge/rotate', authenticate, loadCurrentUser, validateWorkspaceSelection, requireAdmin, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1) return res.status(400).json({ message: 'Identifiant invalide.' });
  try {
    if (database) {
      const owner = await database.entity.findFirst({ where: { id, active: true, ...workspaceFilter(req) }, select: { workspaceId: true } });
      if (!owner) return res.status(404).json({ message: 'Fiche active introuvable.' });
      if (!await assertWorkspaceFeature(req, res, 'qrAttendanceEnabled', owner.workspaceId)) return;
      const result = await database.entity.updateMany({
        where: { id, active: true, ...workspaceFilter(req) },
        data: { badgeToken: newBadgeToken() }
      });
      if (!result.count) return res.status(404).json({ message: 'Fiche active introuvable.' });
      const entity = await database.entity.findUnique({ where: { id }, select: { badgeToken: true } });
      return res.json({ entityId: id, badgeToken: entity.badgeToken });
    }
    const filter = workspaceFilter(req);
    const entity = demoEntities.find((candidate) => candidate.id === id && candidate.active &&
      (!Object.hasOwn(filter, 'workspaceId') || candidate.workspaceId === filter.workspaceId));
    if (!entity) return res.status(404).json({ message: 'Fiche active introuvable.' });
    if (!await assertWorkspaceFeature(req, res, 'qrAttendanceEnabled', entity.workspaceId)) return;
    entity.badgeToken = newBadgeToken();
    return res.json({ entityId: id, badgeToken: entity.badgeToken });
  } catch (error) {
    return res.status(500).json({ message: 'Impossible de renouveler le badge QR.', detail: error.message });
  }
});

app.get('/api/users', authenticate, loadCurrentUser, requireAdmin, async (_req, res) => {
  try {
    const users = database ? await database.user.findMany({ include: { workspace: true }, orderBy: { name: 'asc' } }) : demoUsers;
    return res.json(users.map(publicUser));
  } catch (error) {
    return res.status(500).json({ message: 'Impossible de charger les utilisateurs.', detail: error.message });
  }
});

app.post('/api/users', authenticate, loadCurrentUser, requireAdmin, async (req, res) => {
  const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  const role = req.body?.role === 'admin' ? 'admin' : req.body?.role === 'user' ? 'user' : '';
  const workspaceId = role === 'admin' ? null : Number(req.body?.workspaceId);
  if (!name || name.length > 120 || !emailPattern.test(email) || email.length > 180 || password.length < 8 || !role ||
      (role === 'user' && (!Number.isInteger(workspaceId) || workspaceId < 1))) {
    return res.status(400).json({ message: 'Nom, email, rôle, espace utilisateur et mot de passe d’au moins 8 caractères requis.' });
  }
  try {
    if (role === 'user' && !await findWorkspace(workspaceId)) return res.status(400).json({ message: 'L’espace choisi est introuvable ou inactif.' });
    const existing = await findUserByEmail(email);
    if (existing) return res.status(409).json({ message: 'Un compte utilise déjà cette adresse email.' });
    const passwordHash = await bcrypt.hash(password, 10);
    const user = database
      ? await database.user.create({ data: { name, email, passwordHash, role, workspaceId }, include: { workspace: true } })
      : { id: nextUserId++, name, email, passwordHash, role, workspaceId };
    if (!database) demoUsers.push(user);
    return res.status(201).json(publicUser(user));
  } catch (error) {
    return res.status(500).json({ message: 'Impossible de créer cet utilisateur.', detail: error.message });
  }
});

app.patch('/api/users/:id', authenticate, loadCurrentUser, requireAdmin, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1) return res.status(400).json({ message: 'Identifiant invalide.' });
  const { name, email, password, role } = req.body || {};
  const updates = {};
  if (name !== undefined) {
    if (typeof name !== 'string' || !name.trim() || name.trim().length > 120) return res.status(400).json({ message: 'Nom invalide.' });
    updates.name = name.trim();
  }
  if (email !== undefined) {
    if (typeof email !== 'string' || !emailPattern.test(email.trim()) || email.trim().length > 180) return res.status(400).json({ message: 'Adresse email invalide.' });
    updates.email = email.trim().toLowerCase();
  }
  if (role !== undefined) {
    if (!['admin', 'user'].includes(role)) return res.status(400).json({ message: 'Rôle invalide.' });
    if (id === Number(req.user.id) && role !== 'admin') return res.status(400).json({ message: 'Vous ne pouvez pas retirer votre propre rôle administrateur.' });
    updates.role = role;
  }
  if (Object.hasOwn(req.body || {}, 'workspaceId')) {
    const workspaceId = req.body.workspaceId === null || req.body.workspaceId === '' ? null : Number(req.body.workspaceId);
    if (workspaceId !== null && (!Number.isInteger(workspaceId) || workspaceId < 1)) return res.status(400).json({ message: 'Espace invalide.' });
    updates.workspaceId = workspaceId;
  }
  if (password !== undefined) {
    if (typeof password !== 'string' || password.length < 8) return res.status(400).json({ message: 'Le mot de passe doit contenir au moins 8 caractères.' });
    updates.passwordHash = await bcrypt.hash(password, 10);
  }
  if (!Object.keys(updates).length) return res.status(400).json({ message: 'Aucune modification fournie.' });
  try {
    const target = database
      ? await database.user.findUnique({ where: { id } })
      : demoUsers.find((candidate) => candidate.id === id);
    if (!target) return res.status(404).json({ message: 'Utilisateur introuvable.' });
    const targetRole = updates.role || target.role;
    const targetWorkspaceId = Object.hasOwn(updates, 'workspaceId') ? updates.workspaceId : target.workspaceId;
    if (targetRole === 'user' && (!targetWorkspaceId || !await findWorkspace(targetWorkspaceId))) {
      return res.status(400).json({ message: 'Un utilisateur doit être affecté à un espace actif.' });
    }
    if (targetRole === 'admin') updates.workspaceId = null;
    if (target.role === 'admin' && updates.role === 'user') {
      const adminCount = database
        ? await database.user.count({ where: { role: 'admin' } })
        : demoUsers.filter((candidate) => candidate.role === 'admin').length;
      if (adminCount <= 1) return res.status(409).json({ message: 'Au moins un compte administrateur doit être conservé.' });
    }
    if (updates.email && updates.email !== target.email && await findUserByEmail(updates.email)) {
      return res.status(409).json({ message: 'Un compte utilise déjà cette adresse email.' });
    }
    if (database) return res.json(await database.user.update({ where: { id }, data: updates, include: { workspace: true } }).then(publicUser));
    else Object.assign(target, updates);
    return res.json(publicUser(target));
  } catch (error) {
    return res.status(500).json({ message: 'Impossible de modifier cet utilisateur.', detail: error.message });
  }
});

app.delete('/api/users/:id', authenticate, loadCurrentUser, requireAdmin, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1) return res.status(400).json({ message: 'Identifiant invalide.' });
  if (id === Number(req.user.id)) return res.status(400).json({ message: 'Vous ne pouvez pas supprimer votre propre compte.' });
  try {
    const target = database
      ? await database.user.findUnique({ where: { id } })
      : demoUsers.find((candidate) => candidate.id === id);
    if (!target) return res.status(404).json({ message: 'Utilisateur introuvable.' });
    if (target.role === 'admin') {
      const adminCount = database
        ? await database.user.count({ where: { role: 'admin' } })
        : demoUsers.filter((candidate) => candidate.role === 'admin').length;
      if (adminCount <= 1) return res.status(409).json({ message: 'Le dernier administrateur ne peut pas être supprimé.' });
    }
    if (database) await database.user.delete({ where: { id } });
    else demoUsers.splice(demoUsers.indexOf(target), 1);
    return res.json({ ok: true });
  } catch (error) {
    return res.status(500).json({ message: 'Impossible de supprimer cet utilisateur.', detail: error.message });
  }
});

app.get('/api/attendance/sessions', authenticate, loadCurrentUser, validateWorkspaceSelection, async (req, res) => {
  const from = getDay(req.query.from ?? req.query.date);
  const to = getDay(req.query.to ?? req.query.date);
  if (!from || !to || from > to || (dateTimeFor(to) - dateTimeFor(from)) / 86400000 > 62) {
    return res.status(400).json({ message: 'Sélectionnez une période valide de 63 jours maximum.' });
  }
  try {
    if (!await assertWorkspaceFeature(req, res, 'sessionsEnabled')) return;
    const scope = workspaceFilter(req);
    const sessions = database
      ? await database.attendanceSession.findMany({
          where: {
            sessionDate: { gte: dateTimeFor(from), lte: dateTimeFor(to) },
            group: {
              is: {
                ...scope,
                ...(!Object.hasOwn(scope, 'workspaceId') ? { workspace: { is: { sessionsEnabled: true } } } : {})
              }
            }
          },
          include: { group: { include: { workspace: true } }, attendances: { select: { status: true } } },
          orderBy: [{ startTime: 'asc' }, { id: 'asc' }]
        })
      : demoSessions.filter((session) => {
          const group = demoGroups.find((candidate) => candidate.id === session.groupId);
          const workspace = demoWorkspaces.find((candidate) => candidate.id === group?.workspaceId);
          return session.sessionDate >= from && session.sessionDate <= to &&
            matchesWorkspaceScope(req, group || {}) &&
            (Object.hasOwn(scope, 'workspaceId') || workspace?.sessionsEnabled !== false);
        })
        .map((session) => ({
          ...session,
          group: { ...demoGroups.find((group) => group.id === session.groupId), workspace: demoWorkspaces.find((workspace) => workspace.id === demoGroups.find((group) => group.id === session.groupId)?.workspaceId) || null },
          attendances: [...demoAttendance.values()].filter((attendance) => attendance.sessionId === session.id)
        }));
    return res.json(sessions.map(sessionSummary));
  } catch (error) {
    return res.status(500).json({ message: 'Impossible de charger les séances de présence.', detail: error.message });
  }
});

app.post('/api/attendance/sessions', authenticate, loadCurrentUser, validateWorkspaceSelection, async (req, res) => {
  const groupId = Number(req.body?.groupId);
  const date = getDay(req.body?.date);
  const startTime = typeof req.body?.startTime === 'string' ? req.body.startTime : '';
  const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
  const lateGraceMinutes = req.body?.lateGraceMinutes === undefined ? 10 : Number(req.body.lateGraceMinutes);
  if (!Number.isInteger(groupId) || groupId < 1 || !date || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(startTime) ||
      !Number.isInteger(lateGraceMinutes) || lateGraceMinutes < 0 || lateGraceMinutes > 180 || title.length > 120) {
    return res.status(400).json({ message: 'Groupe, date, heure et délai de tolérance valides requis.' });
  }
  try {
    const group = database
      ? await database.group.findFirst({ where: { id: groupId, active: true, ...workspaceFilter(req) }, include: { workspace: true } })
      : demoGroups.find((candidate) => candidate.id === groupId && candidate.active && matchesWorkspaceScope(req, candidate));
    if (!group) return res.status(404).json({ message: 'Groupe introuvable dans votre espace.' });
    if (!await assertWorkspaceFeature(req, res, 'sessionsEnabled', group.workspaceId)) return;
    const sessionTitle = title || group.name;
    const data = {
      groupId,
      sessionDate: dateTimeFor(date),
      title: sessionTitle,
      startTime,
      lateGraceMinutes,
      status: 'scheduled',
      createdBy: req.user.id
    };
    if (database) {
      const session = await database.attendanceSession.create({
        data,
        include: { group: { include: { workspace: true } }, attendances: true }
      });
      return res.status(201).json(sessionSummary(session));
    }
    if (demoSessions.some((session) => session.groupId === groupId && session.sessionDate === date)) {
      return res.status(409).json({ message: 'Une séance existe déjà pour ce groupe à cette date.' });
    }
    const session = {
      id: nextSessionId++,
      ...data,
      sessionDate: date,
      openedAt: null,
      closedAt: null,
      group: { ...group, workspace: demoWorkspaces.find((workspace) => workspace.id === group.workspaceId) || null },
      attendances: []
    };
    demoSessions.push(session);
    return res.status(201).json(sessionSummary(session));
  } catch (error) {
    if (error.code === 'P2002') return res.status(409).json({ message: 'Une séance existe déjà pour ce groupe à cette date.' });
    return res.status(500).json({ message: 'Impossible de planifier cette séance.', detail: error.message });
  }
});

app.post('/api/attendance/schedules', authenticate, loadCurrentUser, validateWorkspaceSelection, async (req, res) => {
  const groupId = Number(req.body?.groupId);
  const from = getDay(req.body?.from);
  const to = getDay(req.body?.to);
  const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
  const startTime = typeof req.body?.startTime === 'string' ? req.body.startTime : '';
  const lateGraceMinutes = req.body?.lateGraceMinutes === undefined ? 10 : Number(req.body.lateGraceMinutes);
  const weekdays = req.body?.weekdays;
  if (!Number.isInteger(groupId) || groupId < 1 || !from || !to || from > to ||
      (dateTimeFor(to) - dateTimeFor(from)) / 86400000 > 179 ||
      !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(startTime) ||
      !Number.isInteger(lateGraceMinutes) || lateGraceMinutes < 0 || lateGraceMinutes > 180 ||
      title.length > 120 || !Array.isArray(weekdays) || !weekdays.length ||
      weekdays.some((day) => !Number.isInteger(day) || day < 0 || day > 6) ||
      new Set(weekdays).size !== weekdays.length) {
    return res.status(400).json({ message: 'Groupe, période (180 jours maximum), jours de semaine, heure et tolérance valides requis.' });
  }
  try {
    const group = database
      ? await database.group.findFirst({ where: { id: groupId, active: true, ...workspaceFilter(req) }, include: { workspace: true } })
      : demoGroups.find((candidate) => candidate.id === groupId && candidate.active && matchesWorkspaceScope(req, candidate));
    if (!group) return res.status(404).json({ message: 'Groupe introuvable dans votre espace.' });
    if (!await assertWorkspaceFeature(req, res, 'sessionsEnabled', group.workspaceId) ||
        !await assertWorkspaceFeature(req, res, 'recurringSessionsEnabled', group.workspaceId)) return;
    const dates = [];
    for (const cursor = dateTimeFor(from); cursor <= dateTimeFor(to); cursor.setUTCDate(cursor.getUTCDate() + 1)) {
      if (weekdays.includes(cursor.getUTCDay())) dates.push(cursor.toISOString().slice(0, 10));
    }
    if (!dates.length) return res.status(400).json({ message: 'Aucun jour de la période ne correspond aux jours sélectionnés.' });
    const scheduleTitle = title || group.name;
    const scheduleData = {
      groupId,
      workspaceId: group.workspaceId,
      title: scheduleTitle,
      startTime,
      lateGraceMinutes,
      weekdays: [...weekdays].sort((a, b) => a - b).join(','),
      validFrom: dateTimeFor(from),
      validUntil: dateTimeFor(to),
      active: true,
      createdBy: req.user.id
    };
    if (database) {
      const result = await database.$transaction(async (transaction) => {
        const schedule = await transaction.attendanceSchedule.create({ data: scheduleData });
        const created = await transaction.attendanceSession.createMany({
          data: dates.map((date) => ({
            groupId,
            sessionDate: dateTimeFor(date),
            title: scheduleTitle,
            startTime,
            lateGraceMinutes,
            status: 'scheduled',
            createdBy: req.user.id,
            scheduleId: schedule.id
          })),
          skipDuplicates: true
        });
        return { schedule, createdSessions: created.count };
      });
      return res.status(201).json({
        ...result,
        skippedSessions: dates.length - result.createdSessions,
        totalDates: dates.length
      });
    }
    const schedule = { id: nextScheduleId++, ...scheduleData, validFrom: from, validUntil: to };
    demoSchedules.push(schedule);
    let createdSessions = 0;
    for (const date of dates) {
      if (demoSessions.some((session) => session.groupId === groupId && session.sessionDate === date)) continue;
      demoSessions.push({
        id: nextSessionId++,
        groupId,
        sessionDate: date,
        title: scheduleTitle,
        startTime,
        lateGraceMinutes,
        status: 'scheduled',
        openedAt: null,
        closedAt: null,
        createdBy: req.user.id,
        scheduleId: schedule.id,
        group: { ...group, workspace: demoWorkspaces.find((workspace) => workspace.id === group.workspaceId) || null },
        attendances: []
      });
      createdSessions += 1;
    }
    return res.status(201).json({ schedule, createdSessions, skippedSessions: dates.length - createdSessions, totalDates: dates.length });
  } catch (error) {
    return res.status(500).json({ message: 'Impossible de créer cette planification récurrente.', detail: error.message });
  }
});

app.post('/api/attendance/sessions/:id/open', authenticate, loadCurrentUser, validateWorkspaceSelection, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1) return res.status(400).json({ message: 'Identifiant de séance invalide.' });
  try {
    const scope = workspaceFilter(req);
    if (database) {
      const session = await database.attendanceSession.findFirst({
        where: { id, ...(Object.keys(scope).length ? { group: { is: scope } } : {}) },
        include: { group: { include: { workspace: true } }, attendances: { select: { status: true } } }
      });
      if (!session) return res.status(404).json({ message: 'Séance introuvable dans votre espace.' });
      if (!await assertWorkspaceFeature(req, res, 'sessionsEnabled', session.group.workspaceId)) return;
      if (session.status === 'closed') return res.status(409).json({ message: 'Une séance clôturée ne peut pas être rouverte.' });
      const opened = session.status === 'open' ? session : await database.attendanceSession.update({
        where: { id },
        data: { status: 'open', openedAt: new Date() },
        include: { group: { include: { workspace: true } }, attendances: { select: { status: true } } }
      });
      return res.json(sessionSummary(opened));
    }
    const session = demoSessions.find((candidate) => candidate.id === id &&
      matchesWorkspaceScope(req, demoGroups.find((group) => group.id === candidate.groupId) || {}));
    if (!session) return res.status(404).json({ message: 'Séance introuvable dans votre espace.' });
    if (!await assertWorkspaceFeature(req, res, 'sessionsEnabled', demoGroups.find((group) => group.id === session.groupId)?.workspaceId)) return;
    if (session.status === 'closed') return res.status(409).json({ message: 'Une séance clôturée ne peut pas être rouverte.' });
    session.status = 'open';
    session.openedAt ||= new Date();
    return res.json(sessionSummary(session));
  } catch (error) {
    return res.status(500).json({ message: 'Impossible d’ouvrir cette séance.', detail: error.message });
  }
});

app.post('/api/attendance/sessions/:id/close', authenticate, loadCurrentUser, validateWorkspaceSelection, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1) return res.status(400).json({ message: 'Identifiant de séance invalide.' });
  try {
    const scope = workspaceFilter(req);
    if (database) {
      const session = await database.attendanceSession.findFirst({
        where: { id, ...(Object.keys(scope).length ? { group: { is: scope } } : {}) },
        include: { group: true }
      });
      if (!session) return res.status(404).json({ message: 'Séance introuvable dans votre espace.' });
      if (!await assertWorkspaceFeature(req, res, 'sessionsEnabled', session.group.workspaceId)) return;
      if (session.status !== 'open') return res.status(409).json({ message: 'Seule une séance ouverte peut être clôturée.' });
      const workspace = await findWorkspace(session.group.workspaceId, false);
      const automaticAbsencesEnabled = workspace?.automaticAbsencesEnabled !== false;
      const result = await database.$transaction(async (transaction) => {
        const closed = await transaction.attendanceSession.updateMany({
          where: { id, status: 'open' },
          data: { status: 'closed', closedAt: new Date() }
        });
        if (!closed.count) return { closed: false, absences: 0 };
        if (automaticAbsencesEnabled) {
          const roster = await transaction.entity.findMany({
          where: { active: true, groupId: session.groupId },
          select: { id: true }
          });
          const existing = roster.length ? await transaction.attendance.findMany({
            where: { attendanceDate: session.sessionDate, entityId: { in: roster.map((entity) => entity.id) } },
            select: { entityId: true }
          }) : [];
          const marked = new Set(existing.map((record) => record.entityId));
          const missing = roster.filter((entity) => !marked.has(entity.id));
          if (missing.length) {
            await transaction.attendance.createMany({
              data: missing.map((entity) => ({
                entityId: entity.id,
                attendanceDate: session.sessionDate,
                status: 'absent',
                source: 'automatic',
                sessionId: id
              })),
              skipDuplicates: true
            });
          }
          return { closed: true, absences: missing.length, entityIds: missing.map((entity) => entity.id) };
        }
        return { closed: true, absences: 0, entityIds: [] };
      });
      if (!result.closed) return res.status(409).json({ message: 'Cette séance a déjà été clôturée.' });
      if (result.entityIds.length) {
        const [entities, attendanceRecords] = await Promise.all([
          database.entity.findMany({ where: { id: { in: result.entityIds } } }),
          database.attendance.findMany({
            where: { entityId: { in: result.entityIds }, sessionId: id, status: 'absent', attendanceDate: session.sessionDate }
          })
        ]);
        const entitiesById = new Map(entities.map((entity) => [entity.id, entity]));
        for (const attendance of attendanceRecords) {
          await notifyWorkspaceAttendance(entitiesById.get(attendance.entityId), attendance);
        }
      }
      const closed = await database.attendanceSession.findUnique({
        where: { id },
        include: { group: { include: { workspace: true } }, attendances: { select: { status: true } } }
      });
      return res.json({ ...sessionSummary(closed), automaticAbsences: result.absences });
    }
    const session = demoSessions.find((candidate) => candidate.id === id &&
      matchesWorkspaceScope(req, demoGroups.find((group) => group.id === candidate.groupId) || {}));
    if (!session) return res.status(404).json({ message: 'Séance introuvable dans votre espace.' });
    const workspaceId = demoGroups.find((group) => group.id === session.groupId)?.workspaceId;
    if (!await assertWorkspaceFeature(req, res, 'sessionsEnabled', workspaceId)) return;
    if (session.status !== 'open') return res.status(409).json({ message: 'Seule une séance ouverte peut être clôturée.' });
    const roster = demoEntities.filter((entity) => entity.active && entity.groupId === session.groupId);
    let automaticAbsences = 0;
    for (const entity of demoWorkspaces.find((workspace) => workspace.id === workspaceId)?.automaticAbsencesEnabled === false ? [] : roster) {
      const key = `${entity.id}:${session.sessionDate}`;
      if (demoAttendance.has(key)) continue;
      const attendance = {
        id: Date.now() + automaticAbsences,
        entityId: entity.id,
        date: session.sessionDate,
        status: 'absent',
        note: '',
        source: 'automatic',
        sessionId: id
      };
      demoAttendance.set(key, attendance);
      await notifyWorkspaceAttendance(entity, attendance);
      automaticAbsences += 1;
    }
    session.status = 'closed';
    session.closedAt = new Date();
    session.attendances = [...demoAttendance.values()].filter((attendance) => attendance.sessionId === id);
    return res.json({ ...sessionSummary(session), automaticAbsences });
  } catch (error) {
    return res.status(500).json({ message: 'Impossible de clôturer cette séance.', detail: error.message });
  }
});

app.post('/api/attendance/scan', authenticate, loadCurrentUser, validateWorkspaceSelection, async (req, res) => {
  const sessionId = Number(req.body?.sessionId);
  const badgeToken = typeof req.body?.badgeToken === 'string' ? req.body.badgeToken.trim() : '';
  if (!Number.isInteger(sessionId) || sessionId < 1 || badgeToken.length < 20 || badgeToken.length > 64) {
    return res.status(400).json({ message: 'Séance et badge QR valides requis.' });
  }
  try {
    const scope = workspaceFilter(req);
    const session = database
      ? await database.attendanceSession.findFirst({
          where: { id: sessionId, status: 'open', ...(Object.keys(scope).length ? { group: { is: scope } } : {}) },
          include: { group: true }
        })
      : demoSessions.find((candidate) => candidate.id === sessionId && candidate.status === 'open' &&
        matchesWorkspaceScope(req, demoGroups.find((group) => group.id === candidate.groupId) || {}));
    if (!session) return res.status(404).json({ message: 'Séance ouverte introuvable dans votre espace.' });
    const sessionWorkspaceId = database ? session.group.workspaceId : demoGroups.find((group) => group.id === session.groupId)?.workspaceId;
    if (!await assertWorkspaceFeature(req, res, 'sessionsEnabled', sessionWorkspaceId) ||
        !await assertWorkspaceFeature(req, res, 'qrAttendanceEnabled', sessionWorkspaceId)) return;
    const date = sessionDateString(session);
    const entity = database
      ? await database.entity.findFirst({ where: { badgeToken, active: true, groupId: session.groupId, ...scope } })
      : demoEntities.find((candidate) => candidate.badgeToken === badgeToken && candidate.active &&
        candidate.groupId === session.groupId && matchesWorkspaceScope(req, candidate));
    if (!entity) return res.status(404).json({ message: 'Badge inconnu ou personne non inscrite dans ce groupe.' });
    const now = new Date();
    const current = currentAttendanceTime();
    if (date !== current.date) return res.status(409).json({ message: 'Le pointage QR est disponible uniquement à la date de la séance.' });
    const [startHour, startMinute] = session.startTime.split(':').map(Number);
    const startMinutes = startHour * 60 + startMinute;
    if (current.minutes < startMinutes) return res.status(409).json({ message: 'La séance n’a pas encore commencé.' });
    const status = current.minutes > startMinutes + session.lateGraceMinutes ? 'late' : 'present';
    if (database) {
      const attendanceDate = dateTimeFor(date);
      const existing = await database.attendance.findUnique({
        where: { entityId_attendanceDate: { entityId: entity.id, attendanceDate } }
      });
      if (existing) return res.status(409).json({ message: 'Cette personne possède déjà un pointage pour cette date.' });
      const attendance = await database.attendance.create({
        data: {
          entityId: entity.id,
          attendanceDate,
          status,
          source: 'qr',
          checkInAt: now,
          sessionId,
          recordedBy: req.user.id
        }
      });
      await notifyWorkspaceAttendance(entity, attendance);
      return res.status(201).json({
        ok: true,
        attendanceId: attendance.id,
        entity: { id: entity.id, firstName: entity.firstName, lastName: entity.lastName },
        status,
        checkInAt: attendance.checkInAt
      });
    }
    const key = `${entity.id}:${date}`;
    if (demoAttendance.has(key)) return res.status(409).json({ message: 'Cette personne possède déjà un pointage pour cette date.' });
    const attendance = {
      id: Date.now(),
      entityId: entity.id,
      date,
      status,
      note: '',
      source: 'qr',
      checkInAt: now,
      sessionId,
      recordedBy: req.user.id
    };
    demoAttendance.set(key, attendance);
    session.attendances = [...(session.attendances || []), attendance];
    await notifyWorkspaceAttendance(entity, attendance);
    return res.status(201).json({
      ok: true,
      attendanceId: attendance.id,
      entity: { id: entity.id, firstName: entity.firstName, lastName: entity.lastName },
      status,
      checkInAt: now
    });
  } catch (error) {
    if (error.code === 'P2002') return res.status(409).json({ message: 'Cette personne possède déjà un pointage pour cette date.' });
    return res.status(500).json({ message: 'Impossible d’enregistrer ce scan QR.', detail: error.message });
  }
});

app.get('/api/attendance', authenticate, loadCurrentUser, validateWorkspaceSelection, async (req, res) => {
  const date = getDay(req.query.date);
  if (!date) return res.status(400).json({ message: 'La date doit respecter le format AAAA-MM-JJ.' });
  if (req.query.type && !entityTypes.includes(req.query.type)) return res.status(400).json({ message: 'Catégorie d’entité invalide.' });
  const entityWhere = { active: true, ...workspaceFilter(req) };
  if (req.query.type) entityWhere.entityType = req.query.type;
  try {
    if (database) {
      const attendanceDate = new Date(`${date}T00:00:00.000Z`);
      const entities = await database.entity.findMany({
        where: entityWhere,
        include: { attendances: { where: { attendanceDate }, include: { justification: true } }, group: true, workspace: true },
        orderBy: [{ lastName: 'asc' }, { firstName: 'asc' }]
      });
      return res.json({ date, rows: entities.map(({ attendances, ...entity }) => {
        const attendance = attendances[0];
        return publicEntity({
          ...entity,
          groupName: entity.group?.name || entity.groupName || null,
          status: attendance?.status || null,
          note: attendance?.note || '',
          attendanceId: attendance?.id || null,
          recordedAt: attendance?.updatedAt || null,
          checkInAt: attendance?.checkInAt || null,
          source: attendance?.source || null,
          sessionId: attendance?.sessionId || null,
          justification: attendance?.justification || null
        });
      }) });
    }
    const rows = demoEntities.filter((entity) => entity.active && matchesWorkspaceScope(req, entity) &&
      (!entityWhere.entityType || entity.entityType === entityWhere.entityType))
      .map((entity) => {
        const attendance = demoAttendance.get(`${entity.id}:${date}`);
        return publicEntity({
          ...entity,
          group: demoGroups.find((group) => group.id === entity.groupId) || null,
          workspace: demoWorkspaces.find((workspace) => workspace.id === entity.workspaceId) || null,
          status: attendance?.status || null,
          note: attendance?.note || '',
          attendanceId: attendance?.id || null,
          recordedAt: attendance?.updatedAt || null,
          checkInAt: attendance?.checkInAt || null,
          source: attendance?.source || null,
          sessionId: attendance?.sessionId || null,
          justification: demoJustifications.find((item) => item.attendanceId === attendance?.id) || null
        });
      });
    return res.json({ date, rows });
  } catch (error) {
    return res.status(500).json({ message: 'Impossible de charger les présences.', detail: error.message });
  }
});

app.get('/api/notifications', authenticate, loadCurrentUser, validateWorkspaceSelection, async (req, res) => {
  try {
    const scope = workspaceFilter(req);
    if (Object.hasOwn(scope, 'workspaceId') &&
        !await assertWorkspaceFeature(req, res, 'attendanceAlertsEnabled', scope.workspaceId)) return;
    const notifications = database
      ? await database.attendanceNotification.findMany({
          where: {
            recipientId: req.user.id,
            ...(Object.hasOwn(scope, 'workspaceId')
              ? { workspaceId: scope.workspaceId }
              : { workspace: { is: { attendanceAlertsEnabled: true } } })
          },
          include: { workspace: { select: { id: true, name: true } } },
          orderBy: [{ readAt: 'asc' }, { createdAt: 'desc' }],
          take: 100
        })
      : demoNotifications.filter((item) => item.recipientId === req.user.id &&
          (!Object.hasOwn(scope, 'workspaceId') || item.workspaceId === scope.workspaceId) &&
          demoWorkspaces.find((workspace) => workspace.id === item.workspaceId)?.attendanceAlertsEnabled !== false)
        .sort((left, right) => Number(Boolean(left.readAt)) - Number(Boolean(right.readAt)) || right.createdAt - left.createdAt)
        .slice(0, 100)
        .map((item) => ({ ...item, workspace: demoWorkspaces.find((workspace) => workspace.id === item.workspaceId) }));
    return res.json(notifications);
  } catch (error) {
    return res.status(500).json({ message: 'Impossible de charger les alertes de présence.', detail: error.message });
  }
});

app.patch('/api/notifications/:id/read', authenticate, loadCurrentUser, validateWorkspaceSelection, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1) return res.status(400).json({ message: 'Identifiant d’alerte invalide.' });
  try {
    const scope = workspaceFilter(req);
    if (database) {
      const current = await database.attendanceNotification.findFirst({
        where: { id, recipientId: req.user.id, ...(Object.hasOwn(scope, 'workspaceId') ? { workspaceId: scope.workspaceId } : {}) },
        select: { workspaceId: true }
      });
      if (!current) return res.status(404).json({ message: 'Alerte introuvable.' });
      if (!await assertWorkspaceFeature(req, res, 'attendanceAlertsEnabled', current.workspaceId)) return;
      const updated = await database.attendanceNotification.updateMany({
        where: { id, recipientId: req.user.id, workspaceId: current.workspaceId },
        data: { readAt: new Date() }
      });
      if (!updated.count) return res.status(404).json({ message: 'Alerte introuvable.' });
      return res.json({ ok: true });
    }
    const notification = demoNotifications.find((item) => item.id === id && item.recipientId === req.user.id &&
      matchesWorkspaceScope(req, { workspaceId: item.workspaceId }));
    if (!notification) return res.status(404).json({ message: 'Alerte introuvable.' });
    if (!await assertWorkspaceFeature(req, res, 'attendanceAlertsEnabled', notification.workspaceId)) return;
    notification.readAt = new Date();
    return res.json({ ok: true });
  } catch (error) {
    return res.status(500).json({ message: 'Impossible de marquer cette alerte comme lue.', detail: error.message });
  }
});

app.get('/api/attendance/justifications', authenticate, loadCurrentUser, validateWorkspaceSelection, async (req, res) => {
  const status = req.query.status || 'all';
  if (!['all', 'pending', 'approved', 'rejected'].includes(status)) {
    return res.status(400).json({ message: 'Filtre de justification invalide.' });
  }
  try {
    const scope = workspaceFilter(req);
    if (req.user.role !== 'admin' && !await assertWorkspaceFeature(req, res, 'justificationsEnabled')) return;
    const records = database
      ? await database.attendanceJustification.findMany({
          where: {
            ...(status !== 'all' ? { status } : {}),
            attendance: { entity: { ...scope, workspace: { justificationsEnabled: true } } }
          },
          include: {
            submitter: { select: { id: true, name: true } },
            reviewer: { select: { id: true, name: true } },
            attendance: { include: { entity: { include: { workspace: { select: { id: true, name: true } } } } } }
          },
          orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
          take: 100
        })
      : demoJustifications.filter((item) => {
          const attendance = [...demoAttendance.values()].find((candidate) => candidate.id === item.attendanceId);
          const entity = demoEntities.find((candidate) => candidate.id === attendance?.entityId);
          return (status === 'all' || item.status === status) &&
            (!Object.hasOwn(scope, 'workspaceId') || entity?.workspaceId === scope.workspaceId) &&
            demoWorkspaces.find((workspace) => workspace.id === entity?.workspaceId)?.justificationsEnabled !== false;
        }).sort((left, right) => left.status.localeCompare(right.status) || right.createdAt - left.createdAt)
        .slice(0, 100)
        .map((item) => {
          const attendance = [...demoAttendance.values()].find((candidate) => candidate.id === item.attendanceId);
          const entity = demoEntities.find((candidate) => candidate.id === attendance?.entityId);
          return {
            ...item,
            attendance: {
              ...attendance,
              entity: { ...entity, workspace: demoWorkspaces.find((workspace) => workspace.id === entity?.workspaceId) }
            }
          };
        });
    return res.json(records);
  } catch (error) {
    return res.status(500).json({ message: 'Impossible de charger les demandes de justification.', detail: error.message });
  }
});

app.post('/api/attendance/:id/justifications', authenticate, loadCurrentUser, validateWorkspaceSelection, async (req, res) => {
  const attendanceId = Number(req.params.id);
  const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : '';
  if (!Number.isInteger(attendanceId) || attendanceId < 1 || !reason || reason.length > 500) {
    return res.status(400).json({ message: 'Un motif de 1 à 500 caractères est requis.' });
  }
  try {
    if (database) {
      const attendance = await database.attendance.findFirst({
        where: { id: attendanceId, entity: workspaceFilter(req) },
        include: { entity: { select: { workspaceId: true } }, justification: true }
      });
      if (!attendance) return res.status(404).json({ message: 'Pointage introuvable dans votre espace.' });
      if (!await assertWorkspaceFeature(req, res, 'justificationsEnabled', attendance.entity.workspaceId)) return;
      if (attendance.status !== 'absent') return res.status(409).json({ message: 'Seule une absence peut recevoir une demande de justification.' });
      if (attendance.justification?.status === 'pending' || attendance.justification?.status === 'approved') {
        return res.status(409).json({ message: 'Une demande est déjà en cours ou approuvée pour cette absence.' });
      }
      const justification = attendance.justification
        ? await database.attendanceJustification.update({
            where: { attendanceId },
            data: { reason, status: 'pending', submittedBy: req.user.id, reviewedBy: null, reviewedAt: null, reviewNote: null }
          })
        : await database.attendanceJustification.create({ data: { attendanceId, reason, submittedBy: req.user.id } });
      return res.status(201).json(justification);
    }
    const attendance = [...demoAttendance.values()].find((item) => item.id === attendanceId);
    const entity = demoEntities.find((item) => item.id === attendance?.entityId);
    if (!attendance || !entity || !matchesWorkspaceScope(req, entity)) return res.status(404).json({ message: 'Pointage introuvable dans votre espace.' });
    if (!await assertWorkspaceFeature(req, res, 'justificationsEnabled', entity.workspaceId)) return;
    if (attendance.status !== 'absent') return res.status(409).json({ message: 'Seule une absence peut recevoir une demande de justification.' });
    let justification = demoJustifications.find((item) => item.attendanceId === attendanceId);
    if (justification?.status === 'pending' || justification?.status === 'approved') {
      return res.status(409).json({ message: 'Une demande est déjà en cours ou approuvée pour cette absence.' });
    }
    if (justification) Object.assign(justification, { reason, status: 'pending', submittedBy: req.user.id, reviewedBy: null, reviewedAt: null, reviewNote: '' });
    else {
      justification = { id: nextJustificationId++, attendanceId, reason, status: 'pending', submittedBy: req.user.id, reviewedBy: null, reviewedAt: null, reviewNote: '', createdAt: new Date() };
      demoJustifications.push(justification);
    }
    return res.status(201).json(justification);
  } catch (error) {
    if (error.code === 'P2002') return res.status(409).json({ message: 'Une demande de justification existe déjà pour ce pointage.' });
    return res.status(500).json({ message: 'Impossible de déposer cette justification.', detail: error.message });
  }
});

app.patch('/api/attendance/justifications/:id', authenticate, loadCurrentUser, validateWorkspaceSelection, requireAdmin, async (req, res) => {
  const id = Number(req.params.id);
  const status = req.body?.status;
  const reviewNote = typeof req.body?.reviewNote === 'string' ? req.body.reviewNote.trim() : '';
  if (!Number.isInteger(id) || id < 1 || !['approved', 'rejected'].includes(status) || reviewNote.length > 255) {
    return res.status(400).json({ message: 'Décision ou commentaire de validation invalide.' });
  }
  try {
    if (database) {
      const justification = await database.attendanceJustification.findFirst({
        where: { id, attendance: { entity: workspaceFilter(req) } },
        include: { attendance: { include: { entity: { select: { workspaceId: true } } } } }
      });
      if (!justification) return res.status(404).json({ message: 'Demande de justification introuvable.' });
      if (!await assertWorkspaceFeature(req, res, 'justificationsEnabled', justification.attendance.entity.workspaceId)) return;
      if (justification.status !== 'pending') return res.status(409).json({ message: 'Cette demande a déjà été traitée.' });
      const data = { status, reviewNote: reviewNote || null, reviewedBy: req.user.id, reviewedAt: new Date() };
      const updated = await database.$transaction(async (transaction) => {
        const result = await transaction.attendanceJustification.updateMany({ where: { id, status: 'pending' }, data });
        if (!result.count) return null;
        if (status === 'approved') {
          await transaction.attendance.update({
            where: { id: justification.attendanceId },
            data: { status: 'excused', note: justification.reason }
          });
        }
        return transaction.attendanceJustification.findUnique({ where: { id } });
      });
      if (!updated) return res.status(409).json({ message: 'Cette demande a déjà été traitée.' });
      return res.json(updated);
    }
    const justification = demoJustifications.find((item) => item.id === id);
    const attendance = [...demoAttendance.values()].find((item) => item.id === justification?.attendanceId);
    const entity = demoEntities.find((item) => item.id === attendance?.entityId);
    if (!justification || !entity || !matchesWorkspaceScope(req, entity)) return res.status(404).json({ message: 'Demande de justification introuvable.' });
    if (!await assertWorkspaceFeature(req, res, 'justificationsEnabled', entity.workspaceId)) return;
    if (justification.status !== 'pending') return res.status(409).json({ message: 'Cette demande a déjà été traitée.' });
    Object.assign(justification, { status, reviewNote, reviewedBy: req.user.id, reviewedAt: new Date() });
    if (status === 'approved') {
      attendance.status = 'excused';
      attendance.note = justification.reason;
    }
    return res.json(justification);
  } catch (error) {
    return res.status(500).json({ message: 'Impossible de traiter cette justification.', detail: error.message });
  }
});

app.get('/api/attendance/history', authenticate, loadCurrentUser, validateWorkspaceSelection, async (req, res) => {
  const from = getDay(req.query.from);
  const to = getDay(req.query.to);
  const type = req.query.type || 'all';
  const status = req.query.status || 'all';
  const entityId = req.query.entityId === undefined ? null : Number(req.query.entityId);
  const page = req.query.page === undefined ? 1 : Number(req.query.page);
  const limit = req.query.limit === undefined ? 50 : Number(req.query.limit);
  if (!from || !to || from > to) return res.status(400).json({ message: 'La période doit contenir des dates valides et être chronologique.' });
  if ((new Date(`${to}T00:00:00Z`) - new Date(`${from}T00:00:00Z`)) / 86400000 > 366) {
    return res.status(400).json({ message: 'La période ne peut pas dépasser 367 jours.' });
  }
  if (!['all', ...entityTypes].includes(type) || !['all', ...attendanceStatuses].includes(status) ||
      (entityId !== null && (!Number.isInteger(entityId) || entityId < 1)) ||
      !Number.isInteger(page) || page < 1 || !Number.isInteger(limit) || limit < 1 || limit > 100) {
    return res.status(400).json({ message: 'Les filtres ou la pagination sont invalides.' });
  }
  try {
    if (!await assertWorkspaceFeature(req, res, 'reportsEnabled')) return;
    let rows;
    if (database) {
      const where = {
        attendanceDate: {
          gte: new Date(`${from}T00:00:00.000Z`),
          lte: new Date(`${to}T00:00:00.000Z`)
        }
      };
      if (status !== 'all') where.status = status;
      if (entityId !== null) where.entityId = entityId;
      const entityScope = { ...workspaceFilter(req), ...(type !== 'all' ? { entityType: type } : {}) };
      if (Object.keys(entityScope).length || req.user.role === 'admin' && !Object.hasOwn(entityScope, 'workspaceId')) {
        where.entity = {
          is: {
            ...entityScope,
            ...(!Object.hasOwn(entityScope, 'workspaceId') ? { workspace: { is: { reportsEnabled: true } } } : {})
          }
        };
      }
      const [count, records] = await Promise.all([
        database.attendance.count({ where }),
        database.attendance.findMany({
        where,
        include: { entity: { include: { workspace: true } }, session: { select: { title: true } } },
        orderBy: [{ attendanceDate: 'desc' }, { updatedAt: 'desc' }, { id: 'desc' }],
        take: limit,
        skip: (page - 1) * limit
      })
      ]);
      rows = { count, items: records.map((record) => ({
        id: record.id,
        date: record.attendanceDate.toISOString().slice(0, 10),
        status: record.status,
        note: record.note || '',
        recordedAt: record.updatedAt,
        checkInAt: record.checkInAt,
        source: record.source,
        sessionTitle: record.session?.title || '',
        entity: publicEntity(record.entity)
      })) };
    } else {
      const matching = [...demoAttendance.values()].filter((record) => {
        const entity = demoEntities.find((candidate) => candidate.id === record.entityId);
        const scope = workspaceFilter(req);
        return record.date >= from && record.date <= to &&
          (status === 'all' || record.status === status) &&
          (type === 'all' || entity?.entityType === type) &&
          (!Object.keys(scope).length || entity?.workspaceId === scope.workspaceId) &&
          (Object.hasOwn(scope, 'workspaceId') || demoWorkspaces.find((workspace) => workspace.id === entity?.workspaceId)?.reportsEnabled !== false) &&
          (entityId === null || record.entityId === entityId);
      }).sort((left, right) => right.date.localeCompare(left.date) || right.id - left.id);
      rows = {
        count: matching.length,
        items: matching.slice((page - 1) * limit, page * limit).map((record) => ({
          ...record,
          sessionTitle: demoSessions.find((session) => session.id === record.sessionId)?.title || '',
          entity: publicEntity({
            ...demoEntities.find((candidate) => candidate.id === record.entityId),
            workspace: demoWorkspaces.find((workspace) => workspace.id === demoEntities.find((candidate) => candidate.id === record.entityId)?.workspaceId) || null
          })
        }))
      };
    }
    return res.json({ from, to, page, limit, total: rows.count, pages: Math.ceil(rows.count / limit), rows: rows.items });
  } catch (error) {
    return res.status(500).json({ message: 'Impossible de charger l’historique des présences.', detail: error.message });
  }
});

app.post('/api/attendance', authenticate, loadCurrentUser, validateWorkspaceSelection, async (req, res) => {
  const entityId = Number(req.body?.entityId);
  const date = getDay(req.body?.date);
  const sessionId = req.body?.sessionId == null || req.body.sessionId === '' ? null : Number(req.body.sessionId);
  const { status, note } = req.body || {};
  if (!Number.isInteger(entityId) || entityId < 1 || !date || !attendanceStatuses.includes(status) ||
      (sessionId !== null && (!Number.isInteger(sessionId) || sessionId < 1)) ||
      (note != null && (typeof note !== 'string' || note.length > 255))) {
    return res.status(400).json({ message: 'Entité, date ou statut de présence invalide.' });
  }
  try {
    if (database) {
      const entity = await database.entity.findFirst({ where: { id: entityId, active: true, ...workspaceFilter(req) } });
      if (!entity) return res.status(404).json({ message: 'Entité introuvable ou inactive.' });
      if (status === 'excused' && req.user.role !== 'admin' &&
          (await findWorkspace(entity.workspaceId, false))?.justificationsEnabled !== false) {
        return res.status(403).json({ message: 'Un administrateur doit approuver la justification avant de marquer l’absence comme excusée.' });
      }
      if (sessionId !== null) {
        const session = await database.attendanceSession.findFirst({
          where: { id: sessionId, sessionDate: dateTimeFor(date), groupId: entity.groupId },
          include: { group: { select: { workspaceId: true } } }
        });
        if (!session) return res.status(409).json({ message: 'La séance ne correspond pas à cette personne ou à cette date.' });
        if (!await assertWorkspaceFeature(req, res, 'sessionsEnabled', session.group.workspaceId)) return;
      }
      const checkInAt = status === 'present' || status === 'late' ? new Date() : null;
      const attendanceDate = dateTimeFor(date);
      const previous = await database.attendance.findUnique({
        where: { entityId_attendanceDate: { entityId, attendanceDate } },
        select: { status: true }
      });
      const attendance = await database.attendance.upsert({
        where: { entityId_attendanceDate: { entityId, attendanceDate } },
        create: {
          entityId,
          attendanceDate,
          status,
          note: note?.trim() || null,
          source: 'manual',
          checkInAt,
          sessionId,
          recordedBy: req.user.id
        },
        update: {
          status,
          note: note?.trim() || null,
          source: 'manual',
          checkInAt,
          sessionId,
          recordedBy: req.user.id
        }
      });
      if (previous?.status !== status) await notifyWorkspaceAttendance(entity, attendance);
      return res.status(200).json({
        ok: true,
        id: attendance.id,
        entityId,
        date,
        status,
        note: note?.trim() || '',
        checkInAt: attendance.checkInAt,
        source: attendance.source
      });
    }
    const scope = workspaceFilter(req);
    const entity = demoEntities.find((candidate) => candidate.id === entityId && candidate.active &&
      (!Object.keys(scope).length || candidate.workspaceId === scope.workspaceId));
    if (!entity) return res.status(404).json({ message: 'Entité introuvable ou inactive.' });
    if (status === 'excused' && req.user.role !== 'admin' &&
        demoWorkspaces.find((workspace) => workspace.id === entity.workspaceId)?.justificationsEnabled !== false) {
      return res.status(403).json({ message: 'Un administrateur doit approuver la justification avant de marquer l’absence comme excusée.' });
    }
    if (sessionId !== null) {
      const session = demoSessions.find((candidate) => candidate.id === sessionId &&
        candidate.sessionDate === date && candidate.groupId === entity.groupId);
      if (!session) return res.status(409).json({ message: 'La séance ne correspond pas à cette personne ou à cette date.' });
      if (!await assertWorkspaceFeature(req, res, 'sessionsEnabled', entity.workspaceId)) return;
    }
    const key = `${entityId}:${date}`;
    const previousStatus = demoAttendance.get(key)?.status;
    const attendance = {
      ...(demoAttendance.get(key) || {}),
      id: Date.now(),
      entityId,
      date,
      status,
      note: note?.trim() || '',
      source: 'manual',
      checkInAt: status === 'present' || status === 'late' ? new Date() : null,
      sessionId,
      recordedBy: req.user.id
    };
    demoAttendance.set(key, attendance);
    if (previousStatus !== status) await notifyWorkspaceAttendance(entity, attendance);
    return res.status(200).json({ ok: true, ...attendance });
  } catch (error) {
    return res.status(500).json({ message: 'Impossible d’enregistrer la présence.', detail: error.message });
  }
});

app.get('/api/dashboard', authenticate, loadCurrentUser, validateWorkspaceSelection, async (req, res) => {
  const date = getDay(req.query.date);
  if (!date) return res.status(400).json({ message: 'La date doit respecter le format AAAA-MM-JJ.' });
  try {
    const weekStart = new Date(`${date}T00:00:00Z`);
    weekStart.setUTCDate(weekStart.getUTCDate() - 6);
    const from = weekStart.toISOString().slice(0, 10);
    const attendanceDate = new Date(`${date}T00:00:00.000Z`);
    const rows = database
      ? await database.entity.findMany({
          where: { active: true, ...workspaceFilter(req) },
          select: { id: true, entityType: true, attendances: { where: { attendanceDate }, select: { status: true } } }
        })
      : demoEntities.filter((entity) => entity.active &&
          (!Object.keys(workspaceFilter(req)).length || entity.workspaceId === workspaceFilter(req).workspaceId)).map((entity) => ({
          entityType: entity.entityType,
          attendances: demoAttendance.has(`${entity.id}:${date}`) ? [demoAttendance.get(`${entity.id}:${date}`)] : []
        }));
    const weekRecords = database
      ? await database.attendance.findMany({
          where: {
            attendanceDate: {
              gte: new Date(`${from}T00:00:00.000Z`),
              lte: attendanceDate
            },
            entity: { is: { active: true, ...workspaceFilter(req) } }
          },
          include: { entity: { include: { workspace: true } } },
          orderBy: { updatedAt: 'desc' }
        })
      : [...demoAttendance.values()].filter((record) => record.date >= from && record.date <= date && demoEntities.some((entity) => entity.id === record.entityId && entity.active &&
          (!Object.keys(workspaceFilter(req)).length || entity.workspaceId === workspaceFilter(req).workspaceId)))
        .map((record) => ({ ...record, entity: demoEntities.find((entity) => entity.id === record.entityId) }));
    const weekByDate = new Map();
    for (let offset = 0; offset < 7; offset += 1) {
      const current = new Date(`${from}T00:00:00Z`);
      current.setUTCDate(current.getUTCDate() + offset);
      const currentDate = current.toISOString().slice(0, 10);
      weekByDate.set(currentDate, { date: currentDate, present: 0, late: 0, absent: 0, excused: 0 });
    }
    for (const record of weekRecords) {
      const recordDate = record.attendanceDate ? record.attendanceDate.toISOString().slice(0, 10) : record.date;
      const day = weekByDate.get(recordDate);
      if (day && attendanceStatuses.includes(record.status)) day[record.status] += 1;
    }
    const summary = { total: rows.length, marked: 0, present: 0, late: 0, absent: 0, excused: 0, byType: { student: 0, staff: 0, training: 0 } };
    for (const row of rows) {
      summary.byType[row.entityType] += 1;
      const status = row.attendances?.[0]?.status;
      if (status) {
        summary.marked += 1;
        summary[status] += 1;
      }
    }
    const recent = weekRecords.filter((record) => (record.attendanceDate ? record.attendanceDate.toISOString().slice(0, 10) : record.date) === date)
      .sort((left, right) => new Date(right.updatedAt || right.id).getTime() - new Date(left.updatedAt || left.id).getTime())
      .slice(0, 6).map((record) => {
      const entity = record.entity || demoEntities.find((candidate) => candidate.id === record.entityId);
      return {
        id: record.id,
        firstName: entity.firstName,
        lastName: entity.lastName,
        entityType: entity.entityType,
        groupName: entity.groupName || '',
        workspaceName: entity.workspace?.name || demoWorkspaces.find((workspace) => workspace.id === entity.workspaceId)?.name || '',
        status: record.status,
        recordedAt: record.updatedAt || null
      };
    });
    return res.json({
      date,
      ...summary,
      unmarked: summary.total - summary.marked,
      rate: summary.present + summary.late + summary.absent
        ? Math.round((summary.present + summary.late) / (summary.present + summary.late + summary.absent) * 100)
        : 0,
      week: [...weekByDate.values()],
      recent
    });
  } catch (error) {
    return res.status(500).json({ message: 'Impossible de charger le tableau de bord.', detail: error.message });
  }
});

app.use((error, _req, res, _next) => {
  console.error('Erreur API non traitée:', error);
  res.status(500).json({ message: 'Une erreur serveur est survenue.' });
});

async function start() {
  if (process.env.NODE_ENV === 'production' && (!process.env.JWT_SECRET || (database && !process.env.ADMIN_PASSWORD))) {
    throw new Error('JWT_SECRET et ADMIN_PASSWORD doivent être définis en production.');
  }
  if (database) {
    await database.$connect();
    const adminEmail = (process.env.ADMIN_EMAIL || 'admin@presencehub.local').trim().toLowerCase();
    const admin = await database.user.findUnique({ where: { email: adminEmail } });
    if (!admin) {
      const passwordHash = await bcrypt.hash(process.env.ADMIN_PASSWORD || 'admin123', 10);
      await database.user.create({ data: { name: process.env.ADMIN_NAME || 'Sophie Laurent', email: adminEmail, passwordHash, role: 'admin' } });
    }
  }
  app.listen(port, '127.0.0.1', () => {
    console.log(`PresenceHub API listening on http://127.0.0.1:${port}${database ? ' (MySQL/Prisma)' : ' (mode mémoire)'}`);
  });
}

start().catch((error) => {
  console.error('Échec du démarrage de PresenceHub:', error);
  process.exitCode = 1;
});
