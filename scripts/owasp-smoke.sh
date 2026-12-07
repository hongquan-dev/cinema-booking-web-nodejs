#!/usr/bin/env bash
# scripts/owasp-smoke.sh — kiểm tra nhanh các kiểm soát OWASP trên một instance ĐANG CHẠY (OWASP A01-B7).
#
#   BASE_URL=https://cinema.example [USER_TOKEN=<access token ROLE_USER>] [ADMIN_TOKEN=<access token ROLE_ADMIN>] \
#     scripts/owasp-smoke.sh
#
# BASE_URL: gốc của API (backend trực tiếp, ví dụ http://localhost:8082, hoặc nginx). Mặc định http://localhost:8082.
# USER_TOKEN / ADMIN_TOKEN: tùy chọn; thiếu thì các kiểm tra cần chúng được SKIP.
# CURL_EXTRA: tham số curl thêm (ví dụ "-k" cho chứng chỉ tự ký ở staging).
# Script gửi 2 request login sai và 1 báo lỗi client (nằm trong rate limit 10/phút). Không ghi gì vào CSDL.
# In PASS/FAIL/SKIP từng mục; exit 1 nếu có ít nhất một FAIL.

set -euo pipefail

BASE_URL="${BASE_URL:-http://localhost:8082}"
BASE_URL="${BASE_URL%/}"
USER_TOKEN="${USER_TOKEN:-}"
ADMIN_TOKEN="${ADMIN_TOKEN:-}"
CURL_EXTRA_ARR=()
read -r -a CURL_EXTRA_ARR <<< "${CURL_EXTRA:-}" || true

WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT

PASS=0
FAIL=0
SKIP=0
pass() { PASS=$((PASS + 1)); printf 'PASS  %s\n' "$1"; }
fail() { FAIL=$((FAIL + 1)); printf 'FAIL  %s\n' "$1"; }
skip() { SKIP=$((SKIP + 1)); printf 'SKIP  %s\n' "$1"; }

# req METHOD PATH [curl args...] -> prints the status code; headers in $WORK/h, body in $WORK/b
req() {
  local method="$1" path="$2"
  shift 2
  : > "$WORK/h"
  : > "$WORK/b"
  # on a connection error curl still prints 000 through -w
  curl -sS --max-time 15 ${CURL_EXTRA_ARR[@]+"${CURL_EXTRA_ARR[@]}"} -X "$method" -o "$WORK/b" -D "$WORK/h" \
    -w '%{http_code}' "$@" "$BASE_URL$path" 2>/dev/null || true
}
header() { grep -i "^$1:" "$WORK/h" | head -1 | cut -d: -f2- | tr -d '\r' | sed 's/^ *//' || true; }
expect_status() { # name expected actual
  if [[ "$3" == "$2" ]]; then pass "$1 ($3)"; else fail "$1 (mong đợi $2, nhận $3)"; fi
}

echo "OWASP smoke test -> $BASE_URL"

# 1. Header bảo mật (helmet, src/common/http-security.ts) trên một route public
code="$(req GET /api/movies/coming-soon)"
if [[ "$code" == "000" ]]; then
  fail "kết nối tới $BASE_URL"
  echo "Tổng: PASS=$PASS FAIL=$FAIL SKIP=$SKIP"
  exit 1
fi
[[ "$(header X-Content-Type-Options)" == "nosniff" ]] && pass "header X-Content-Type-Options: nosniff" || fail "thiếu X-Content-Type-Options: nosniff"
[[ -n "$(header X-Frame-Options)" ]] && pass "header X-Frame-Options" || fail "thiếu X-Frame-Options"
[[ "$(header Content-Security-Policy)" == *"default-src"* ]] && pass "header Content-Security-Policy" || fail "thiếu Content-Security-Policy"
[[ -n "$(header Strict-Transport-Security)" ]] && pass "header Strict-Transport-Security" || fail "thiếu Strict-Transport-Security"
[[ -n "$(header Referrer-Policy)" ]] && pass "header Referrer-Policy" || fail "thiếu Referrer-Policy"
[[ -z "$(header X-Powered-By)" ]] && pass "không lộ X-Powered-By" || fail "lộ X-Powered-By: $(header X-Powered-By)"

# 2. Route cần đăng nhập, không token -> 401
expect_status "GET /api/users/me không token -> 401" 401 "$(req GET /api/users/me)"

