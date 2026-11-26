#!/usr/bin/env bash
set -euo pipefail

# 每日备份 SQLite，保留 14 天。
# 用法：DB_PATH=prisma/dev.db BACKUP_DIR=backups ./scripts/backup.sh

DB_PATH="${DB_PATH:-prisma/dev.db}"
BACKUP_DIR="${BACKUP_DIR:-backups}"

mkdir -p "$BACKUP_DIR"
STAMP="$(date +%Y%m%d-%H%M%S)"
TARGET="$BACKUP_DIR/app-$STAMP.db"

sqlite3 "$DB_PATH" ".backup '$TARGET'"
find "$BACKUP_DIR" -name 'app-*.db' -mtime +14 -delete

echo "backup ok: $TARGET"
