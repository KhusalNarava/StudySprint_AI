import type { NextConfig } from "next";

// Security headers (fix round 1, S1-02). There is no script-src rule on purpose: Next writes inline
// scripts for its page data, and a nonce would force every page to render per request. The policy below
// only blocks framing, plugins, a changed <base> and form posts to other sites.
// The microphone is off until voice ships. The Phase 3 voice change must set microphone=(self).
const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "DENY" },
  {
    key: "Content-Security-Policy",
    value: "frame-ancestors 'none'; object-src 'none'; base-uri 'self'; form-action 'self'",
  },
  { key: "Permissions-Policy", value: "camera=(), geolocation=(), payment=(), microphone=()" },
];

const nextConfig: NextConfig = {
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
