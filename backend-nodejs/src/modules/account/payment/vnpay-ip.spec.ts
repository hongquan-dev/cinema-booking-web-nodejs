import type { Request } from 'express';
import { VNPAYConfig } from './vnpay.config';

type IpReq = Pick<Request, 'ip' | 'socket'> & { headers?: Record<string, string>; rawHeaders?: string[] };

const req = (ip: string | undefined, remoteAddress?: string, extra: Partial<IpReq> = {}) =>
  ({ ip, socket: { remoteAddress }, ...extra }) as unknown as Request;

describe('VNPAYConfig.getIpAddress: vnp_IpAddr from req.ip (OWASP A05-6)', () => {
  it('uses req.ip (already resolved through TRUST_PROXY)', () => {
    expect(VNPAYConfig.getIpAddress(req('203.0.113.7', '10.0.0.1'))).toBe('203.0.113.7');
  });

  it('ignores a client-supplied X-Forwarded-For header', () => {
    const r = req('198.51.100.2', '198.51.100.2', {
      headers: { 'x-forwarded-for': '1.2.3.4, 5.6.7.8' },
      rawHeaders: ['X-Forwarded-For', '1.2.3.4, 5.6.7.8'],
    });
    expect(VNPAYConfig.getIpAddress(r)).toBe('198.51.100.2');
  });

  it('strips the IPv4-mapped ::ffff: prefix', () => {
    expect(VNPAYConfig.getIpAddress(req('::ffff:192.168.1.20'))).toBe('192.168.1.20');
    expect(VNPAYConfig.getIpAddress(req('::FFFF:10.1.2.3'))).toBe('10.1.2.3');
  });

  it('falls back to the socket address, then 127.0.0.1', () => {
    expect(VNPAYConfig.getIpAddress(req(undefined, '::ffff:172.16.0.5'))).toBe('172.16.0.5');
    expect(VNPAYConfig.getIpAddress(req(undefined, undefined))).toBe('127.0.0.1');
    expect(VNPAYConfig.getIpAddress({ ip: '' } as unknown as Request)).toBe('127.0.0.1');
  });
});
