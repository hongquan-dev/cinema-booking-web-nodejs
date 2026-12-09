#!/bin/sh
# Generates JWT_SECRET / MFA_ENCRYPTION_KEY on first start when they are not provided, and keeps them in the
# "backend-secrets" volume (/secrets) so tokens and MFA secrets survive container restarts.
set -eu

secret() { # $1 = variable name, $2 = random bytes
  file="/secrets/$1"
  if [ ! -s "$file" ]; then
    node -e "process.stdout.write(require('crypto').randomBytes($2).toString('base64'))" > "$file"
    chmod 600 "$file"
    # stderr: this function's stdout is captured as the secret value
    echo "[backend] generated $1 (stored in the backend-secrets volume)" >&2
  fi
  cat "$file"
}

if [ -z "${JWT_SECRET:-}" ]; then JWT_SECRET="$(secret JWT_SECRET 48)"; export JWT_SECRET; fi
if [ -z "${MFA_ENCRYPTION_KEY:-}" ]; then MFA_ENCRYPTION_KEY="$(secret MFA_ENCRYPTION_KEY 32)"; export MFA_ENCRYPTION_KEY; fi

exec "$@"
