/** @type {import('next').NextConfig} */
const isDev = process.env.NODE_ENV !== 'production';

const nextConfig = {
  // Sass imports use project-root paths such as 'src/styles/...'.
  // charset: false: without it Sass starts a stylesheet that has a non-ASCII character (an escape such as "\b7"
  // counts) with a BOM. Next concatenates the CSS modules of a page, so the BOM lands mid-file, joins the next
  // selector, and that rule silently stops matching.
  sassOptions: { loadPaths: [__dirname], charset: false },
  output: 'standalone',
  poweredByHeader: false,
  reactStrictMode: true,
  images: { unoptimized: true },
  webpack: (config, { isServer }) => {
    // Fixes npm packages that depend on `fs` module
    if (!isServer) {
      config.resolve.fallback.fs = false;
      // config.node = {
      //   fs: 'empty'
      // }
    }
    return config;
  },
  async rewrites() {
    return [
      {
        source: '/sitemap.xml',
        destination: '/api/sitemap',
      },
      { source: '/robots.txt', destination: '/api/robots' },
      // PDF exports: public, crawlable URLs for the API routes (robots.txt disallows /api/).
      { source: '/resume.pdf', destination: '/api/export/resume' },
      { source: '/resume-single-page.pdf', destination: '/api/export/resume?singlePage=true' },
      { source: '/portfolio.pdf', destination: '/api/export/portfolio' },
    ];
  },
  async redirects() {
    // The PDFs used to be served by the pages themselves at ?pdf=true; keep old links working.
    const pdf = { type: 'query', key: 'pdf', value: 'true' };
    return [
      { source: '/resume', has: [pdf, { type: 'query', key: 'singlePage', value: 'true' }], destination: '/resume-single-page.pdf', permanent: false },
      { source: '/resume', has: [pdf], destination: '/resume.pdf', permanent: false },
      { source: '/portfolio', has: [pdf], destination: '/portfolio.pdf', permanent: false },
    ];
  },
  async headers() {
    return [{
      // Font files are cached for a year: a changed font must get a new file name.
      source: '/fonts/:path*',
      headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }],
    }, {
      source: '/ga-init.js',
      headers: [{ key: 'Cache-Control', value: 'public, max-age=86400' }],
    }, {
      source: '/:path*',
      headers: [
        { key: 'Content-Security-Policy', value: `default-src 'self'; script-src 'self' https://www.googletagmanager.com${isDev ? " 'unsafe-eval'" : ''}; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self' https://www.google-analytics.com https://region1.google-analytics.com https://www.googletagmanager.com; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'` },
        { key: 'X-Content-Type-Options', value: 'nosniff' },
        { key: 'X-Frame-Options', value: 'DENY' },
        { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
        { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=(), usb=()' },
        { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
        { key: 'Cross-Origin-Resource-Policy', value: 'same-origin' },
      ],
    }];
  },
}

module.exports = nextConfig
