#!/bin/sh
# Daily database backup. Add to the VPS crontab:
#   0 3 * * * cd /opt/wishmd && sh deploy/backup.sh >> /var/log/wishmd-backup.log 2>&1
# Keeps 14 days locally. Copy the backups folder off the server too (e.g. rclone to Google Drive / S3).
set -e
mkdir -p backups
STAMP=$(date +%Y-%m-%d_%H%M)
docker compose exec -T postgres pg_dump -U wishmd -d wishmd -Fc > "backups/wishmd_$STAMP.dump"
find backups -name 'wishmd_*.dump' -mtime +14 -delete
echo "Backup done: backups/wishmd_$STAMP.dump"
