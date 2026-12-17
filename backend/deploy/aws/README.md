# Kinnred on AWS: one server

Everything (API, worker, Postgres+PostGIS, Redis, photo storage, admin
dashboard, HTTPS) runs on one Ubuntu server with Docker. About $12/month
on a Lightsail 2 GB server, $24 on 4 GB.

## 1. Create the server (Lightsail)

1. AWS Console → **Lightsail** → **Create instance**.
2. Region: **Mumbai (ap-south-1)**.
3. Platform **Linux/Unix**, blueprint **OS Only → Ubuntu 24.04 LTS**.
4. Plan: **2 GB RAM** for the beta (4 GB when real users arrive).
5. Name: `kinnred-1`. Create.
6. Instance → **Networking**:
   - **Attach a static IP** (free while attached), so the address never changes.
   - IPv4 firewall: add **HTTPS (443)**. SSH (22) and HTTP (80) are there already.

## 2. Install Kinnred

Instance → **Connect using SSH** (opens a terminal in the browser). Paste:

```bash
curl -fsSL https://raw.githubusercontent.com/madtechsolutions2026/KINNRED-v1/main/backend/deploy/aws/setup.sh \
  | sudo TEST_PHONES=+919900001000 bash
```

`TEST_PHONES` = comma-separated numbers allowed to log in during the beta.
With no domain set, the server uses `api.<ip>.sslip.io` etc., so HTTPS works
before DNS is ready. With DNS (A records for `api`, `storage`, `admin` →
static IP) add `DOMAIN=kinnred.com` after `sudo`.

The first build takes 5–10 minutes. It prints the three URLs at the end.

## 3. Create your admin login

```bash
cd /opt/kinnred/backend/deploy/aws
sudo docker compose --env-file .env.aws exec api node scripts/create-admin.js --email you@example.com --name "Your Name"
```

It prints a one-time password. Sign in at the admin URL and change it.

## 4. Point the app at the server

Set `PRODUCTION_API_URL` in `mobile/src/lib/api.js` to the API URL from step 2,
then build the app as in `mobile/ANDROID_STUDIO.md`. Push needs `PUSH_PROVIDER=fcm`
and `FCM_SERVICE_ACCOUNT_JSON` in `.env.aws` (type the key into the server; never
paste it into chat or Git).

## Everyday commands (in /opt/kinnred/backend/deploy/aws, with sudo)

| What | Command |
| --- | --- |
| Update to the latest code | `sudo bash setup.sh` (or run the curl line again) |
| Status | `docker compose --env-file .env.aws ps` |
| API logs | `docker compose --env-file .env.aws logs api --tail 100 -f` |
| Restart after editing .env.aws | `docker compose --env-file .env.aws up -d` |
| Backup now | `sudo kinnred-backup` (nightly at 02:30, kept 14 days in /var/backups/kinnred) |
| Beta login code | `grep DEV_FIXED_OTP .env.aws` |
| Disk space | `df -h /` and `docker system df` |

## Restore a backup

```bash
gunzip -c /var/backups/kinnred/kinnred-YYYY-MM-DD.sql.gz | \
  docker compose --env-file .env.aws exec -T postgres psql -U kinnred -d kinnred
```

## Going live (after SMS/DLT is approved)

Edit `.env.aws`: `APP_STAGE=production`, `NODE_ENV=production`, delete
`DEV_FIXED_OTP` and `STAGING_TEST_PHONES`, `KYC_PROVIDER=manual`, add the SMS
provider settings and `REVIEW_LOGIN_PHONE/CODE`. Then
`docker compose --env-file .env.aws up -d`. The server refuses to start if
anything required for production is missing, and says which setting.

## Good to know

- `.env.aws` holds every secret, generated on the server. Never commit it;
  keep a copy somewhere safe (a password manager).
- Only ports 22, 80, 443 are open. Database, Redis and storage are internal.
- Backups live on the same disk. Download one now and then
  (`scp`, or Lightsail snapshots: Instance → Snapshots, about $1/month).
- Ubuntu installs security updates automatically; reboot monthly from the
  Lightsail page. Containers come back by themselves.
