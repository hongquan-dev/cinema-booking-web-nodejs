# A03:2025 — Software Supply Chain Failures

> [← Tổng quan](00-tong-quan.md) · Mức rủi ro chung của hệ thống ở hạng mục này: **TRUNG BÌNH**

## 1. Tóm tắt hạng mục

Ứng dụng hiện đại chủ yếu được ghép từ mã của người khác. `backend-nodejs` khai báo khoảng 15 gói trực
tiếp, nhưng `node_modules` chứa hàng trăm gói phụ thuộc bắc cầu. Mỗi gói, cùng với công cụ build, CI/CD,
registry npm và máy của lập trình viên, đều là một mắt xích có thể bị tấn công.

Hạng mục mới này mở rộng từ *A06:2021 Vulnerable and Outdated Components*. Nó không chỉ nói về "dùng
thư viện có CVE" mà còn về **toàn bộ quy trình** đưa mã vào sản phẩm. Ít CWE (6), nhưng có điểm khai thác
và tác động trung bình **cao nhất** trong Top 10.

## 2. Phương pháp tấn công áp dụng vào hệ thống

### 2.1. Khai thác thư viện có lỗ hổng đã biết

Kẻ tấn công đọc `package.json`/lockfile (repo công khai trên GitHub) hoặc nhận diện thư viện qua bundle JS,
rồi tra CVE tương ứng. Ví dụ: `xlsx@0.18.5` (SheetJS) có:
- **CVE-2023-30533**: prototype pollution khi **đọc** file Excel độc hại.
- **CVE-2024-22363**: ReDoS (biểu thức chính quy gây treo CPU).

Ứng dụng hiện chỉ dùng `xlsx` để **xuất** báo cáo doanh thu, nên đường khai thác chưa mở. Chỉ cần một tính
năng "nhập phim từ Excel" trong tương lai là lỗ hổng trở thành thật.

### 2.2. Gói bị chiếm quyền / sâu npm (ví dụ Shai-Hulud, 2025)

1. Kẻ tấn công lấy được token npm của người duy trì một gói phổ biến.
2. Phát hành bản vá `x.y.z+1` chứa script `postinstall` độc hại.
3. Dự án dùng khoảng phiên bản `^x.y.z` chạy `npm install` thì tự động kéo bản độc hại về. Script chạy với
   quyền của lập trình viên: đọc `.env` (chứa `JWT_SECRET`, `DB_PASSWORD`, `VNPAY_HASH_SECRET`, khóa
   Cloudinary), đánh cắp token GitHub/npm và tự lây sang các gói khác.

`backend-nodejs/package.json` dùng `^` cho mọi phụ thuộc, nên `npm install` (khác với `npm ci`) có thể
nâng phiên bản ngoài ý muốn.

### 2.3. Typosquatting / dependency confusion

Lập trình viên gõ nhầm `npm i jsonwebtokens` hoặc `axois`. Các tên này có thể đã bị đăng ký sẵn để chứa mã
độc.

### 2.4. Tài nguyên từ CDN bên thứ ba

Frontend nạp font từ Google Fonts và ảnh nền từ `transparenttextures.com`. Nếu nạp **script** từ CDN mà
không có Subresource Integrity (SRI), CDN bị chiếm đồng nghĩa với việc toàn bộ người dùng bị chèn mã (kiểu
Magecart, đánh cắp dữ liệu thanh toán).

## 3. Hệ thống đã có gì

| # | Biện pháp | Vị trí |
|---|---|---|
| 1 | Lockfile được commit cho cả hai dự án → cài đặt tái lập được (nếu dùng `npm ci` / `pnpm install --frozen-lockfile`) | `backend-nodejs/package-lock.json`, `frontend-reactjs/pnpm-lock.yaml` |
| 2 | pnpm chỉ cho phép script build của `esbuild` (chặn `postinstall` của các gói khác) | `frontend-reactjs/pnpm-workspace.yaml` (`allowBuilds`) |
| 3 | Dùng các phiên bản chính hiện hành: NestJS 11, Express 5, multer 2, jsonwebtoken 9, React 19, Vite 7, axios 1.x | `backend-nodejs/package.json`, `frontend-reactjs/package.json` |
| 4 | Ràng buộc phiên bản Node `>=22` | `backend-nodejs/package.json:6-7` |
| 5 | Không có thẻ `<script>` từ CDN trong `index.html`; toàn bộ JS được đóng gói qua Vite | [index.html](../../frontend-reactjs/index.html) |

## 4. Hệ thống chưa có gì

Kết quả `npm audit --omit=dev` cho `backend-nodejs` (chạy ngày 21/11/2026):

```
glob  9.0.0 - 14.0.1      moderate  GHSA-3g3m-2fjr-6pw4  (qua typeorm 0.3.31)
minimatch 7.0.0 - 11.0.0  moderate  GHSA-g3hv-75wg-m249  (qua typeorm 0.3.31)
typeorm 0.3.18 - 0.3.31   moderate  (phụ thuộc glob)
3 moderate severity vulnerabilities — fix: typeorm@1.x (breaking change)
```

