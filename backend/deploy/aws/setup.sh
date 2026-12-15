#!/usr/bin/env bash
# ---------------------------------------------------------------------------
# One-command Kinnred server setup for a fresh Ubuntu 24.04 machine
# (AWS Lightsail or EC2). Run as root:
#
#   curl -fsSL https://raw.githubusercontent.com/madtechsolutions2026/KINNRED-v1/main/backend/deploy/aws/setup.sh | sudo bash
#
# Optional settings, put before `bash`:
#   DOMAIN=kinnred.com      use api./storage./admin.kinnred.com
#                           (default: <server-ip>.sslip.io, works with no DNS)
#   TEST_PHONES=+91...,+91...  numbers allowed to log in during the beta
#   ACME_EMAIL=you@x.com    certificate expiry notices
#
# Safe to run again: it pulls the latest code and restarts, keeping .env.aws
# (all secrets) and every data volume.
# ---------------------------------------------------------------------------
set -euo pipefail
REPO=https://github.com/madtechsolutions2026/KINNRED-v1.git
DIR=/opt/kinnred
KIT=$DIR/backend/deploy/aws
ENVF=$KIT/.env.aws

say() { printf '\n\033[1;33m== %s\033[0m\n' "$*"; }

say "Swap (helps the build on small servers)"
if ! swapon --show | grep -q .; then
  fallocate -l 2G /swapfile && chmod 600 /swapfile && mkswap /swapfile >/dev/null && swapon /swapfile
  grep -q /swapfile /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi

say "Docker"
if ! command -v docker >/dev/null; then
  curl -fsSL https://get.docker.com | sh
fi
systemctl enable --now docker >/dev/null

say "Code"
if [ -d "$DIR/.git" ]; then
  git -C "$DIR" pull --ff-only
else
  apt-get update -qq && apt-get install -y -qq git >/dev/null
  git clone --depth 1 "$REPO" "$DIR"
fi

if [ ! -f "$ENVF" ]; then
  say "Writing $ENVF with fresh secrets"
  IP=$(curl -fs https://checkip.amazonaws.com || hostname -I | awk '{print $1}')
  BASE=${DOMAIN:-$(echo "$IP" | tr . -).sslip.io}
  rnd() { openssl rand -hex "${1:-32}"; }
  code() { while :; do c=$(shuf -i 100000-999999 -n1); case $c in 123456|654321) ;; *) echo "$c"; return;; esac; done; }
  PGPW=$(rnd 24)
  umask 077
  cat > "$ENVF" <<ENV
# Kinnred server settings. Secrets were generated on this server; keep this
# file private and backed up. Edit, then: docker compose --env-file .env.aws up -d
API_DOMAIN=api.$BASE
STORAGE_DOMAIN=storage.$BASE
ADMIN_DOMAIN=admin.$BASE
ACME_EMAIL=${ACME_EMAIL:-madtechsolutions.in@gmail.com}

# --- Beta mode (until real SMS is approved) -------------------------------
# Only TEST_PHONES can log in, all with the one code below. To go live:
# APP_STAGE=production, NODE_ENV=production, remove DEV_FIXED_OTP and
# STAGING_TEST_PHONES, set the SMS provider, KYC_PROVIDER=manual.
APP_STAGE=staging
NODE_ENV=development
DEV_FIXED_OTP=$(code)
STAGING_TEST_PHONES=${TEST_PHONES:-+919900001000}
KYC_PROVIDER=mock
PUSH_PROVIDER=log

PORT=3000
LOG_LEVEL=info
TRUST_PROXY=1
CORS_ORIGINS=https://admin.$BASE

POSTGRES_PASSWORD=$PGPW
DATABASE_URL=postgresql://kinnred:$PGPW@postgres:5432/kinnred
REDIS_HOST=redis
REDIS_PORT=6379
REDIS_PASSWORD=$(rnd 24)
QUEUE_PREFIX=kinnred

JWT_SECRET=$(rnd 48)
ADMIN_JWT_SECRET=$(rnd 48)
KYC_WEBHOOK_SECRET=$(rnd 48)
GRID_LOCATION_SALT=$(rnd 48)

MINIO_ROOT_USER=root-$(rnd 6)
MINIO_ROOT_PASSWORD=$(rnd 32)
STORAGE_ENDPOINT=https://storage.$BASE
STORAGE_REGION=us-east-1
STORAGE_MEDIA_BUCKET=kinnred-media
STORAGE_MEDIA_ACCESS_KEY_ID=media-$(rnd 8)
STORAGE_MEDIA_SECRET_ACCESS_KEY=$(rnd 32)
STORAGE_KYC_BUCKET=kinnred-kyc
STORAGE_KYC_ACCESS_KEY_ID=kyc-$(rnd 8)
STORAGE_KYC_SECRET_ACCESS_KEY=$(rnd 32)
ENV
fi

say "Firewall: only SSH, HTTP, HTTPS"
if command -v ufw >/dev/null; then
  ufw allow 22/tcp >/dev/null; ufw allow 80/tcp >/dev/null; ufw allow 443 >/dev/null
  ufw --force enable >/dev/null
fi

say "Building and starting (first build takes 5-10 minutes)"
cd "$KIT"
docker compose --env-file .env.aws up -d --build

say "Nightly database backup at 02:30"
install -m 755 "$KIT/backup.sh" /usr/local/bin/kinnred-backup
echo "30 2 * * * root /usr/local/bin/kinnred-backup >> /var/log/kinnred-backup.log 2>&1" > /etc/cron.d/kinnred-backup

. "$ENVF"
say "Waiting for the API"
for i in $(seq 1 60); do
  if curl -fs "https://$API_DOMAIN/health" >/dev/null 2>&1; then ok=1; break; fi
  sleep 5
done
echo
if [ "${ok:-}" = 1 ]; then echo "API is up:  https://$API_DOMAIN/health"; else echo "API not answering yet. Check: cd $KIT && docker compose logs api --tail 50"; fi
echo "Admin:      https://$ADMIN_DOMAIN"
echo "Storage:    https://$STORAGE_DOMAIN"
echo
echo "Next: create your admin login (see README.md in $KIT)."
