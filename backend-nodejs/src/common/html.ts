/**
 * OWASP A05-1/A05-2: escapes a value inserted into HTML text or a quoted attribute (single or double quotes).
 * Use it for every user-controlled value concatenated into an HTML page or e-mail.
 */
const HTML_ESCAPES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

export function escapeHtml(value: unknown): string {
  if (value == null) return '';
  return String(value).replace(/[&<>"']/g, (c) => HTML_ESCAPES[c]);
}
