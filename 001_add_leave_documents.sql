-- ============================================================
-- Migration 001: Supporting documents for leave applications
-- (e.g. doctor's report for Sick Leave, admission letter for Study Leave)
--
-- Run this against your EXISTING database (does not drop any data):
--   mysql -h <host> -u <user> -p <database> < database/migrations/001_add_leave_documents.sql
-- ============================================================

USE leave_management_system;

-- 1. Mark which leave types require a supporting document, and what to call it
ALTER TABLE leave_types
    ADD COLUMN requires_document TINYINT(1) NOT NULL DEFAULT 0 AFTER is_paid,
    ADD COLUMN document_label    VARCHAR(120) NULL AFTER requires_document;

UPDATE leave_types SET requires_document = 1, document_label = "Doctor's Report"   WHERE type_name = 'Sick Leave';
UPDATE leave_types SET requires_document = 1, document_label = 'Admission Letter'  WHERE type_name = 'Study Leave';

-- 2. Storage for the uploaded document itself, attached to the leave request
ALTER TABLE leave_requests
    ADD COLUMN document_data     LONGBLOB NULL AFTER handover_notes,
    ADD COLUMN document_name     VARCHAR(255) NULL AFTER document_data,
    ADD COLUMN document_mimetype VARCHAR(100) NULL AFTER document_name,
    ADD COLUMN document_size     INT NULL AFTER document_mimetype;
