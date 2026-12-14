import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { checkApiUrlSecurity } from './src/config/buildChecks.js';

// OWASP A02-2: Content-Security-Policy of the frontend.
// Allowed third parties: Cloudinary images (posters, avatars, posts), the Google Maps embed (MapPreviewCard) and
// YouTube trailers (TrailerModal: youtube-nocookie.com player, i.ytimg.com thumbnails).
// Fonts (@fontsource) and the chatbot background pattern (public/patterns) are self-hosted (OWASP A03-7).
// blob: images are the local previews of files picked for upload. The VNPay payment page is reached
// by a top-level navigation (window.location.href), which CSP does not restrict.
// Changing a directive here: update the header copies in nginx.docker.conf and deploy/nginx.conf.example too.
function buildCsp(apiUrl, { header = false } = {}) {
  let apiOrigin = '';
  try {
    apiOrigin = new URL(apiUrl).origin;
  } catch {
    apiOrigin = '';
  }
  const directives = [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline'",
    "font-src 'self' data:",
    "img-src 'self' data: blob: https://res.cloudinary.com https://i.ytimg.com",
    `connect-src 'self'${apiOrigin ? ` ${apiOrigin}` : ''}`,
    'frame-src https://maps.google.com https://www.google.com https://www.youtube-nocookie.com',
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ];
  // frame-ancestors is ignored in a <meta> tag: only sent as a header
  if (header) directives.push("frame-ancestors 'none'");
  return directives.join('; ');
}

export default defineConfig(({ command, mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_');
  // same fallback as src/api/axiosClient.js
  const apiUrl = env.VITE_API_URL || 'http://localhost:8080';
  const isProductionBuild = command === 'build' && mode === 'production';

  // OWASP A02-3: refuse a production build that would call a remote API over plain http
  if (command === 'build') {
    const problem = checkApiUrlSecurity({ apiUrl, mode, allowInsecure: env.VITE_ALLOW_INSECURE_API });
    if (problem) throw new Error(problem);
  }

  // Headers for `vite preview`; a production web server (Nginx...) serving dist/ should send the same ones.
  const securityHeaders = {
    'Content-Security-Policy': buildCsp(apiUrl, { header: true }),
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
  };

  return {
    plugins: [
      react(),
      {
        // Build only: the dev server needs inline scripts (React Fast Refresh) that this CSP would block.
        name: 'csp-meta',
        apply: 'build',
        transformIndexHtml: () => [
          {
            tag: 'meta',
            attrs: { 'http-equiv': 'Content-Security-Policy', content: buildCsp(apiUrl) },
            injectTo: 'head-prepend',
          },
        ],
      },
    ],
    // OWASP A09-8: production bundles carry no console.log/debug/info/trace nor debugger statements.
    // console.error/warn are kept on purpose: they only print failures in the user's own browser (no data of other
    // users), are needed to diagnose support cases, and errors are also sent to POST /api/client-errors.
    esbuild: isProductionBuild
      ? { drop: ['debugger'], pure: ['console.log', 'console.debug', 'console.info', 'console.trace'] }
      : undefined,
    server: {
      port: 5173,
    },
    preview: {
      headers: securityHeaders,
    },
  };
});
