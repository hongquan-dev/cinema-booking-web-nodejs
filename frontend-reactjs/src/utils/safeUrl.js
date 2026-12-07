/**
 * OWASP A05-7: URL filter for links rendered from chatbot (LLM) markdown. Only absolute http:/https: links are kept;
 * javascript:, data:, vbscript:, file:, relative and protocol-relative paths, and URLs with credentials are dropped.
 * An optional host whitelist (VITE_CHAT_LINK_HOSTS, comma-separated) restricts links to those hosts and their
 * subdomains; an empty whitelist allows any host.
 */
const ALLOWED_PROTOCOLS = new Set(["http:", "https:"]);

// "example.com, .Docs.example.org ," -> ["example.com", "docs.example.org"]
export function parseAllowedHosts(value) {
  if (typeof value !== "string") return [];
  return value
    .split(",")
    .map((host) => host.trim().toLowerCase().replace(/^\.+/, "").replace(/\.+$/, ""))
    .filter(Boolean);
}

const hostAllowed = (hostname, allowedHosts) =>
  allowedHosts.length === 0 || allowedHosts.some((host) => hostname === host || hostname.endsWith(`.${host}`));

/**
 * @param {string} value raw URL from markdown
 * @param {string[]} allowedHosts result of parseAllowedHosts (empty = any host)
 * @returns {string|null} normalized URL, or null when the link must not be rendered
 */
export function sanitizeLinkUrl(value, allowedHosts = []) {
  if (typeof value !== "string") return null;
  const raw = value.trim();
  // absolute URL only: a scheme is required (no relative, protocol-relative or bare paths)
  if (!raw || raw.length > 2048 || !/^[a-z][a-z0-9+.-]*:/i.test(raw)) return null;
  let url;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  if (!ALLOWED_PROTOCOLS.has(url.protocol)) return null;
  if (url.username || url.password || !url.hostname) return null;
  if (!hostAllowed(url.hostname.toLowerCase(), allowedHosts)) return null;
  return url.href;
}

/**
 * react-markdown `urlTransform(url, key, node)`: links (href) are filtered, every other URL attribute (img src...)
 * is removed.
 */
export function createChatUrlTransform(allowedHosts = []) {
  return (url, key) => (key === "href" ? sanitizeLinkUrl(url, allowedHosts) : null);
}
