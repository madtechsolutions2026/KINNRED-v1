#!/bin/sh
# Creates the two private buckets and two app users, each allowed only its own
# bucket (CLAUDE.md: KYC images never share credentials with ordinary media).
# Safe to run again: every step is idempotent.
set -eu
mc alias set local http://minio:9000 "$MINIO_ROOT_USER" "$MINIO_ROOT_PASSWORD" >/dev/null

for b in "$STORAGE_MEDIA_BUCKET" "$STORAGE_KYC_BUCKET"; do
  mc mb --ignore-existing "local/$b"
  mc anonymous set none "local/$b" >/dev/null
done

policy() { # name bucket
  cat > "/tmp/$1.json" <<JSON
{"Version":"2012-10-17","Statement":[
 {"Effect":"Allow","Action":["s3:ListBucket","s3:GetBucketLocation"],"Resource":["arn:aws:s3:::$2"]},
 {"Effect":"Allow","Action":["s3:GetObject","s3:PutObject","s3:DeleteObject"],"Resource":["arn:aws:s3:::$2/*"]}]}
JSON
  mc admin policy create local "$1" "/tmp/$1.json" >/dev/null 2>&1 || true
}
policy kinnred-media "$STORAGE_MEDIA_BUCKET"
policy kinnred-kyc "$STORAGE_KYC_BUCKET"

mc admin user add local "$STORAGE_MEDIA_ACCESS_KEY_ID" "$STORAGE_MEDIA_SECRET_ACCESS_KEY" >/dev/null
mc admin user add local "$STORAGE_KYC_ACCESS_KEY_ID" "$STORAGE_KYC_SECRET_ACCESS_KEY" >/dev/null
mc admin policy attach local kinnred-media --user "$STORAGE_MEDIA_ACCESS_KEY_ID" >/dev/null 2>&1 || true
mc admin policy attach local kinnred-kyc --user "$STORAGE_KYC_ACCESS_KEY_ID" >/dev/null 2>&1 || true
echo "storage ready: $STORAGE_MEDIA_BUCKET, $STORAGE_KYC_BUCKET"
