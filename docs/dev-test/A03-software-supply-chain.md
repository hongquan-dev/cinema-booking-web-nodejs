# A03 — Software Supply Chain Failures (Chuỗi cung ứng phần mềm)

## 1. Là gì?
Lỗ hổng đến từ **thứ mình không tự viết**: thư viện npm có CVE, gói bị chiếm quyền chạy script độc khi cài, script tải từ CDN bị thay, CI bị chỉnh sửa.
Chỉ một gói bị nhiễm là cả app bị ảnh hưởng.

## 2. Đã triển khai ✅

| Kiểm soát | Ở đâu |
|---|---|
| Bỏ `xlsx` (có CVE, không được vá), xuất CSV thay thế | FE |
| Gỡ `@studio-freight/lenis` (gói bỏ rơi) | FE |
| Vá phụ thuộc gián tiếp bằng `overrides`; `npm audit --omit=dev` = 0 lỗi | `backend-nodejs/package.json` |
| Ghim phiên bản chính xác theo lockfile (không dùng `^`) | `package.json` BE và FE |
| Không chạy script cài đặt của gói, tự ghi phiên bản chính xác | `backend-nodejs/.npmrc` (`ignore-scripts`, `save-exact`) |
| Không tải JS/CSS từ CDN | FE |
| CI: audit, typecheck, test, build, sinh SBOM (CycloneDX) cho BE và FE | `.github/workflows/security.yml` |
| CI: job `provenance` ký chứng thực nguồn gốc bản build | `security.yml` |
| Action trong CI ghim theo commit SHA; Dependabot cập nhật định kỳ | `.github/dependabot.yml` |

## 3. Chưa đáp ứng ⚠️

Phần này đều nằm trong **cài đặt repo GitHub**, không sửa bằng code được.

| Việc | Lý do | Ai làm |
|---|---|---|
| Bật Actions và Dependabot alerts/security updates | Tệp workflow chưa có tác dụng nếu chưa bật | Chủ repo |
| Bật Secret scanning và Push protection | Chặn việc commit nhầm khóa VNPay, JWT, SMTP | Chủ repo |
| Branch protection cho `main`: bắt buộc PR và check `security` xanh | Tránh merge khi audit báo lỗi | Chủ repo |
| Đính kèm SBOM vào mỗi bản phát hành | SBOM đang chỉ là artifact của CI | Người release |

## 4. Cách kiểm tra

**Ở local**
```bash
cd backend-nodejs  && npm ci --ignore-scripts && npm audit --omit=dev --audit-level=high   # 0 lỗi
cd frontend-reactjs && pnpm install --frozen-lockfile && pnpm audit --audit-level high     # 0 lỗi

grep -c '"\^' frontend-reactjs/package.json                       # 0
grep -n '"\^' backend-nodejs/package.json                         # chỉ còn trong cấu hình jest/overrides, không phải dependency
grep -rn "cdn\.\|unpkg\|jsdelivr" frontend-reactjs/index.html     # không có kết quả
```

**Khi thêm thư viện mới (checklist)**
- [ ] Gói còn được bảo trì, có nhiều lượt tải, không trùng tên gần giống gói nổi tiếng (typosquatting)
- [ ] Cài bằng `npm install <gói>` hoặc `pnpm add <gói>`: phiên bản phải được ghi chính xác
- [ ] Commit cả lockfile
- [ ] `npm audit` hoặc `pnpm audit` vẫn sạch

**Trên GitHub (sau khi bật)**

| Thao tác | Kết quả đúng |
|---|---|
| Tab Actions | workflow `security` xanh trên `main` |
| Tab Security → Dependabot | có hoạt động |
| Push một chuỗi giống khóa API lên nhánh thử | bị chặn |
| Mở PR có check đỏ | nút Merge bị khóa |
| `gh attestation verify backend-dist.tgz --repo <owner>/<repo>` | thành công |
