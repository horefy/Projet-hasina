CREATE DATABASE IF NOT EXISTS presencehub CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE presencehub;

CREATE TABLE IF NOT EXISTS workspaces (
  id INT AUTO_INCREMENT PRIMARY KEY,
  code VARCHAR(80) NOT NULL UNIQUE,
  name VARCHAR(120) NOT NULL,
  type ENUM('school', 'training_center') NOT NULL,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  sessions_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  qr_attendance_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  automatic_absences_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  reports_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  justifications_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  attendance_alerts_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  recurring_sessions_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_workspaces_type_active (type, active)
);

CREATE TABLE IF NOT EXISTS users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  email VARCHAR(180) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  role ENUM('admin', 'user') NOT NULL DEFAULT 'user',
  workspace_id INT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_user_workspace FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS `groups` (
  id INT AUTO_INCREMENT PRIMARY KEY,
  code VARCHAR(120) NOT NULL UNIQUE,
  name VARCHAR(120) NOT NULL,
  entity_type ENUM('student', 'staff', 'training') NOT NULL,
  academic_year VARCHAR(20),
  description VARCHAR(255),
  workspace_id INT NOT NULL,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_groups_workspace_type_active (workspace_id, entity_type, active),
  CONSTRAINT fk_group_workspace FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE RESTRICT
);

CREATE TABLE IF NOT EXISTS entities (
  id INT AUTO_INCREMENT PRIMARY KEY,
  first_name VARCHAR(100) NOT NULL,
  last_name VARCHAR(100) NOT NULL,
  entity_type ENUM('student', 'staff', 'training') NOT NULL,
  group_name VARCHAR(150),
  group_id INT,
  badge_token VARCHAR(64) UNIQUE,
  workspace_id INT NOT NULL,
  email VARCHAR(180),
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_entities_workspace_type_active (workspace_id, entity_type, active),
  CONSTRAINT fk_entity_group FOREIGN KEY (group_id) REFERENCES `groups`(id) ON DELETE SET NULL,
  CONSTRAINT fk_entity_workspace FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE RESTRICT
);

CREATE TABLE IF NOT EXISTS attendance_schedules (
  id INT AUTO_INCREMENT PRIMARY KEY,
  group_id INT NOT NULL,
  workspace_id INT NOT NULL,
  title VARCHAR(120) NOT NULL,
  start_time VARCHAR(5) NOT NULL,
  late_grace_minutes INT NOT NULL DEFAULT 10,
  weekdays VARCHAR(20) NOT NULL,
  valid_from DATE NOT NULL,
  valid_until DATE NOT NULL,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_by INT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_attendance_schedules_workspace (workspace_id, active, valid_from, valid_until),
  CONSTRAINT fk_attendance_schedule_group FOREIGN KEY (group_id) REFERENCES `groups`(id) ON DELETE CASCADE,
  CONSTRAINT fk_attendance_schedule_workspace FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE,
  CONSTRAINT fk_attendance_schedule_user FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS attendance_sessions (
  id INT AUTO_INCREMENT PRIMARY KEY,
  group_id INT NOT NULL,
  session_date DATE NOT NULL,
  title VARCHAR(120) NOT NULL,
  start_time VARCHAR(5) NOT NULL,
  late_grace_minutes INT NOT NULL DEFAULT 10,
  status ENUM('scheduled', 'open', 'closed') NOT NULL DEFAULT 'scheduled',
  opened_at TIMESTAMP NULL,
  closed_at TIMESTAMP NULL,
  created_by INT,
  schedule_id INT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY unique_group_session_date (group_id, session_date),
  KEY idx_sessions_date_status (session_date, status),
  CONSTRAINT fk_attendance_session_group FOREIGN KEY (group_id) REFERENCES `groups`(id) ON DELETE RESTRICT,
  CONSTRAINT fk_attendance_session_user FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT fk_attendance_session_schedule FOREIGN KEY (schedule_id) REFERENCES attendance_schedules(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS attendance (
  id INT AUTO_INCREMENT PRIMARY KEY,
  entity_id INT NOT NULL,
  attendance_date DATE NOT NULL,
  status ENUM('present', 'late', 'absent', 'excused') NOT NULL,
  note VARCHAR(255),
  source ENUM('manual', 'qr', 'automatic') NOT NULL DEFAULT 'manual',
  check_in_at TIMESTAMP NULL,
  session_id INT,
  recorded_by INT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY unique_entity_date (entity_id, attendance_date),
  KEY idx_attendance_session (session_id),
  CONSTRAINT fk_attendance_entity FOREIGN KEY (entity_id) REFERENCES entities(id) ON DELETE CASCADE,
  CONSTRAINT fk_attendance_session FOREIGN KEY (session_id) REFERENCES attendance_sessions(id) ON DELETE SET NULL,
  CONSTRAINT fk_attendance_user FOREIGN KEY (recorded_by) REFERENCES users(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS attendance_justifications (
  id INT AUTO_INCREMENT PRIMARY KEY,
  attendance_id INT NOT NULL UNIQUE,
  submitted_by INT,
  reason VARCHAR(500) NOT NULL,
  status ENUM('pending', 'approved', 'rejected') NOT NULL DEFAULT 'pending',
  reviewed_by INT,
  reviewed_at TIMESTAMP NULL,
  review_note VARCHAR(255),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_justifications_status_created (status, created_at),
  CONSTRAINT fk_justification_attendance FOREIGN KEY (attendance_id) REFERENCES attendance(id) ON DELETE CASCADE,
  CONSTRAINT fk_justification_submitter FOREIGN KEY (submitted_by) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT fk_justification_reviewer FOREIGN KEY (reviewed_by) REFERENCES users(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS attendance_notifications (
  id INT AUTO_INCREMENT PRIMARY KEY,
  recipient_id INT NOT NULL,
  workspace_id INT NOT NULL,
  attendance_id INT NOT NULL,
  title VARCHAR(120) NOT NULL,
  message VARCHAR(255) NOT NULL,
  read_at TIMESTAMP NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  KEY idx_attendance_notifications_recipient (recipient_id, read_at, created_at),
  KEY idx_attendance_notifications_workspace (workspace_id, created_at),
  CONSTRAINT fk_attendance_notification_user FOREIGN KEY (recipient_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_attendance_notification_workspace FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE,
  CONSTRAINT fk_attendance_notification_record FOREIGN KEY (attendance_id) REFERENCES attendance(id) ON DELETE CASCADE
);
