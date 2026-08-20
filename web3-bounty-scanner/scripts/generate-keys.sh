#!/usr/bin/env bash
# Generates POSTGRES_PASSWORD, JWT_SECRET, ANON_KEY, SERVICE_ROLE_KEY and
# PG_META_CRYPTO_KEY and writes them into .env (creating it from .env.example
# if it doesn't exist yet). Self-contained equivalent of upstream supabase's
# utils/generate-keys.sh, using only openssl + python3.
#
# Usage: sh scripts/generate-keys.sh

set -euo pipefail
cd "$(dirname "$0")/.."

if [ ! -f .env ]; then
  cp .env.example .env
  echo "Created .env from .env.example"
fi

if ! command -v python3 >/dev/null 2>&1; then
  echo "python3 is required to sign the JWT keys." >&2
  exit 1
fi

POSTGRES_PASSWORD="$(openssl rand -base64 30 | tr -d '\n=+/')"
JWT_SECRET="$(openssl rand -base64 48 | tr -d '\n=+/')"
PG_META_CRYPTO_KEY="$(openssl rand -base64 24 | tr -d '\n=+/')"
DASHBOARD_DB_PASSWORD="$(openssl rand -base64 30 | tr -d '\n=+/')"

read -r ANON_KEY SERVICE_ROLE_KEY <<EOF
$(JWT_SECRET="$JWT_SECRET" python3 - <<'PYEOF'
import base64
import hashlib
import hmac
import json
import os
import time

secret = os.environ["JWT_SECRET"].encode()
now = int(time.time())
exp = now + 10 * 365 * 24 * 3600  # ~10 years, self-hosted/internal use only


def b64url(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode()


def make_jwt(role: str) -> str:
    header = {"alg": "HS256", "typ": "JWT"}
    payload = {"role": role, "iss": "supabase", "iat": now, "exp": exp}
    signing_input = (
        b64url(json.dumps(header, separators=(",", ":")).encode())
        + "."
        + b64url(json.dumps(payload, separators=(",", ":")).encode())
    )
    signature = hmac.new(secret, signing_input.encode(), hashlib.sha256).digest()
    return signing_input + "." + b64url(signature)


print(make_jwt("anon"), make_jwt("service_role"))
PYEOF
)
EOF

update_env() {
  local key="$1" value="$2"
  if grep -q "^${key}=" .env; then
    sed -i.bak "s|^${key}=.*|${key}=${value}|" .env && rm -f .env.bak
  else
    echo "${key}=${value}" >> .env
  fi
}

update_env POSTGRES_PASSWORD "$POSTGRES_PASSWORD"
update_env JWT_SECRET "$JWT_SECRET"
update_env ANON_KEY "$ANON_KEY"
update_env SERVICE_ROLE_KEY "$SERVICE_ROLE_KEY"
update_env PG_META_CRYPTO_KEY "$PG_META_CRYPTO_KEY"
update_env DASHBOARD_DB_PASSWORD "$DASHBOARD_DB_PASSWORD"

echo "Generated and wrote to .env: POSTGRES_PASSWORD, JWT_SECRET, ANON_KEY, SERVICE_ROLE_KEY, PG_META_CRYPTO_KEY, DASHBOARD_DB_PASSWORD"
echo "Keep .env out of version control."
