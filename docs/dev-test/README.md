# Dev test — OWASP Top 10 (2025)

Mỗi tệp nói về một mục, gồm 4 phần: **Là gì** · **Đã làm** · **Chưa làm** · **Cách kiểm tra**.
Phạm vi: `backend-nodejs` (NestJS) và `frontend-reactjs`. Không xét `backend-spring-boot`.

| Mục | Tên | Code | Còn việc khi triển khai |
|---|---|---|---|
| [A01](A01-broken-access-control.md) | Kiểm soát truy cập | ✅ | smoke test trên môi trường thật |
| [A02](A02-security-misconfiguration.md) | Cấu hình sai | ✅ | TLS, nginx, role DB |
| [A03](A03-software-supply-chain.md) | Chuỗi cung ứng phần mềm | ✅ | bật Actions, Dependabot, secret scanning |
| [A04](A04-cryptographic-failures.md) | Mật mã | ✅ | secret manager, chứng chỉ TLS |
| [A05](A05-injection.md) | Injection | ✅ | (tùy chọn) WAF |
| [A06](A06-insecure-design.md) | Thiết kế không an toàn | ✅ | chạy migration 001, hoàn tiền VNPay |
| [A07](A07-authentication-failures.md) | Xác thực | ✅ | Redis cho rate limit, SMTP, bật MFA bắt buộc |
| [A08](A08-integrity-failures.md) | Toàn vẹn dữ liệu và phần mềm | ✅ | đăng ký IPN, lọc IP VNPay |
| [A09](A09-logging-alerting.md) | Ghi log và cảnh báo | ✅ | log shipper, kênh cảnh báo |
| [A10](A10-exceptional-conditions.md) | Xử lý tình huống bất thường | ✅ | timeout ở proxy |

✅ = phần code đã xong. Cột cuối là phần cần hạ tầng hoặc thao tác ngoài code, chi tiết ở [docs/owasp/con-lai-trien-khai.md](../owasp/con-lai-trien-khai.md).

## Chuẩn bị chung

```bash
# Test tự động
cd backend-nodejs   && npm run typecheck && npm test     # jest
cd frontend-reactjs && pnpm test                         # node --test

# App phải đang chạy cho các lệnh curl
API=http://localhost:8082

# Lấy access token (dùng lại ở mọi tệp)
USER_TOKEN=$(curl -s -X POST $API/api/auth/login -H 'Content-Type: application/json' \
  -d '{"username":"user01","password":"<mk>"}' | jq -r .accessToken)
ADMIN_TOKEN=$(curl -s -X POST $API/api/auth/login -H 'Content-Type: application/json' \
  -d '{"username":"admin01","password":"<mk>","otp":"<mã 6 số nếu bật MFA>"}' | jq -r .accessToken)

# Kiểm tra nhanh 9 nhóm kiểm soát (in PASS/FAIL/SKIP, thoát 1 nếu có FAIL)
BASE_URL=$API USER_TOKEN=$USER_TOKEN ADMIN_TOKEN=$ADMIN_TOKEN bash scripts/owasp-smoke.sh
```

> Đổi `user01`, `admin01` thành tài khoản có trong DB của bạn. Login sai quá 10 lần/phút sẽ bị 429, chờ 1 phút rồi thử lại.

Tài liệu gốc (phân tích chi tiết từng lỗ hổng): [docs/owasp/](../owasp/).