# 3. User thường gọi /api/admin -> 403; admin -> không bị 401/403
if [[ -n "$USER_TOKEN" ]]; then
  expect_status "GET /api/admin/users bằng token user -> 403" 403 "$(req GET /api/admin/users -H "Authorization: Bearer $USER_TOKEN")"
else
  skip "403 cho user trên /api/admin (thiếu USER_TOKEN)"
fi
if [[ -n "$ADMIN_TOKEN" ]]; then
  code="$(req GET /api/admin/users -H "Authorization: Bearer $ADMIN_TOKEN")"
  if [[ "$code" == "200" ]]; then
    pass "GET /api/admin/users bằng token admin -> 200"
  elif [[ "$code" == "403" ]] && grep -q MFA_SETUP_REQUIRED "$WORK/b"; then
    pass "GET /api/admin/users bằng token admin -> 403 MFA_SETUP_REQUIRED (ADMIN_MFA_REQUIRED=true, admin chưa bật MFA)"
  else
    fail "GET /api/admin/users bằng token admin (mong đợi 200, nhận $code)"
  fi
else
  skip "truy cập admin hợp lệ (thiếu ADMIN_TOKEN)"
fi

# 4. CORS: origin lạ không được phản hồi Access-Control-Allow-Origin
req OPTIONS /api/auth/login -H "Origin: https://evil.example" -H "Access-Control-Request-Method: POST" \
  -H "Access-Control-Request-Headers: content-type" > /dev/null
acao="$(header Access-Control-Allow-Origin)"
if [[ "$acao" == "https://evil.example" || "$acao" == "*" ]]; then
  fail "CORS chấp nhận origin lạ (Access-Control-Allow-Origin: $acao)"
else
  pass "CORS từ chối origin lạ"
fi

# 5. Body JSON > BODY_LIMIT (100kb) -> 413
{
  printf '{"username":"'
  head -c 150000 /dev/zero | tr '\0' 'a'
  printf '","password":"x"}'
} > "$WORK/big.json"
expect_status "POST /api/auth/login body 150kB -> 413" 413 \
  "$(req POST /api/auth/login -H 'Content-Type: application/json' --data-binary "@$WORK/big.json")"

# 6. Login sai -> 401 với thông điệp chung (không phân biệt user không tồn tại / sai mật khẩu)
code="$(req POST /api/auth/login -H 'Content-Type: application/json' \
  --data "{\"username\":\"smoke_no_such_user_$RANDOM$RANDOM\",\"password\":\"Wrong-Passw0rd!\"}")"
if [[ "$code" == "401" ]] && grep -q 'Invalid username or password' "$WORK/b"; then
  pass "login sai -> 401 + thông điệp chung"
elif [[ "$code" == "429" ]]; then
  skip "login sai: đang bị rate limit (429), chạy lại sau 1 phút"
else
  fail "login sai (mong đợi 401 'Invalid username or password', nhận $code: $(head -c 200 "$WORK/b"))"
fi

# 7. Chỉ GET ticket-prices/calculate là public; POST không token -> 401/403
code="$(req POST /api/admin/ticket-prices/calculate -H 'Content-Type: application/json' --data '{}')"
if [[ "$code" == "401" || "$code" == "403" ]]; then
  pass "POST /api/admin/ticket-prices/calculate không token -> $code"
else
  fail "POST /api/admin/ticket-prices/calculate không token (mong đợi 401/403, nhận $code)"
fi

# 8. Báo lỗi client luôn 204
code="$(req POST /api/client-errors -H 'Content-Type: application/json' --data '{"message":"owasp-smoke"}')"
if [[ "$code" == "429" ]]; then
  skip "/api/client-errors: đang bị rate limit (429)"
else
  expect_status "POST /api/client-errors -> 204" 204 "$code"
fi

# 9. VNPay return thiếu chữ ký -> 400 (route cần đăng nhập)
if [[ -n "$USER_TOKEN" ]]; then
  expect_status "GET /api/payment/vnpay-callback thiếu vnp_SecureHash -> 400" 400 \
    "$(req GET '/api/payment/vnpay-callback?vnp_TxnRef=smoke&vnp_Amount=1000' -H "Authorization: Bearer $USER_TOKEN")"
else
  skip "vnpay-callback thiếu chữ ký -> 400 (thiếu USER_TOKEN; không token thì là 401)"
fi

echo "Tổng: PASS=$PASS FAIL=$FAIL SKIP=$SKIP"
[[ "$FAIL" -eq 0 ]]
