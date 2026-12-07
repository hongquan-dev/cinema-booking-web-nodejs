# A09 — Logging and Alerting Failures (Ghi log và cảnh báo)

## 1. Là gì?
Bị tấn công mà **không ai biết**: không ghi lại login sai hay truy cập trái phép, log mất khi restart, log chứa mật khẩu hoặc token, có log nhưng không ai nhận cảnh báo.

## 2. Đã triển khai ✅

| Kiểm soát | Ở đâu |
|---|---|
| Log bảo mật dạng JSON, mỗi dòng một event (`AUTH_LOGIN_FAILED`, `ACCESS_DENIED`, `RATE_LIMITED`, `PAYMENT_SIGNATURE_INVALID`...) | `src/common/security-log.ts` |
| Tự che dữ liệu nhạy cảm (`password`, `token`, `secret`, `signature`...) thành `[REDACTED]` | `security-log.ts` |
| Thao tác admin ghi vào bảng `audit_logs` (chỉ thêm, không sửa, không xóa) | `audit-log.service.ts`, migration 002 |
| Luật cảnh báo theo ngưỡng, gửi qua webhook (Slack) | `security-alerts.ts`, `alert-webhook.ts` |
| FE gửi lỗi JS về `/api/client-errors` (chỉ nhận từ origin trong `CORS_ORIGINS`) | module `client-errors`, FE `clientErrorReport.js` |
| FE build production bỏ `console.log/debug/info` | `vite.config.js` |
| Quy trình phản ứng sự cố | `docs/owasp/phan-ung-su-co.md` |

**Các luật cảnh báo chính**

| Luật | Kích hoạt khi |
|---|---|
| `LOGIN_BRUTE_FORCE_USER` | ≥ 10 lần login sai cho 1 username trong 5′ |
| `LOGIN_STUFFING_IP` | ≥ 50 lần login sai từ 1 IP trong 5′ |
| `ACCESS_DENIED_PROBE` | ≥ 5 lần bị 403 trong 1′ |
| `PAYMENT_TAMPERING` | 1 lần sai chữ ký, sai số tiền hoặc sai merchant |
| `ROLE_GRANTED_ADMIN` | có user được nâng lên admin |
| `ADMIN_MASS_DELETE` | admin xóa ≥ 20 bản ghi trong 5′ |
| `SERVER_ERROR_SPIKE` | ≥ 20 lỗi 5xx trong 5′ |

## 3. Chưa đáp ứng ⚠️

| Việc | Lý do | Ai làm |
|---|---|---|
| Chạy migration 002 (`audit_logs`) | Chưa có bảng thì audit chỉ ra stdout | DevOps/DBA |
| Log shipper (Vector, Fluent Bit, Promtail) → Loki/ELK, lưu ≥ 90 ngày | Log chỉ ra stdout, mất khi xóa container | DevOps |
| Tạo Slack webhook thật, đặt `ALERT_WEBHOOK_URL` (https) | Không có kênh nhận thì cảnh báo chỉ là một dòng log | DevOps |
| Đối soát định kỳ vé BOOKED với báo cáo giao dịch VNPay | Phát hiện lệch tiền; cần quyền API `querydr` hoặc làm thủ công | Kế toán + Dev |
| Bộ đếm cảnh báo lưu trong RAM | Cùng hạn chế như rate limit (xem A07) | Dev + DevOps |

## 4. Cách kiểm tra

**Test tự động**
```bash
cd backend-nodejs && npx jest security-log security-alerts alert-webhook audit client-errors
cd frontend-reactjs && node --test src/utils/clientErrorReport.test.js
```

**Thử tay** (chạy BE với `LOG_FORMAT=json`, xem stdout)

| Thao tác | Kết quả đúng trong log |
|---|---|
| Login sai mật khẩu | dòng `"event":"AUTH_LOGIN_FAILED"`, **không** có mật khẩu |
| User thường gọi `/api/admin/users` | `"event":"ACCESS_DENIED"` |
| Login sai 11 lần trong 5′ | `"event":"SECURITY_ALERT"`, `LOGIN_BRUTE_FORCE_USER`; Slack nhận tin (nếu đã đặt webhook) |
| Admin sửa hoặc xóa một phim | `"event":"ADMIN_ACTION"` + 1 dòng mới trong `audit_logs` |
| `UPDATE audit_logs SET action='x'` bằng role `cinema_app` | `permission denied` |
| FE: ném lỗi thử trong một component | `"event":"CLIENT_ERROR"` |
| `grep -rn "console.log" frontend-reactjs/dist/assets/*.js` sau khi build | không có kết quả |

```bash
# Lọc nhanh event bảo mật
npm run start 2>&1 | grep -E '"event":"(AUTH_|ACCESS_DENIED|SECURITY_ALERT|PAYMENT_)'
```

**Không được có trong log:** `AUDIT_LOG_WRITE_FAILED`, `PAYMENT_LEDGER_UNAVAILABLE` (nghĩa là thiếu bảng, cần chạy migration).
