import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { randomBytes } from 'node:crypto';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

const demoEntities = [
  { firstName: 'Amina', lastName: 'Diallo', entityType: 'student', groupName: 'Terminale S', email: 'amina.diallo@presencehub.demo' },
  { firstName: 'Thomas', lastName: 'Bernard', entityType: 'student', groupName: '2nde A', email: 'thomas.bernard@presencehub.demo' },
  { firstName: 'Yanis', lastName: 'Benali', entityType: 'student', groupName: 'Première STMG', email: 'yanis.benali@presencehub.demo' },
  { firstName: 'Louise', lastName: 'Caron', entityType: 'student', groupName: 'Terminale L', email: 'louise.caron@presencehub.demo' },
  { firstName: 'Moussa', lastName: 'Traoré', entityType: 'student', groupName: '3e B', email: 'moussa.traore@presencehub.demo' },
  { firstName: 'Sarah', lastName: 'Morel', entityType: 'student', groupName: '1re S', email: 'sarah.morel@presencehub.demo' },
  { firstName: 'Inès', lastName: 'Robert', entityType: 'student', groupName: '2nde A', email: 'ines.robert@presencehub.demo' },
  { firstName: 'Lucas', lastName: 'Petit', entityType: 'student', groupName: 'Terminale S', email: 'lucas.petit@presencehub.demo' },
  { firstName: 'Nadia', lastName: 'Martin', entityType: 'staff', groupName: 'Enseignante · Mathématiques', email: 'nadia.martin@presencehub.demo' },
  { firstName: 'Paul', lastName: 'Roux', entityType: 'staff', groupName: 'Enseignant · Histoire', email: 'paul.roux@presencehub.demo' },
  { firstName: 'Fatou', lastName: 'Sow', entityType: 'staff', groupName: 'Enseignante · Français', email: 'fatou.sow@presencehub.demo' },
  { firstName: 'Sarah', lastName: 'Morel', entityType: 'staff', groupName: 'Administration', email: 'sarah.morel.staff@presencehub.demo' },
  { firstName: 'David', lastName: 'Leroy', entityType: 'staff', groupName: 'Personnel technique', email: 'david.leroy@presencehub.demo' },
  { firstName: 'Karim', lastName: 'Ouedraogo', entityType: 'training', groupName: 'Formation Excel avancé', email: 'karim.ouedraogo@presencehub.demo' },
  { firstName: 'Julie', lastName: 'Fontaine', entityType: 'training', groupName: 'Formation Excel avancé', email: 'julie.fontaine@presencehub.demo' },
  { firstName: 'Mamadou', lastName: 'Barry', entityType: 'training', groupName: 'Formation bureautique', email: 'mamadou.barry@presencehub.demo' },
  { firstName: 'Emma', lastName: 'Lopez', entityType: 'training', groupName: 'Formation bureautique', email: 'emma.lopez@presencehub.demo' },
  { firstName: 'Hugo', lastName: 'Garcia', entityType: 'training', groupName: 'Formation premiers secours', email: 'hugo.garcia@presencehub.demo' },
  { firstName: 'Aïcha', lastName: 'Koné', entityType: 'training', groupName: 'Formation premiers secours', email: 'aicha.kone@presencehub.demo' }
];
const workspaceDefinitions = [
  { code: 'etablissement-demo', name: 'Établissement Démo', type: 'school' },
  { code: 'centre-formation-demo', name: 'Centre de formation Démo', type: 'training_center' }
];

const statuses = ['present', 'present', 'present', 'late', 'absent', 'excused'];

function groupCode(entityType, name, academicYear) {
  const slug = name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const year = academicYear ? `-${academicYear.replace(/[^a-zA-Z0-9]+/g, '-')}` : '';
  return `${entityType}-${slug}${year}`.slice(0, 120);
}

function dayAtOffset(offset) {
  const today = new Date();
  return new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() - offset));
}

