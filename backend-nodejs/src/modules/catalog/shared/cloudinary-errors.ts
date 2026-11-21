import { promises as dns } from 'dns';
import { CheckedException, messageOf } from '../../../common/errors';

/**
 * Java's Cloudinary SDK (cloudinary-http44) talks to api.cloudinary.com through Apache HttpClient.
 * When the API is unreachable it throws an IOException (checked) such as
 *   "Connect to api.cloudinary.com:443 [api.cloudinary.com/1.2.3.4, ...] failed: Connection timed out"
 * which the services catch with `catch (IOException e)`. The Node SDK reports the same situation as
 * "Request Timeout" (upload) or a plain object (destroy -> "[object Object]" through CloudinaryService).
 * This maps Node failures to the Java exception type + message.
 */
export class JavaIOException extends CheckedException {}

const HOST = 'api.cloudinary.com';

async function connectFailure(reason: string): Promise<string> {
  let addrs: string[] = [];
  try {
    // resolver order (round-robin DNS: the order varies between calls on both backends)
    addrs = (await dns.lookup(HOST, { all: true, family: 4 })).map((a) => `${HOST}/${a.address}`);
  } catch {
    return `${HOST}: Name or service not known`;
  }
  return `Connect to ${HOST}:443 [${addrs.join(', ')}] failed: ${reason}`;
}

export async function toJavaCloudinaryError(e: unknown): Promise<Error> {
  const msg = messageOf(e) ?? '';
  if (/ENOTFOUND|EAI_AGAIN/.test(msg)) return new JavaIOException(`${HOST}: Name or service not known`);
  if (/ECONNREFUSED/.test(msg)) return new JavaIOException(await connectFailure('Connection refused'));
  if (msg === 'Request Timeout' || msg === '[object Object]' || /ETIMEDOUT|ECONNRESET|socket hang up/.test(msg)) {
    return new JavaIOException(await connectFailure('Connection timed out'));
  }
  return e instanceof Error ? e : new Error(msg);
}

/** Runs a Cloudinary call, rethrowing failures as the Java exception would look. */
export async function cloudinaryCall<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (e) {
    throw await toJavaCloudinaryError(e);
  }
}
