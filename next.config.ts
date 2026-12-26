import type { NextConfig } from "next";

const APP_HOST_MATCH = {
  type: "host" as const,
  value: "(?<host>app\\.(?:saastaxcalc\\.com|localhost(?::\\d+)?))",
};

const isDev = process.env.NODE_ENV !== "production";

// Note: 'unsafe-inline' in script-src is currently required for Next.js App Router
// inline RSC hydration scripts and JSON-LD structured data when using static headers()
// without per-request nonce middleware. 'unsafe-eval' is strictly limited to dev mode.
const SCRIPT_SRC = isDev
  ? "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://va.vercel-scripts.com https://cdn.jsdelivr.net https://www.googletagmanager.com https://www.clarity.ms https://scripts.clarity.ms"
  : "script-src 'self' 'unsafe-inline' https://va.vercel-scripts.com https://cdn.jsdelivr.net https://www.googletagmanager.com https://www.clarity.ms https://scripts.clarity.ms";

const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'self'",
  SCRIPT_SRC,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "font-src 'self' data:",
  "media-src 'self' blob: data:",
  "connect-src 'self' https://*.supabase.co wss://*.supabase.co https://vitals.vercel-insights.com https://va.vercel-scripts.com https://*.dodopayments.com https://www.google-analytics.com https://*.google-analytics.com https://*.analytics.google.com https://www.googletagmanager.com https://*.clarity.ms https://c.bing.com",
  "frame-src 'self' blob: data: https://*.supabase.co https://*.dodopayments.com",
  "object-src 'self' blob: data: https://*.supabase.co",
  "upgrade-insecure-requests",
].join("; ");

