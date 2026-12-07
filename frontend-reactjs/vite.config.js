import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

// OWASP A02-2: Content-Security-Policy of the frontend.
// Allowed third parties: Cloudinary images (posters, avatars, posts) and the Google Maps embed (MapPreviewCard).
// Fonts (@fontsource) and the chatbot background pattern (public/patterns) are self-hosted (OWASP A03-7).
// blob: images are the local previews of files picked for upload. The VNPay payment page is reached
// by a top-level navigation (window.location.href), which CSP does not restrict.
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
    "img-src 'self' data: blob: https://res.cloudinary.com",
    `connect-src 'self'${apiOrigin ? ` ${apiOrigin}` : ''}`,
    'frame-src https://maps.google.com https://www.google.com',
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ];
  // frame-ancestors is ignored in a <meta> tag: only sent as a header
  if (header) directives.push("frame-ancestors 'none'");
  return directives.join('; ');
}

export default defineConfig(({ mode }) => {
  // same fallback as src/api/axiosClient.js
  const apiUrl = loadEnv(mode, process.cwd(), 'VITE_').VITE_API_URL || 'http://localhost:8080';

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
    server: {
      port: 5173,
    },
    preview: {
      headers: securityHeaders,
    },
  };
});
