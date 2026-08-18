-- ============================================================
-- Federal University Otuoke - Employee Leave Management System
-- Database Schema (MySQL 8+)
-- ============================================================

DROP DATABASE IF EXISTS leave_management_system;
CREATE DATABASE leave_management_system CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE leave_management_system;

-- ------------------------------------------------------------
-- 1. FACULTIES
-- ------------------------------------------------------------
CREATE TABLE faculties (
    faculty_id      INT AUTO_INCREMENT PRIMARY KEY,
    faculty_name    VARCHAR(120) NOT NULL UNIQUE,
    dean_id         INT NULL,          -- FK added after users table is created
    created_at      TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- ------------------------------------------------------------
-- 2. DEPARTMENTS
-- ------------------------------------------------------------
CREATE TABLE departments (
    department_id   INT AUTO_INCREMENT PRIMARY KEY,
    department_name VARCHAR(120) NOT NULL,
    faculty_id      INT NOT NULL,
    hod_id          INT NULL,          -- FK added after users table is created
    created_at      TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (faculty_id) REFERENCES faculties(faculty_id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ------------------------------------------------------------
-- 3. USERS  (Employee, Head of Department, Dean, HR Admin, System Admin)
-- ------------------------------------------------------------
CREATE TABLE users (
    user_id         INT AUTO_INCREMENT PRIMARY KEY,
    staff_id        VARCHAR(20) NOT NULL UNIQUE,
    full_name       VARCHAR(150) NOT NULL,
    email           VARCHAR(150) NOT NULL UNIQUE,
    password_hash   VARCHAR(255) NOT NULL,
    role            ENUM('employee','hod','dean','hr','admin') NOT NULL DEFAULT 'employee',
    department_id   INT NULL,
    faculty_id      INT NULL,
    date_employed   DATE NULL,
    phone           VARCHAR(30) NULL,
    is_active       TINYINT(1) NOT NULL DEFAULT 1,
    created_at      TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at      TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (department_id) REFERENCES departments(department_id) ON DELETE SET NULL,
    FOREIGN KEY (faculty_id) REFERENCES faculties(faculty_id) ON DELETE SET NULL
) ENGINE=InnoDB;

ALTER TABLE departments ADD CONSTRAINT fk_dept_hod FOREIGN KEY (hod_id) REFERENCES users(user_id) ON DELETE SET NULL;
ALTER TABLE faculties   ADD CONSTRAINT fk_faculty_dean FOREIGN KEY (dean_id) REFERENCES users(user_id) ON DELETE SET NULL;

-- ------------------------------------------------------------
-- 4. LEAVE TYPES  (Nigerian Labour Act / Federal Civil Service aligned)
-- ------------------------------------------------------------
CREATE TABLE leave_types (
    leave_type_id     INT AUTO_INCREMENT PRIMARY KEY,
    type_name         VARCHAR(80) NOT NULL UNIQUE,
    max_days_per_year INT NOT NULL,
    requires_dean     TINYINT(1) NOT NULL DEFAULT 1,   -- whether it must pass through the Dean stage
    is_paid           TINYINT(1) NOT NULL DEFAULT 1,
    requires_document  TINYINT(1) NOT NULL DEFAULT 0,   -- whether a supporting document must be attached
    document_label     VARCHAR(120) NULL,               -- what to call the required document in the UI
    description       VARCHAR(255) NULL
) ENGINE=InnoDB;

-- ------------------------------------------------------------
-- 5. LEAVE BALANCES (per staff, per leave type, per year)
-- ------------------------------------------------------------
CREATE TABLE leave_balances (
    balance_id      INT AUTO_INCREMENT PRIMARY KEY,
    user_id         INT NOT NULL,
    leave_type_id   INT NOT NULL,
    year            YEAR NOT NULL,
    days_entitled   INT NOT NULL,
    days_used       INT NOT NULL DEFAULT 0,
    UNIQUE KEY uniq_balance (user_id, leave_type_id, year),
    FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE,
    FOREIGN KEY (leave_type_id) REFERENCES leave_types(leave_type_id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ------------------------------------------------------------
-- 6. LEAVE REQUESTS
-- ------------------------------------------------------------
CREATE TABLE leave_requests (
    request_id      INT AUTO_INCREMENT PRIMARY KEY,
    user_id         INT NOT NULL,
    leave_type_id   INT NOT NULL,
    start_date      DATE NOT NULL,
    end_date        DATE NOT NULL,
    days_requested  INT NOT NULL,
    reason          TEXT NOT NULL,
    handover_notes  TEXT NULL,
    document_data       LONGBLOB NULL,          -- supporting document (doctor's report, admission letter, etc.)
    document_name       VARCHAR(255) NULL,
    document_mimetype   VARCHAR(100) NULL,
    document_size       INT NULL,
    status          ENUM('pending_hod','pending_dean','pending_hr','approved','rejected','cancelled')
                    NOT NULL DEFAULT 'pending_hod',
    current_stage   ENUM('hod','dean','hr','completed') NOT NULL DEFAULT 'hod',
    applied_at      TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at      TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE,
    FOREIGN KEY (leave_type_id) REFERENCES leave_types(leave_type_id)
) ENGINE=InnoDB;

-- ------------------------------------------------------------
-- 7. LEAVE APPROVALS (audit trail of every workflow action)
-- ------------------------------------------------------------
CREATE TABLE leave_approvals (
    approval_id     INT AUTO_INCREMENT PRIMARY KEY,
    request_id      INT NOT NULL,
    approver_id     INT NOT NULL,
    stage           ENUM('hod','dean','hr') NOT NULL,
    action          ENUM('approved','rejected') NOT NULL,
    comments        TEXT NULL,
    action_date     TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (request_id) REFERENCES leave_requests(request_id) ON DELETE CASCADE,
    FOREIGN KEY (approver_id) REFERENCES users(user_id)
) ENGINE=InnoDB;

-- ------------------------------------------------------------
-- 8. NOTIFICATIONS
-- ------------------------------------------------------------
CREATE TABLE notifications (
    notification_id INT AUTO_INCREMENT PRIMARY KEY,
    user_id         INT NOT NULL,
    request_id      INT NULL,
    message         VARCHAR(255) NOT NULL,
    is_read         TINYINT(1) NOT NULL DEFAULT 0,
    created_at      TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE,
    FOREIGN KEY (request_id) REFERENCES leave_requests(request_id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ------------------------------------------------------------
-- SEED DATA
-- ------------------------------------------------------------

INSERT INTO leave_types (type_name, max_days_per_year, requires_dean, is_paid, requires_document, document_label, description) VALUES
('Annual Leave', 30, 1, 1, 0, NULL, 'Yearly vacation leave for confirmed staff'),
('Sick Leave', 14, 0, 1, 1, "Doctor's Report", 'Medical leave supported by a doctor\'s report'),
('Maternity Leave', 84, 1, 1, 0, NULL, 'Leave granted to female staff before/after childbirth'),
('Paternity Leave', 10, 1, 1, 0, NULL, 'Leave granted to male staff following the birth of a child'),
('Casual Leave', 7, 0, 1, 0, NULL, 'Short leave for personal/urgent matters'),
('Study Leave', 180, 1, 0, 1, 'Admission Letter', 'Leave for approved academic/professional programmes'),
('Compassionate Leave', 5, 0, 1, 0, NULL, 'Bereavement or family emergency leave'),
('Leave of Absence (Without Pay)', 365, 1, 0, 0, NULL, 'Extended unpaid leave subject to Council approval');

-- Faculties
INSERT INTO faculties (faculty_name) VALUES
('Faculty of Science'),
('Faculty of Arts'),
('Faculty of Social Sciences');

-- Departments
INSERT INTO departments (department_name, faculty_id) VALUES
('Computer Science', 1),
('Mathematics', 1),
('English Studies', 2),
('Economics', 3);

-- Default System Administrator (password: Admin@123 -- CHANGE AFTER FIRST LOGIN)
-- Password hash generated with bcryptjs, 10 rounds
INSERT INTO users (staff_id, full_name, email, password_hash, role, department_id, faculty_id, date_employed)
VALUES ('FUO/ADM/001', 'System Administrator', 'admin@fuotuoke.edu.ng',
'$2a$10$DLRqleJEPALRmM97W2dqP.0/T/dXa1pOZ1KlGAX4ZhzW2iOTHYdYe', 'admin', NULL, NULL, CURDATE());

-- Note: Once logged in as System Administrator, use the "Manage Users" screen
-- (which calls POST /api/auth/register) to create real HOD, Dean, HR, and
-- Employee accounts with their own passwords.
