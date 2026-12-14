import { IllegalArgumentException } from '../shared/java';

/** A YouTube video id: 11 characters of [A-Za-z0-9_-]. */
const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/;
const MAX_LENGTH = 2048;

const WATCH_HOSTS = new Set(['youtube.com', 'www.youtube.com', 'm.youtube.com', 'music.youtube.com']);
const EMBED_HOSTS = new Set([...WATCH_HOSTS, 'youtube-nocookie.com', 'www.youtube-nocookie.com']);
/** Paths that carry the id as their 2nd segment: /embed/ID, /shorts/ID, /live/ID, /v/ID */
const ID_PATH_PREFIXES = new Set(['embed', 'shorts', 'live', 'v']);

/** Returns the video id of a YouTube link (or of a bare id), or null when it is not one. */
export function youTubeVideoId(input: string): string | null {
  const raw = input.trim();
  if (VIDEO_ID.test(raw)) return raw;

  let url: URL;
  try {
    url = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(raw) ? raw : `https://${raw}`);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
  if (url.username || url.password || url.port) return null;

  const host = url.hostname.toLowerCase();
  const segments = url.pathname.split('/').filter(Boolean);
  let id: string | null = null;
  if (host === 'youtu.be') {
    id = segments[0] ?? null;
  } else if (WATCH_HOSTS.has(host) && segments.length === 1 && segments[0] === 'watch') {
    id = url.searchParams.get('v');
  } else if (EMBED_HOSTS.has(host) && segments.length >= 2 && ID_PATH_PREFIXES.has(segments[0])) {
    id = segments[1];
  }
  return id != null && VIDEO_ID.test(id) ? id : null;
}

/**
 * Movie.trailerUrl as stored: blank -> null, a YouTube link -> "https://www.youtube.com/watch?v=<id>".
 * Anything else is refused, so the frontend can only ever embed a YouTube video id.
 */
export function normalizeTrailerUrl(value: unknown): string | null {
  if (value == null) return null;
  if (typeof value !== 'string') throw new IllegalArgumentException('trailerUrl must be a string');
  if (value.trim() === '') return null;
  if (value.length > MAX_LENGTH) throw new IllegalArgumentException('trailerUrl is too long');
  const id = youTubeVideoId(value);
  if (id == null) throw new IllegalArgumentException('trailerUrl must be a YouTube video link');
  return `https://www.youtube.com/watch?v=${id}`;
}