const nextConfig: NextConfig = {
  poweredByHeader: false,
  experimental: {
    inlineCss: true,
  },
  images: {
    unoptimized: true,
  },
  trailingSlash: true,
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Content-Security-Policy", value: CONTENT_SECURITY_POLICY },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
          { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
        ],
      },
      {
        source: "/:path*",
        has: [APP_HOST_MATCH],
        headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }],
      },
      {
        source: "/api/health/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: "no-store, no-cache, must-revalidate, proxy-revalidate",
          },
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
        ],
      },
      {
        source: "/api/ecm/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: "no-store, no-cache, must-revalidate, private",
          },
        ],
      },
      {
        source: "/api/admin/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: "no-store, no-cache, must-revalidate, private",
          },
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
        ],
      },
      {
        source: "/api/support-desk/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: "no-store, no-cache, must-revalidate, private",
          },
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
        ],
      },
      {
        source: "/admin/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: "no-store, no-cache, must-revalidate, private",
          },
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
          { key: "Referrer-Policy", value: "no-referrer" },
        ],
      },
      {
        source: "/desk/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: "no-store, no-cache, must-revalidate, private",
          },
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
          { key: "Referrer-Policy", value: "no-referrer" },
        ],
      },
    ];
  },
  async redirects() {
    return [
      {
        source: "/:path*",
        has: [{ type: "host" as const, value: "www.saastaxcalc.com" }],
        destination: "https://saastaxcalc.com/:path*",
        statusCode: 301,
      },
      {
        source: "/exemptions",
        has: [{ type: "host" as const, value: "(?:www\\.)?saastaxcalc\\.com" }],
        destination: "/",
        statusCode: 301,
      },
      {
        source: "/exemptions/",
        has: [{ type: "host" as const, value: "(?:www\\.)?saastaxcalc\\.com" }],
        destination: "/",
        statusCode: 301,
      },
      {
        // Bare /exemptions on the app host must not bounce back to the marketing
        // host's /exemptions/, which redirects to signup — that is a two-hop
        // detour for someone who just wants the app. Go straight to signup.
        source: "/exemptions",
        has: [APP_HOST_MATCH],
        destination: "/signup/",
        permanent: false,
      },
      {
        source: "/exemptions/",
        has: [APP_HOST_MATCH],
        destination: "/signup/",
        permanent: false,
      },
      {
        source: "/california/:path*",
        has: [APP_HOST_MATCH],
        destination: "https://saastaxcalc.com/california/:path*",
        permanent: true,
      },
      {
        source: "/california-saas-sales-tax-calculator",
        has: [APP_HOST_MATCH],
        destination: "https://saastaxcalc.com/california-saas-sales-tax-calculator/",
        permanent: true,
      },
      {
        source: "/california-sb-122-5m-direct-pay",
        has: [APP_HOST_MATCH],
        destination: "https://saastaxcalc.com/california-sb-122-5m-direct-pay/",
        permanent: true,
      },
      {
        source: "/colorado/:path*",
        has: [APP_HOST_MATCH],
        destination: "https://saastaxcalc.com/colorado/:path*",
        permanent: true,
      },
      {
        source: "/colorado-saas-sales-tax-calculator",
        has: [APP_HOST_MATCH],
        destination: "https://saastaxcalc.com/colorado-saas-sales-tax-calculator/",
        permanent: true,
      },
      {
        source: "/colorado-negotiated-license-exemption",
        has: [APP_HOST_MATCH],
        destination: "https://saastaxcalc.com/colorado-negotiated-license-exemption/",
        permanent: true,
      },
      {
        source: "/best-saas-sales-tax-software",
        has: [APP_HOST_MATCH],
        destination: "https://saastaxcalc.com/best-saas-sales-tax-software/",
        permanent: true,
      },
      {
        source: "/blog/:path*",
        has: [APP_HOST_MATCH],
        destination: "https://saastaxcalc.com/blog/:path*",
        permanent: true,
      },
      {
        source: "/learn/:path*",
        has: [APP_HOST_MATCH],
        destination: "https://saastaxcalc.com/learn/:path*",
        permanent: true,
      },
      {
        source: "/:legal(privacy-policy|terms|disclaimer|contact|about|pricing|security|refund-policy|readiness-check|avalara-certcapture-alternative|stripe-tax-exemption-certificates|try)",
        has: [APP_HOST_MATCH],
        destination: "https://saastaxcalc.com/:legal/",
        statusCode: 301,
      },
      {
        source: "/exemptions/:page(dashboard|login|signup|profile|upload|forgot-password)",
        has: [APP_HOST_MATCH],
        destination: "/:page/",
        permanent: false,
      },
      ...(isDev
        ? [
            {
              source: "/exemptions/:page(dashboard|login|signup|profile|upload|forgot-password)",
              destination: "/:page/",
              permanent: false,
            },
          ]
        : [
            {
              source: "/exemptions/:page(dashboard|login|signup|profile|upload|forgot-password)",
              has: [{ type: "host" as const, value: "(?:www\\.)?saastaxcalc\\.com" }],
              destination: "https://app.saastaxcalc.com/:page/",
              permanent: true,
            },
            {
              source: "/:page(dashboard|login|signup|profile|upload|forgot-password)",
              has: [{ type: "host" as const, value: "(?:www\\.)?saastaxcalc\\.com" }],
              destination: "https://app.saastaxcalc.com/:page/",
              permanent: true,
            },
          ]),
    ];
  },
  async rewrites() {
    return {
      beforeFiles: [
        {
          source: "/",
          has: [APP_HOST_MATCH],
          destination: "/exemptions/dashboard/",
        },
        {
          source: "/:page(dashboard|login|signup|profile|upload|forgot-password)",
          destination: "/exemptions/:page/",
        },
        {
          source: "/upload",
          destination: "/exemptions/upload/",
        },
        {
          source: "/:section(customers|certificates|forms-library|compliance|reports|alerts|audit-trail|integrations|settings)",
          has: [APP_HOST_MATCH],
          destination: "/exemptions/dashboard/",
        },
        {
          source: "/settings/:tab(overview|general|branding|billing|team|contact)",
          has: [APP_HOST_MATCH],
          destination: "/exemptions/dashboard/",
        },
      ],
    };
  },
};

export default nextConfig;
