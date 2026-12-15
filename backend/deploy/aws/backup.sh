#!/usr/bin/env bash
# Nightly Postgres dump, kept 14 days, in /var/backups/kinnred.
# Copy these off the server now and then (or to S3 later) - a backup on the
# same disk does not survive losing the server.
set -euo pipefail
KIT=/opt/kinnred/backend/deploy/aws
OUT=/var/backups/kinnred
mkdir -p "$OUT"; chmod 700 "$OUT"
f="$OUT/kinnred-$(date +%F).sql.gz"
docker compose -f "$KIT/docker-compose.yml" --env-file "$KIT/.env.aws" exec -T postgres \
  pg_dump -U kinnred -d kinnred --no-owner | gzip > "$f"
find "$OUT" -name 'kinnred-*.sql.gz' -mtime +14 -delete
echo "$(date -Is) backup ok: $f ($(du -h "$f" | cut -f1))"
