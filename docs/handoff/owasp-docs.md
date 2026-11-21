# Handoff: tài liệu OWASP Top 10 cho dự án (backend-nodejs + frontend)

**Ngày:** 2026-11-21 · **Trạng thái:** ĐÃ VIẾT XONG bản đầu, chưa commit

## Đã làm
- Xác minh danh sách OWASP Top 10:**2025** tại top10.owasp.org (A01…A10 khớp danh sách trong bàn giao cũ).
- Khảo sát code bằng 2 subagent, tự kiểm tra lại các dẫn chứng chính (file:dòng tại commit `93fd0f3`).
- Viết `docs/owasp/`:
  - `00-tong-quan.md`: lý thuyết Top 10 2025, thay đổi so với 2021, kiến trúc + ranh giới tin cậy,
    bảng tổng hợp hiện trạng, lộ trình khắc phục 11 bước.
  - `A01-…md` … `A10-…md`: mỗi file gồm tấn công (curl mẫu) → đã có → chưa có (bảng ID A0x-n, mức độ)
    → các bước khắc phục (code NestJS/React) → cách kiểm chứng. Tổng 97 phát hiện.
- Đã kiểm tra bằng script: mọi link `../../…#Lx-Ly` đều trỏ tới file tồn tại, số dòng hợp lệ.

## Phát hiện nổi bật (đã xác minh)
- Callback VNPay không kiểm tra chữ ký/số tiền/trạng thái (payment.service.ts:167-169), frontend chỉ gửi 2 tham số.
- Không phân quyền admin (security.middleware.ts:78); đăng ký nhận role/id → chiếm tài khoản (auth.service.ts:39-62).
- Giá vé do client gửi (payment.service.ts:51-57; booking.service.ts:211-225); `/bookings/book` công khai.
- Mọi lỗi → 401 (errors.ts:82), frontend refresh rồi gửi lại request (axiosClient.js:40-57).
- Báo cáo agent sai 2 điểm, đã sửa: frontend có 24 route admin (không phải 27); logout ở server
  xóa refresh token theo principal (frontend không cần gửi refresh token).

## Đang chờ
- Người dùng đọc và duyệt tài liệu; có thể yêu cầu sửa văn phong / thêm ảnh chụp minh họa.
- Chưa commit: người dùng tự chạy `git add docs/owasp && git commit` (hoặc nhờ Claude commit).
- KHÔNG sửa code trừ khi người dùng yêu cầu (các đoạn code trong tài liệu chỉ là mẫu).
- `pnpm audit` cho frontend chưa chạy được (pnpm-workspace.yaml thiếu `packages`); dùng CVE đã biết của xlsx.
