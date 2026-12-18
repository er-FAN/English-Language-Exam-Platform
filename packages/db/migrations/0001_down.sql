-- Reversible rollback for 0001_phase1_identity_students_classes.sql
DROP TRIGGER IF EXISTS trg_audit_logs_immutable ON audit_logs;
DROP FUNCTION IF EXISTS forbid_audit_mutation();
DROP TABLE IF EXISTS audit_logs;
DROP TABLE IF EXISTS class_join_requests;
DROP TABLE IF EXISTS class_memberships;
DROP TABLE IF EXISTS classes;
DROP TABLE IF EXISTS user_roles;
DROP TABLE IF EXISTS users;
DROP TABLE IF EXISTS roles;