async function seed() {
  const adminEmail = (process.env.ADMIN_EMAIL || 'admin@presencehub.local').trim().toLowerCase();
  const adminPassword = process.env.ADMIN_PASSWORD || 'admin123';
  const adminPasswordHash = await bcrypt.hash(adminPassword, 10);
  const admin = await prisma.user.upsert({
    where: { email: adminEmail },
    update: { role: 'admin', workspaceId: null },
    create: {
      name: process.env.ADMIN_NAME || 'Sophie Laurent',
      email: adminEmail,
      passwordHash: adminPasswordHash,
      role: 'admin'
    }
  });

  const workspaces = new Map();
  for (const data of workspaceDefinitions) {
    const workspace = await prisma.workspace.upsert({
      where: { code: data.code },
      update: { name: data.name, type: data.type, active: true },
      create: data
    });
    workspaces.set(data.type, workspace);
  }
  const schoolWorkspace = workspaces.get('school');
  const trainingWorkspace = workspaces.get('training_center');

  const demoUserEmail = 'user@presencehub.local';
  const demoUserHash = await bcrypt.hash(process.env.DEMO_USER_PASSWORD || 'user123', 10);
  await prisma.user.upsert({
    where: { email: demoUserEmail },
    update: { name: 'Utilisateur Démo', passwordHash: demoUserHash, role: 'user', workspaceId: schoolWorkspace.id },
    create: {
      name: 'Utilisateur Démo',
      email: demoUserEmail,
      passwordHash: demoUserHash,
      role: 'user',
      workspaceId: schoolWorkspace.id
    }
  });
  await prisma.user.updateMany({
    where: { role: 'user', workspaceId: null },
    data: { workspaceId: schoolWorkspace.id }
  });

  const uniqueGroups = new Map();
  for (const entity of demoEntities) {
    const academicYear = entity.entityType === 'student' ? '2026-2027' : null;
    const key = `${entity.entityType}:${entity.groupName}:${academicYear || ''}`;
    if (!uniqueGroups.has(key)) {
      uniqueGroups.set(key, {
        code: groupCode(entity.entityType, entity.groupName, academicYear),
        name: entity.groupName,
        entityType: entity.entityType,
        academicYear,
        description: null
      });
    }
  }
  const groups = new Map();
  for (const data of uniqueGroups.values()) {
    const workspace = data.entityType === 'training' ? trainingWorkspace : schoolWorkspace;
    const code = `w${workspace.id}-${data.code}`.slice(0, 120);
    const legacy = await prisma.group.findUnique({ where: { code: data.code } });
    const group = legacy
      ? await prisma.group.update({
          where: { id: legacy.id },
          data: { ...data, code, workspaceId: workspace.id, active: true }
        })
      : await prisma.group.upsert({
          where: { code },
          update: { ...data, workspaceId: workspace.id, active: true },
          create: { ...data, code, workspaceId: workspace.id }
        });
    groups.set(`${group.entityType}:${group.name}`, group);
  }
  const entities = [];
  for (const data of demoEntities) {
    const group = groups.get(`${data.entityType}:${data.groupName}`);
    const existing = await prisma.entity.findFirst({ where: { email: data.email } });
    const entity = existing
      ? await prisma.entity.update({
          where: { id: existing.id },
          data: { ...data, groupId: group.id, workspaceId: group.workspaceId, active: true, ...(existing.badgeToken ? {} : { badgeToken: randomBytes(24).toString('base64url') }) }
        })
      : await prisma.entity.create({
          data: { ...data, groupId: group.id, workspaceId: group.workspaceId, badgeToken: randomBytes(24).toString('base64url') }
        });
    entities.push(entity);
  }

  const sessionDate = dayAtOffset(0);
  const sessions = new Map();
  for (const group of groups.values()) {
    let session = await prisma.attendanceSession.findUnique({
      where: { groupId_sessionDate: { groupId: group.id, sessionDate } }
    });
    if (!session) {
      session = await prisma.attendanceSession.create({
        data: {
          groupId: group.id,
          sessionDate,
          title: group.name,
          startTime: '08:00',
          lateGraceMinutes: 10,
          status: 'scheduled',
          createdBy: admin.id
        }
      });
    }
    sessions.set(group.id, session);
  }

  let attendanceCount = 0;
  for (let dayOffset = 0; dayOffset < 7; dayOffset += 1) {
    const attendanceDate = dayAtOffset(dayOffset);
    for (let entityIndex = 0; entityIndex < entities.length; entityIndex += 1) {
      if ((entityIndex + dayOffset * 2) % 11 === 0) continue;

      const status = statuses[(entityIndex * 3 + dayOffset) % statuses.length];
      const session = dayOffset === 0 ? sessions.get(entities[entityIndex].groupId) : null;
      const checkInAt = status === 'present' || status === 'late'
        ? new Date(`${attendanceDate.toISOString().slice(0, 10)}T${status === 'late' ? '08:25' : '08:05'}:00.000Z`)
        : null;
      await prisma.attendance.upsert({
        where: {
          entityId_attendanceDate: {
            entityId: entities[entityIndex].id,
            attendanceDate
          }
        },
        update: {
          status,
          note: status === 'late' ? 'Arrivée après l’heure prévue' : null,
          source: 'manual',
          checkInAt,
          sessionId: session?.id || null,
          recordedBy: admin.id
        },
        create: {
          entityId: entities[entityIndex].id,
          attendanceDate,
          status,
          note: status === 'late' ? 'Arrivée après l’heure prévue' : null,
          source: 'manual',
          checkInAt,
          sessionId: session?.id || null,
          recordedBy: admin.id
        }
      });
      attendanceCount += 1;
    }
  }

  console.log(`Seed terminé : ${workspaceDefinitions.length} espaces, ${entities.length} entités, ${sessions.size} séances et ${attendanceCount} pointages sur 7 jours.`);
  console.log(`Compte utilisateur démo : ${demoUserEmail} / DEMO_USER_PASSWORD.`);
}

seed()
  .catch((error) => {
    console.error('Échec du seed Prisma :', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
