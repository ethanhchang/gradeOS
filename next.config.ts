import type { NextConfig } from "next";

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "no-referrer" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
];

// Hosted (browser-only) mode: on by default for Vercel builds, or with GRADEOS_HOSTED=1.
const hosted = (process.env.GRADEOS_HOSTED ?? (process.env.VERCEL ? "1" : "0")) === "1";

// In hosted mode the page may only talk to its own origin, so grade data cannot be sent anywhere else.
const hostedCsp = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  "connect-src 'self'",
  "worker-src 'self' blob:",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
].join("; ");

const nextConfig: NextConfig = {
  env: { NEXT_PUBLIC_GRADEOS_HOSTED: hosted ? "1" : "0" },
  reactStrictMode: true,
  poweredByHeader: false,
  serverExternalPackages: ["playwright", "@prisma/client"],
  async headers() {
    const headers = hosted && process.env.NODE_ENV === "production" ? [...securityHeaders, { key: "Content-Security-Policy", value: hostedCsp }] : securityHeaders;
    return [{ source: "/:path*", headers }];
  },
};

export default nextConfig;
