import type { NextConfig } from 'next';

// Rewrites are fixed at build time, so the Docker image sets BACKEND_URL as a build argument.
if (process.env.VERCEL && !process.env.BACKEND_URL) {
  throw new Error('Set BACKEND_URL to the address of the deployed API');
}
const backendUrl = process.env.BACKEND_URL ?? 'http://localhost:4000';

const config: NextConfig = {
  output: 'standalone',
  poweredByHeader: false,
  outputFileTracingRoot: import.meta.dirname,
  turbopack: { root: import.meta.dirname },
  headers: () =>
    Promise.resolve([
      {
        source: '/:path*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
        ],
      },
    ]),
  rewrites: () =>
    Promise.resolve([{ source: '/api/:path*', destination: `${backendUrl}/api/:path*` }]),
};

export default config;
