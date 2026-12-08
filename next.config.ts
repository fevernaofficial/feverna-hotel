import type { NextConfig } from "next";

// Keep this in report-only while checking deployed Next.js and analytics traffic.
const contentSecurityPolicy = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' https://www.googletagmanager.com",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: https://www.googletagmanager.com https://*.google-analytics.com",
  "media-src 'self' blob:",
  "connect-src 'self' https://www.googletagmanager.com https://*.google-analytics.com https://*.analytics.google.com https://*.google.com",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join("; ");

const nextConfig: NextConfig = {
  reactStrictMode: true,
  typedRoutes: true,
  async headers() {
    const headers = [
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
      { key: "X-Frame-Options", value: "DENY" },
    ];

    if (process.env.NODE_ENV === "production") {
      headers.push({ key: "Content-Security-Policy-Report-Only", value: contentSecurityPolicy });
    }

    return [{ source: "/:path*", headers }];
  },
  async redirects() {
    const deferredRoutes = [
      "/gift",
      "/caretaker",
      "/desk",
      "/hallway0",
      "/hallway1",
      "/hallway2",
      "/elevator",
      "/boiler",
      "/chapel",
      "/courtyard",
      "/ballroom",
      "/the-ache/101",
      "/lost-and-found",
      "/lost-and-found/enter",
    ];

    return deferredRoutes.map((source) => ({
      source,
      destination: "/",
      permanent: false,
    }));
  },
};

export default nextConfig;
