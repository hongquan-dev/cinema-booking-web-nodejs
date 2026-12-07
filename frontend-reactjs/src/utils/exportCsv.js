import { saveAs } from 'file-saver';

// Thay cho thư viện `xlsx` (SheetJS bản npm có CVE, không còn cập nhật) — xem docs/owasp A03-1.
// Xuất CSV UTF-8 có BOM để Excel đọc đúng tiếng Việt.

// Chặn CSV/formula injection: ô chuỗi bắt đầu bằng = + - @ tab CR bị Excel hiểu là công thức.
const FORMULA_PREFIX = /^[=+\-@\t\r]/;

const escapeCell = (value) => {
    if (value === null || value === undefined) return '';
    if (typeof value === 'number' || typeof value === 'boolean') return String(value);
    let text = String(value);
    if (FORMULA_PREFIX.test(text)) text = `'${text}`;
    return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

/**
 * Xuất mảng object thành tệp CSV; tiêu đề cột lấy từ khóa của phần tử đầu tiên.
 * @param {Array<Object>} rows
 * @param {string} fileName tên tệp, nên kết thúc bằng .csv
 */
export const exportToCsv = (rows, fileName) => {
    const headers = rows.length > 0 ? Object.keys(rows[0]) : [];
    const lines = [
        headers.map(escapeCell).join(','),
        ...rows.map(row => headers.map(h => escapeCell(row[h])).join(',')),
    ];
    const blob = new Blob(['﻿' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
    saveAs(blob, fileName);
};
