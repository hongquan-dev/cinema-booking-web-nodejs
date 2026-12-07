import { createHmac } from 'crypto';
import type { Request } from 'express';

/**
 * java.net.URLEncoder.encode(s, charset): [a-zA-Z0-9.-*_] kept, ' ' -> '+', everything else
 * percent-encoded (upper-case hex) from the charset bytes. Unmappable chars (non-ASCII with US-ASCII,
 * lone surrogates) become '?' -> "%3F".
 */
export function javaUrlEncode(s: string, charset: 'US-ASCII' | 'UTF-8'): string {
  let out = '';
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    const ch = s[i];
    if (/[a-zA-Z0-9.\-*_]/.test(ch)) {
      out += ch;
      continue;
    }
    if (ch === ' ') {
      out += '+';
      continue;
    }
    let bytes: number[];
    const isHigh = c >= 0xd800 && c <= 0xdbff;
    const nextLow = i + 1 < s.length && s.charCodeAt(i + 1) >= 0xdc00 && s.charCodeAt(i + 1) <= 0xdfff;
    if (isHigh && nextLow) {
      bytes = charset === 'UTF-8' ? [...Buffer.from(s.substring(i, i + 2), 'utf8')] : [0x3f];
      i++;
    } else if (c >= 0xd800 && c <= 0xdfff) {
      bytes = [0x3f]; // malformed surrogate -> replacement '?'
    } else if (charset === 'US-ASCII') {
      bytes = c < 0x80 ? [c] : [0x3f];
    } else {
      bytes = [...Buffer.from(ch, 'utf8')];
    }
    for (const b of bytes) out += '%' + b.toString(16).toUpperCase().padStart(2, '0');
  }
  return out;
}

/** Port of configs/VNPAYConfig.java */
export class VNPAYConfig {
  /** hashAllFields: UTF-8 URL encoding with '+' turned into %20, then HMAC-SHA512. (Unused by the Java app.) */
  static hashAllFields(fields: Map<string, string | null>, secretKey: string | null): string {
    const fieldNames = [...fields.keys()].sort();
    let sb = '';
    for (let i = 0; i < fieldNames.length; i++) {
      const fieldName = fieldNames[i];
      const fieldValue = fields.get(fieldName);
      if (fieldValue != null && fieldValue.length > 0) {
        sb += fieldName + '=';
        sb += javaUrlEncode(fieldValue, 'UTF-8').replace(/\+/g, '%20');
        if (i + 1 < fieldNames.length) sb += '&';
      }
    }
    return VNPAYConfig.hmacSHA512(secretKey, sb);
  }

  /**
   * HMAC-SHA512 (the Java code implements RFC 2104 by hand with a 128-byte block; identical to the standard),
   * lower-case hex. OWASP A10-9 (deviates from Java, which returned ""): a missing key/data is a configuration
   * error and throws, so no signature is ever computed or compared with an empty value.
   */
  static hmacSHA512(key: string | null, data: string | null): string {
    if (!key || data == null) throw new Error('VNPay HMAC: secret key or data is missing');
    return createHmac('sha512', Buffer.from(key, 'utf8')).update(Buffer.from(data, 'utf8')).digest('hex');
  }

  /**
   * Client IP for vnp_IpAddr, formatted like Tomcat's getRemoteAddr() (IPv4-mapped "::ffff:" prefix removed).
   * OWASP A05-6 (deviates from Java, which copied the raw X-Forwarded-For header, client-controlled and possibly a
   * comma list): req.ip, which only honours X-Forwarded-For through the TRUST_PROXY setting (main.ts).
   * Falls back to the socket address, then 127.0.0.1.
   */
  static getIpAddress(req: Pick<Request, 'ip' | 'socket'>): string {
    const addr = req.ip || req.socket?.remoteAddress;
    return addr ? javaRemoteAddr(addr) : '127.0.0.1';
  }
}

/** Node socket address -> Java InetAddress.getHostAddress() text. */
function javaRemoteAddr(addr: string): string {
  const v4mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(addr);
  if (v4mapped) return v4mapped[1];
  if (!addr.includes(':')) return addr;
  // full, uncompressed IPv6 without leading zeros (Inet6Address.getHostAddress)
  let [base, scope] = addr.split('%');
  let tail: string[] = [];
  const v4 = /(\d+\.\d+\.\d+\.\d+)$/.exec(base);
  if (v4) {
    const p = v4[1].split('.').map(Number);
    tail = [((p[0] << 8) | p[1]).toString(16), ((p[2] << 8) | p[3]).toString(16)];
    base = base.slice(0, -v4[1].length).replace(/:$/, '') || ':';
    if (base.endsWith(':') && !base.endsWith('::')) base = base.slice(0, -1);
  }
  const [head, rest] = base.includes('::') ? base.split('::') : [base, null];
  const h = head ? head.split(':').filter((x) => x !== '') : [];
  const r = rest ? rest.split(':').filter((x) => x !== '') : [];
  const missing = 8 - tail.length - h.length - r.length;
  const groups = [...h, ...(rest !== null ? Array(Math.max(missing, 0)).fill('0') : []), ...r, ...tail];
  const text = groups.map((g) => parseInt(g, 16).toString(16)).join(':');
  return scope ? `${text}%${scope}` : text;
}
