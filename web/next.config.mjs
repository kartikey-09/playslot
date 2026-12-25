/** `next dev` runs alone, so it passes API calls on. In production Express answers them before Next.js sees them. */
const devRewrites = async () => [{ source: '/api/:path*', destination: 'http://127.0.0.1:3100/api/:path*' }];

/** Without this the browser asks for the icon again on every page, and each request counts for the rate limit. */
const headers = async () => [
  { source: '/:icon(favicon.svg|favicon.ico)', headers: [{ key: 'Cache-Control', value: 'public, max-age=86400' }] },
];

/** @type {import('next').NextConfig} */
const nextConfig = {
  poweredByHeader: false,
  // Next.js would write its own AGENTS.md into the project.
  agentRules: false,
  experimental: { agentUpgrade: false },
  images: { unoptimized: true },
  // Every visitor gets the title in the first bytes of the page. It costs nothing: the page waits for the same data.
  htmlLimitedBots: /.*/,
  headers,
  ...(process.env.NODE_ENV === 'development' && { rewrites: devRewrites }),
};

export default nextConfig;
