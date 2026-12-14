// YouTube trailer links (Movie.trailerUrl). Same rules as backend-nodejs/src/modules/catalog/movie/youtube-url.ts:
// only the 11-character video id is ever used to build an embed/thumbnail URL, never the raw link.

const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/;
const WATCH_HOSTS = new Set(["youtube.com", "www.youtube.com", "m.youtube.com", "music.youtube.com"]);
const EMBED_HOSTS = new Set([...WATCH_HOSTS, "youtube-nocookie.com", "www.youtube-nocookie.com"]);
const ID_PATH_PREFIXES = new Set(["embed", "shorts", "live", "v"]);

/** Video id of a YouTube link (or of a bare id); null when it is not one. */
export function getYouTubeId(input) {
  if (typeof input !== "string") return null;
  const raw = input.trim();
  if (!raw) return null;
  if (VIDEO_ID.test(raw)) return raw;

  let url;
  try {
    url = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(raw) ? raw : `https://${raw}`);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  if (url.username || url.password || url.port) return null;

  const host = url.hostname.toLowerCase();
  const segments = url.pathname.split("/").filter(Boolean);
  let id = null;
  if (host === "youtu.be") {
    id = segments[0] ?? null;
  } else if (WATCH_HOSTS.has(host) && segments.length === 1 && segments[0] === "watch") {
    id = url.searchParams.get("v");
  } else if (EMBED_HOSTS.has(host) && segments.length >= 2 && ID_PATH_PREFIXES.has(segments[0])) {
    id = segments[1];
  }
  return id != null && VIDEO_ID.test(id) ? id : null;
}

/** Privacy-enhanced embed that starts playing at once (the user just clicked "Xem trailer"). */
export function youTubeEmbedUrl(id) {
  const params = new URLSearchParams({
    autoplay: "1",
    playsinline: "1",
    rel: "0",
    modestbranding: "1",
    iv_load_policy: "3",
  });
  return `https://www.youtube-nocookie.com/embed/${encodeURIComponent(id)}?${params}`;
}

/** hqdefault (480x360) exists for every video, unlike maxresdefault. */
export function youTubeThumbnailUrl(id) {
  return `https://i.ytimg.com/vi/${encodeURIComponent(id)}/hqdefault.jpg`;
}

const PRECONNECT_ORIGINS = [
  "https://www.youtube-nocookie.com",
  "https://www.google.com",
  "https://i.ytimg.com",
];
let warmed = false;

/**
 * Opens the connections the player needs (DNS + TCP + TLS) before the click, e.g. on hover/focus/touchstart of
 * the "Xem trailer" button, and fetches the thumbnail so the modal never opens on an empty black box.
 */
export function warmUpYouTube(id) {
  if (typeof document === "undefined") return;
  if (!warmed) {
    warmed = true;
    for (const href of PRECONNECT_ORIGINS) {
      const link = document.createElement("link");
      link.rel = "preconnect";
      // no crossorigin: the iframe document and its scripts are fetched in no-cors mode
      link.href = href;
      document.head.appendChild(link);
    }
  }
  if (id) {
    const img = new Image();
    img.src = youTubeThumbnailUrl(id);
  }
}
