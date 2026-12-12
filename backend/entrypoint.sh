#!/bin/sh
set -e

echo "Running database migrations..."
alembic upgrade head

echo "Starting InvoiceFlow API..."
# Behind a reverse proxy (Traefik), trust its X-Forwarded-For so rate limits see the
# real client IP. Default trusts only localhost; production compose sets it.
exec uvicorn app.main:app --host 0.0.0.0 --port 8000 \
  --proxy-headers --forwarded-allow-ips "${FORWARDED_ALLOW_IPS:-127.0.0.1}"