| ID | Thiếu sót | Vị trí | Mức độ |
|---|---|---|---|
| A03-1 | `xlsx@0.18.5`: bản cuối trên npm, **không còn được cập nhật trên npm** (SheetJS chuyển sang CDN riêng); có CVE-2023-30533, CVE-2024-22363 | `frontend-reactjs/package.json:31` | Trung bình |
| A03-2 | 3 lỗ hổng mức moderate qua `typeorm` → `glob`/`minimatch` | `backend-nodejs/package-lock.json` | Thấp (chỉ chạm tới khi typeorm quét file migration/entity) |
| A03-3 | `@studio-freight/lenis` là tên gói cũ đã bị đổi (nay là `lenis`), không còn nhận cập nhật | `frontend-reactjs/package.json` | Thấp |
| A03-4 | Không có quy trình quét phụ thuộc tự động: không CI, không Dependabot/Renovate, không SBOM | thư mục `.github/` không tồn tại | Trung bình |
| A03-5 | Mọi phụ thuộc dùng khoảng `^`. Không có tài liệu yêu cầu dùng `npm ci` | `backend-nodejs/package.json`, `frontend-reactjs/package.json` | Thấp |
| A03-6 | Backend chưa chặn script cài đặt (`ignore-scripts`) | thiếu `backend-nodejs/.npmrc` | Thấp |
| A03-7 | Tài nguyên ngoài không có SRI / không tự host | [index.css:3](../../frontend-reactjs/src/index.css#L3); [ChatBot.jsx:212](../../frontend-reactjs/src/components/user/common/ChatBot.jsx#L212) | Thấp |

## 5. Các bước khắc phục

### B1. Thay `xlsx` (sửa A03-1)

Hai lựa chọn:

```bash
# Cách 1: dùng bản SheetJS mới từ CDN chính thức (đã vá cả hai CVE)
pnpm remove xlsx && pnpm add https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz

# Cách 2: chuyển sang thư viện còn được duy trì trên npm
pnpm remove xlsx && pnpm add exceljs
```

```js
// MovieRevenueDetails.jsx — ví dụ với exceljs
import ExcelJS from 'exceljs';
import { saveAs } from 'file-saver';

async function exportRevenue(rows) {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Doanh thu');
  ws.columns = [{ header: 'Phim', key: 'movie' }, { header: 'Doanh thu', key: 'revenue' }];
  ws.addRows(rows);
  saveAs(new Blob([await wb.xlsx.writeBuffer()]), 'doanh-thu.xlsx');
}
```

Tương tự, đổi `@studio-freight/lenis` sang `lenis` (A03-3).

Đã triển khai (frontend-reactjs): bỏ `xlsx`; nút "Xuất báo cáo" ở `MovieRevenueDetails.jsx`/`CinemaRevenueDetails.jsx`
xuất **CSV UTF-8 có BOM** (mở được bằng Excel) qua `src/utils/exportCsv.js` (không thêm phụ thuộc, dùng `file-saver` sẵn có;
chặn CSV/formula injection bằng tiền tố `'` cho ô bắt đầu bằng `= + - @`). Tệp tải về đổi đuôi `.xlsx` → `.csv`.
`@studio-freight/lenis` không được dùng ở đâu nên đã gỡ hẳn (A03-3). Nâng trong khoảng tương thích `axios` 1.22,
`react-router-dom` 7.18.7, `docx` 9.16.2 và các devDependency (vite 7.3.8, postcss 8.5.34…): `pnpm audit` → 0 lỗ hổng.

### B2. Nâng `typeorm` (sửa A03-2)

`typeorm@1.x` có thay đổi phá vỡ tương thích. Cần nâng trên một nhánh riêng và chạy lại toàn bộ test. Trong
lúc chờ, có thể ép phiên bản `glob`/`minimatch` đã vá bằng `overrides` nếu typeorm 0.3 vẫn tương thích:

```json
// backend-nodejs/package.json
"overrides": {
  "glob": "^11.1.0",
  "minimatch": "^10.0.3"
}
```

Sau đó chạy `npm install && npm audit --omit=dev && npm test` để xác nhận.

Đã triển khai (backend-nodejs): giữ `typeorm@0.3`, thêm `"overrides": { "typeorm": { "glob": "^14.0.8" } }` (glob 14.0.8
kéo minimatch 11.0.10, đã vá; chỉ áp cho typeorm để không ảnh hưởng jest), cùng `npm audit fix` (cross-spawn):
`npm audit --omit=dev` → 0 lỗ hổng. Còn 19 lỗ hổng moderate trong devDependency (jest/@nestjs/cli → glob/minimatch cũ),
chỉ sửa được bằng `--force` (đổi major) nên để Dependabot xử lý.

### B3. Quét tự động trong CI + Dependabot (sửa A03-4)

```yaml
# .github/workflows/security.yml
name: security
on: [push, pull_request]
jobs:
  audit:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: 22 }
      - run: npm ci --ignore-scripts
        working-directory: backend-nodejs
      - run: npm audit --omit=dev --audit-level=high
        working-directory: backend-nodejs
      - run: corepack enable && pnpm install --frozen-lockfile && pnpm audit --prod --audit-level high
        working-directory: frontend-reactjs
```

```yaml
# .github/dependabot.yml
version: 2
updates:
  - { package-ecosystem: npm, directory: /backend-nodejs,  schedule: { interval: weekly } }
  - { package-ecosystem: npm, directory: /frontend-reactjs, schedule: { interval: weekly } }
  - { package-ecosystem: github-actions, directory: /, schedule: { interval: weekly } }
```

Ngoài ra nên bật **GitHub secret scanning** và **push protection** cho repo.

Đã triển khai: `.github/workflows/security.yml` (push/PR/hằng tuần; `permissions: contents: read`; action ghim theo
commit SHA) chạy cho backend `npm ci --ignore-scripts` → `npm audit --audit-level=high` → typecheck → test → build, cho frontend
`pnpm install --frozen-lockfile` → `pnpm audit --audit-level high` → build. `.github/dependabot.yml` cho npm
(`/backend-nodejs`, `/frontend-reactjs`) và `github-actions`. Secret scanning/push protection phải bật trong cài đặt repo.

### B4. Cài đặt tái lập, không chạy script lạ (sửa A03-5, A03-6)

```ini
# backend-nodejs/.npmrc
ignore-scripts=true
save-exact=true
audit-level=high
```

Quy ước trong README: luôn dùng `npm ci` (backend) và `pnpm install --frozen-lockfile` (frontend). Chỉ dùng
`npm install <gói>` khi **chủ động** thêm gói, và kiểm tra gói trước khi thêm (số lượt tải, người duy trì,
ngày phát hành gần nhất, có script `postinstall` không) bằng `npm view <gói>` hoặc <https://socket.dev>.

Đã triển khai: `backend-nodejs/.npmrc` (`ignore-scripts`, `save-exact`, `audit-level=high`, `engine-strict`);
README hướng dẫn `npm ci` / `pnpm install --frozen-lockfile`; lockfile được commit. Frontend: pnpm chỉ chạy build script của gói
trong `allowBuilds` (`pnpm-workspace.yaml`), `package.json` có `packageManager: pnpm@12.21.0` và `engines.node >=22`.
A03-5 (đã sửa): mọi `dependencies`/`devDependencies` của cả hai `package.json` được ghim exact đúng phiên bản đang có
trong lockfile (`package-lock.json` `packages[""]` và `pnpm-lock.yaml` `importers['.'].specifiers` cập nhật theo); cây
phụ thuộc không đổi. Riêng `overrides.typeorm.glob` của backend vẫn là khoảng `^14.0.8` (override, không phải phụ thuộc trực tiếp).

### B5. Sinh SBOM (một phần của A03-4)

```bash
cd backend-nodejs && npx @cyclonedx/cyclonedx-npm --omit dev --output-file sbom.cdx.json
```

Nộp SBOM kèm mỗi bản phát hành. Có thể dùng `osv-scanner --sbom sbom.cdx.json` để quét lại định kỳ.

Đã triển khai: CI sinh SBOM CycloneDX (`@cyclonedx/cyclonedx-npm@7.0.1` cho backend, `pnpm sbom` cho frontend)
và lưu thành artifact của workflow.

### B6. Tự host tài nguyên tĩnh (sửa A03-7)

Tải font về `frontend-reactjs/public/fonts/` và khai báo `@font-face` cục bộ, hoặc dùng gói
`@fontsource/<tên-font>`. Nếu buộc phải nạp **script** từ CDN thì phải có SRI:

```html
<script src="https://cdn.example/lib.min.js"
        integrity="sha384-<hash>" crossorigin="anonymous"></script>
```

Đã triển khai (frontend-reactjs): font Montserrat lấy từ gói `@fontsource/montserrat` (import trong `index.css`),
ảnh nền chatbot chuyển về `public/patterns/carbon-fibre.png`; CSP trong `vite.config.js` bỏ `fonts.googleapis.com`,
`fonts.gstatic.com`, `www.transparenttextures.com`. Không còn script nạp từ CDN nên không cần SRI.

## 6. Cách kiểm chứng sau khi sửa

```bash
cd backend-nodejs && npm audit --omit=dev            # Kỳ vọng: found 0 vulnerabilities
cd frontend-reactjs && pnpm why xlsx                  # Kỳ vọng: không còn, hoặc là 0.20.x
grep -rn "fonts.googleapis\|transparenttextures" frontend-reactjs/src   # Kỳ vọng: không còn
```

## Tham khảo

- OWASP A03:2025 — <https://top10.owasp.org/2025/A03_2025-Software_Supply_Chain_Failures/>
- OWASP Software Component Verification Standard (SCVS); CycloneDX
- npm docs — `npm ci`, `npm audit`, `overrides`
