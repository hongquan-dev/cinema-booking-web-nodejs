import { readFileSync } from 'fs';
import { parseEnv } from 'util';
import { StorageException, StorageService } from './storage.service';

const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(16)]);
const KEY = 'moviePosters/00000000-0000-4000-8000-000000000001.png';

const ENV = {
  MINIO_ENDPOINT: 'http://minio.test:9010',
  MINIO_ACCESS_KEY: 'test-access',
  MINIO_SECRET_KEY: 'test-secret-key',
  MINIO_BUCKET: 'cinema-images',
  MINIO_PRIVATE_BUCKET: 'cinema-private',
  MINIO_PUBLIC_URL: 'https://cinema.example/media/',
};

describe('StorageService (unit)', () => {
  const saved = { ...process.env };
  let fetchMock: jest.Mock;

  beforeEach(() => {
    Object.assign(process.env, ENV);
    fetchMock = jest.fn(async () => new Response(null, { status: 200 }));
    global.fetch = fetchMock as unknown as typeof fetch;
  });
  afterEach(() => {
    process.env = { ...saved };
  });

  it('keyFromUrl only accepts URLs this service produced, for the given folder', () => {
    const s = new StorageService();
    expect(s.keyFromUrl('https://cinema.example/media/' + KEY, 'moviePosters')).toBe(KEY);
    expect(s.keyFromUrl('https://cinema.example/media/' + KEY, 'postThumbnails')).toBeNull();
    expect(s.keyFromUrl('https://res.cloudinary.com/demo/image/upload/v1/moviePosters/abc.png', 'moviePosters')).toBeNull();
    expect(s.keyFromUrl('https://cinema.example/media/moviePosters/../userAvatars/x.png', 'moviePosters')).toBeNull();
    expect(s.keyFromUrl(null, 'moviePosters')).toBeNull();
  });

  it('upload stores <folder>/<uuid>.<ext> with the detected content type and returns the public URL', async () => {
    const res = await new StorageService().upload(PNG, 'moviePosters');
    expect(res.key).toMatch(/^moviePosters\/[0-9a-f-]{36}\.png$/);
    expect(res.url).toBe('https://cinema.example/media/' + res.key);

    const put = fetchMock.mock.calls.find(([url, init]) => init.method === 'PUT' && url.pathname.endsWith(res.key));
    expect(String(put[0])).toBe(`http://minio.test:9010/cinema-images/${res.key}`);
    expect(put[1].headers['content-type']).toBe('image/png');
    expect(put[1].headers.authorization).toMatch(
      /^AWS4-HMAC-SHA256 Credential=test-access\/\d{8}\/us-east-1\/s3\/aws4_request, SignedHeaders=cache-control;content-type;host;x-amz-content-sha256;x-amz-date, Signature=[0-9a-f]{64}$/,
    );
  });

  it('creates the bucket with a public read-only policy when it is missing (once)', async () => {
    fetchMock.mockImplementation(async (url: URL, init: RequestInit) =>
      new Response(null, { status: init.method === 'HEAD' && url.pathname === '/cinema-images' ? 404 : 200 }),
    );
    const s = new StorageService();
    await s.upload(PNG, 'moviePosters');
    await s.upload(PNG, 'moviePosters');
    const calls = fetchMock.mock.calls.map(([url, init]) => `${init.method} ${url.pathname}${url.search}`);
    expect(calls.filter((c) => c.startsWith('HEAD'))).toHaveLength(1);
    expect(calls).toContain('PUT /cinema-images');
    expect(calls).toContain('PUT /cinema-images?policy=');
    const policyCall = fetchMock.mock.calls.find(([url]) => url.search === '?policy=');
    expect(JSON.parse(policyCall[1].body.toString()).Statement[0]).toMatchObject({ Action: ['s3:GetObject'], Resource: ['arn:aws:s3:::cinema-images/*'] });
  });

  it('private images go to a bucket without any policy and are read back with a signed request', async () => {
    fetchMock.mockImplementation(async (url: URL, init: RequestInit) => {
      if (init.method === 'HEAD') return new Response(null, { status: 404 });
      return new Response(init.method === 'GET' ? PNG : null, { status: 200 });
    });
    const s = new StorageService();
    const key = await s.uploadPrivate(PNG, 'supportImages');
    expect(key).toMatch(/^supportImages\/[0-9a-f-]{36}\.png$/);
    expect(await s.readPrivate(key)).toEqual({ bytes: PNG, contentType: 'image/png' });
    const calls = fetchMock.mock.calls.map(([url, init]) => `${init.method} ${url.pathname}${url.search}`);
    expect(calls).toEqual([
      'HEAD /cinema-private',
      'PUT /cinema-private',
      'DELETE /cinema-private?policy=',
      `PUT /cinema-private/${key}`,
      `GET /cinema-private/${key}`,
    ]);
    expect(fetchMock.mock.calls.at(-1)[1].headers.authorization).toContain('AWS4-HMAC-SHA256');

    fetchMock.mockImplementation(async () => new Response(null, { status: 404 }));
    expect(await s.readPrivate(key)).toBeNull();
    await expect(s.readPrivate('../cinema-images/x.png')).rejects.toThrow('Invalid storage key');
  });

  it('refuses to use the public bucket for private images', async () => {
    process.env.MINIO_PRIVATE_BUCKET = 'cinema-images';
    await expect(new StorageService().uploadPrivate(PNG, 'supportImages')).rejects.toThrow('MINIO_PRIVATE_BUCKET');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('re-applies the object-read-only policy to an existing bucket at startup (no anonymous listing)', async () => {
    const s = new StorageService();
    s.onApplicationBootstrap();
    await s.upload(PNG, 'moviePosters'); // waits for the startup check, which is not repeated
    const calls = fetchMock.mock.calls.map(([url, init]) => `${init.method} ${url.pathname}${url.search}`);
    expect(calls.filter((c) => c.startsWith('HEAD'))).toHaveLength(1);
    expect(calls).not.toContain('PUT /cinema-images'); // bucket exists: not recreated
    const policies = fetchMock.mock.calls.filter(([url]) => url.search === '?policy=');
    expect(policies).toHaveLength(1);
    const statements = JSON.parse(policies[0][1].body.toString()).Statement;
    expect(statements).toEqual([expect.objectContaining({ Action: ['s3:GetObject'] })]);
    expect(JSON.stringify(statements)).not.toContain('ListBucket');
  });

  it('a failed startup check only logs and is retried on the next upload', async () => {
    fetchMock.mockRejectedValueOnce(Object.assign(new TypeError('fetch failed'), { cause: { code: 'ECONNREFUSED' } }));
    const s = new StorageService();
    s.onApplicationBootstrap();
    await new Promise((r) => setImmediate(r));
    await expect(s.upload(PNG, 'moviePosters')).resolves.toMatchObject({ key: expect.stringMatching(/^moviePosters\//) });
    expect(fetchMock.mock.calls.filter(([url]) => url.search === '?policy=')).toHaveLength(1);
  });

  it('refuses non-image content and unknown keys without calling the server', async () => {
    const s = new StorageService();
    await expect(s.upload(Buffer.from('<html><script>alert(1)</script></html>'), 'moviePosters')).rejects.toThrow('Invalid image file');
    await expect(s.remove('../etc/passwd')).rejects.toThrow('Invalid storage key');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('turns S3 errors and network failures into StorageException without leaking the host', async () => {
    fetchMock.mockResolvedValueOnce(new Response('<Error><Code>AccessDenied</Code></Error>', { status: 403 }));
    await expect(new StorageService().remove(KEY)).rejects.toThrow(new StorageException('Storage DELETE failed: 403 AccessDenied'));

    fetchMock.mockRejectedValueOnce(Object.assign(new TypeError('fetch failed'), { cause: { code: 'ECONNREFUSED' } }));
    const err = await new StorageService().remove(KEY).catch((e) => e);
    expect(err).toBeInstanceOf(StorageException);
    expect(err.message).toBe('Storage DELETE failed: ECONNREFUSED');
  });
});

/** Against a real MinIO: STORAGE_IT=1 npx jest storage.service (after `docker compose up -d minio` in the repo root). */
(process.env.STORAGE_IT === '1' ? describe : describe.skip)('StorageService (MinIO integration)', () => {
  // jest gives tests a copy of process.env, so .env is parsed and copied in by hand
  beforeAll(() => Object.assign(process.env, parseEnv(readFileSync('.env', 'utf8'))));

  it('uploads a publicly readable image and deletes it', async () => {
    const s = new StorageService();
    const { url, key } = await s.upload(PNG, 'moviePosters');
    const got = await fetch(url);
    expect(got.status).toBe(200);
    expect(got.headers.get('content-type')).toBe('image/png');
    expect(Buffer.from(await got.arrayBuffer()).equals(PNG)).toBe(true);
    expect(s.keyFromUrl(url, 'moviePosters')).toBe(key);

    await s.remove(key);
    expect((await fetch(url)).status).toBe(404);
    await expect(s.remove(key)).resolves.toBeUndefined(); // idempotent
  });
});
