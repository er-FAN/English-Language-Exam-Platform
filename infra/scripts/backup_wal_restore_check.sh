#!/usr/bin/env bash
set -euo pipefail

# Lexicon Assess — Automated PostgreSQL Backup & Restore Verification Drill
# Requires PGHOST, PGPORT, PGUSER, PGDATABASE, and BACKUP_DIR environment variables.

BACKUP_DIR="${BACKUP_DIR:-/var/backups/lexicon-postgres}"
TIMESTAMP="$(date -u +%Y%m%dT%H%M%SZ)"
ARCHIVE_PATH="${BACKUP_DIR}/lexicon_${TIMESTAMP}.dump"

mkdir -p "${BACKUP_DIR}"
echo "[backup] Creating custom-format dump: ${ARCHIVE_PATH}"
pg_dump --format=custom --no-owner --no-acl --file="${ARCHIVE_PATH}" "${PGDATABASE}"

echo "[backup] Computing SHA-256 integrity digest"
sha256sum "${ARCHIVE_PATH}" > "${ARCHIVE_PATH}.sha256"

echo "[backup] Listing archive table of contents (verify readable)"
pg_restore --list "${ARCHIVE_PATH}" | head -n 20

echo "[backup] Done. Schedule weekly restore drills into an isolated scratch DB and record RTO/RPO."
