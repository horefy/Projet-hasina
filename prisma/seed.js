import 'dotenv/config';
import bcrypt from 'bcryptjs';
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
    update: {},
    create: {
      name: process.env.ADMIN_NAME || 'Sophie Laurent',
      email: adminEmail,
      passwordHash: adminPasswordHash,
      role: 'admin'
    }
  });

  const demoUserEmail = 'user@presencehub.local';
  const demoUserHash = await bcrypt.hash(process.env.DEMO_USER_PASSWORD || 'user123', 10);
  await prisma.user.upsert({
    where: { email: demoUserEmail },
    update: { name: 'Utilisateur Démo', passwordHash: demoUserHash, role: 'user' },
    create: {
      name: 'Utilisateur Démo',
      email: demoUserEmail,
      passwordHash: demoUserHash,
      role: 'user'
    }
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
    const group = await prisma.group.upsert({
      where: { code: data.code },
      update: { name: data.name, entityType: data.entityType, academicYear: data.academicYear, active: true },
      create: data
    });
    groups.set(`${group.entityType}:${group.name}`, group);
  }

  const entities = [];
  for (const data of demoEntities) {
    const group = groups.get(`${data.entityType}:${data.groupName}`);
    const existing = await prisma.entity.findFirst({ where: { email: data.email } });
    const entity = existing
      ? await prisma.entity.update({ where: { id: existing.id }, data: { ...data, groupId: group.id, active: true } })
      : await prisma.entity.create({ data: { ...data, groupId: group.id } });
    entities.push(entity);
  }

  let attendanceCount = 0;
  for (let dayOffset = 0; dayOffset < 7; dayOffset += 1) {
    const attendanceDate = dayAtOffset(dayOffset);
    for (let entityIndex = 0; entityIndex < entities.length; entityIndex += 1) {
      if ((entityIndex + dayOffset * 2) % 11 === 0) continue;

      const status = statuses[(entityIndex * 3 + dayOffset) % statuses.length];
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
          recordedBy: admin.id
        },
        create: {
          entityId: entities[entityIndex].id,
          attendanceDate,
          status,
          note: status === 'late' ? 'Arrivée après l’heure prévue' : null,
          recordedBy: admin.id
        }
      });
      attendanceCount += 1;
    }
  }

  console.log(`Seed terminé : ${entities.length} entités, 2 comptes et ${attendanceCount} pointages sur 7 jours.`);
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
