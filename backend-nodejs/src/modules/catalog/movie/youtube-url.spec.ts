import { IllegalArgumentException } from '../shared/java';
import { normalizeTrailerUrl, youTubeVideoId } from './youtube-url';

const ID = 'dQw4w9WgXcQ';

describe('youTubeVideoId', () => {
  it.each([
    `https://www.youtube.com/watch?v=${ID}`,
    `https://youtube.com/watch?v=${ID}&t=42s&list=PL123`,
    `http://m.youtube.com/watch?feature=share&v=${ID}`,
    `https://youtu.be/${ID}?si=abc`,
    `https://www.youtube.com/embed/${ID}?autoplay=1`,
    `https://www.youtube-nocookie.com/embed/${ID}`,
    `https://www.youtube.com/shorts/${ID}`,
    `https://www.youtube.com/live/${ID}`,
    `www.youtube.com/watch?v=${ID}`,
    `  youtu.be/${ID}  `,
    ID,
  ])('extracts the id of %s', (url) => {
    expect(youTubeVideoId(url)).toBe(ID);
  });

  it.each([
    'https://example.com/watch?v=dQw4w9WgXcQ',
    'https://youtube.com.evil.com/watch?v=dQw4w9WgXcQ',
    'https://evilyoutube.com/watch?v=dQw4w9WgXcQ',
    'javascript:alert(1)//youtu.be/dQw4w9WgXcQ',
    'https://www.youtube.com/watch?v=short',
    'https://www.youtube.com/watch?v=dQw4w9WgXcQ"onload=x',
    'https://www.youtube.com/channel/UC1234567890',
    'https://user:pass@www.youtube.com/watch?v=dQw4w9WgXcQ',
    'https://www.youtube.com:8443/watch?v=dQw4w9WgXcQ',
    'not a url',
  ])('rejects %s', (url) => {
    expect(youTubeVideoId(url)).toBeNull();
  });
});

describe('normalizeTrailerUrl', () => {
  it('stores a canonical watch link', () => {
    expect(normalizeTrailerUrl(`https://youtu.be/${ID}?si=x`)).toBe(`https://www.youtube.com/watch?v=${ID}`);
  });

  it('maps missing or blank values to null', () => {
    expect(normalizeTrailerUrl(undefined)).toBeNull();
    expect(normalizeTrailerUrl(null)).toBeNull();
    expect(normalizeTrailerUrl('   ')).toBeNull();
  });

  it('refuses non-YouTube links and non-strings', () => {
    expect(() => normalizeTrailerUrl('https://vimeo.com/123')).toThrow(IllegalArgumentException);
    expect(() => normalizeTrailerUrl(42)).toThrow(IllegalArgumentException);
    expect(() => normalizeTrailerUrl(`https://youtu.be/${ID}?x=${'a'.repeat(3000)}`)).toThrow(IllegalArgumentException);
  });
});
