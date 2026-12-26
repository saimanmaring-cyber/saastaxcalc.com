import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import Script from "next/script";
import { Analytics } from "@vercel/analytics/react";
import { SpeedInsights } from "@vercel/speed-insights/next";
import SafeAnalyticsFrame from "@/components/layout/SafeAnalyticsFrame";
import { CA_RATES, CO_RATES, slugifyCity } from "@/lib/tax/taxData";
import { BLOG_POSTS } from "@/content/blogPosts";
import { LEARNING_GUIDES } from "@/content/learningCenter";
import "./globals.css";
import "@/components/layout/BrandThemeUnified.css";
import "@/components/ecm/EcmMobileOptimization.css";
import "@/components/marketing/BlogStyles.css";
import "@/components/marketing/ToolsAndCompareStyles.css";

// Self-hosted so the build never depends on fonts.googleapis.com being
// reachable at build time (see app/fonts/OFL-LICENSE.txt).
const sourceSerif = localFont({
  src: [
    { path: "./fonts/source-serif-4-latin-400-normal.woff2", weight: "400", style: "normal" },
    { path: "./fonts/source-serif-4-latin-400-italic.woff2", weight: "400", style: "italic" },
    { path: "./fonts/source-serif-4-latin-600-normal.woff2", weight: "600", style: "normal" },
    { path: "./fonts/source-serif-4-latin-600-italic.woff2", weight: "600", style: "italic" },
    { path: "./fonts/source-serif-4-latin-700-normal.woff2", weight: "700", style: "normal" },
    { path: "./fonts/source-serif-4-latin-700-italic.woff2", weight: "700", style: "italic" },
    { path: "./fonts/source-serif-4-latin-800-normal.woff2", weight: "800", style: "normal" },
    { path: "./fonts/source-serif-4-latin-800-italic.woff2", weight: "800", style: "italic" },
  ],
  variable: "--font-source-serif",
  display: "swap",
  fallback: ["Georgia", "Times New Roman", "serif"],
});

const caveat = localFont({
  src: [{ path: "./fonts/caveat-latin-500-normal.woff2", weight: "500", style: "normal" }],
  variable: "--font-handwritten",
  display: "swap",
  fallback: ["Bradley Hand", "Segoe Print", "cursive"],
});

export const metadata: Metadata = {
  metadataBase: new URL("https://saastaxcalc.com"),
  title: {
    default: "2027 SaaS Sales Tax Calculator (CA SB 122 & CO HB 26-1223)",
    template: "%s | SaaSTaxCalc.com",
  },
  description:
    "Free 2027 SaaS sales tax & nexus calculator for CA SB 122 & CO HB 26-1223. Check city rates, $5M direct-pay rules, and B2B exemptions before Jan 1, 2027.",
  authors: [{ name: "SaaSTaxCalc.com Editorial Team", url: "https://saastaxcalc.com/about/" }],
  alternates: {
    canonical: "/",
  },
  openGraph: {
    type: "website",
    locale: "en_US",
    url: "https://saastaxcalc.com/",
    siteName: "SaaSTaxCalc.com",
    title: "2027 SaaS Sales Tax Calculator (CA SB 122 & CO HB 26-1223)",
    description:
      "Free 2027 SaaS sales tax & nexus calculator for CA SB 122 & CO HB 26-1223. Check city rates, $5M direct-pay rules, and B2B exemptions before Jan 1, 2027.",
    images: [
      {
        url: "/og-image.png",
        width: 1200,
        height: 675,
        alt: "2027 SaaS Sales Tax Calculator — CA SB 122 & CO HB 26-1223",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    site: "@saastaxcalc",
    creator: "@saastaxcalc",
    title: "2027 SaaS Sales Tax Calculator (CA SB 122 & CO HB 26-1223)",
    description:
      "Free 2027 SaaS sales tax & nexus calculator for CA SB 122 & CO HB 26-1223. Check city rates, $5M direct-pay rules, and B2B exemptions before Jan 1, 2027.",
    images: ["/og-image.png"],
  },
  robots: {
    index: true,
    follow: true,
  },
  verification: {
    google: process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION || "google18eaaacbb8aeddb6",
    other: {
      "business-profile-verification": "Hsyt7rcABUjhV9yTcTqDE5zUkmUikI9d-Bo5XNXnWVo",
    },
  },
  manifest: "/site.webmanifest",
  icons: {
    icon: [
      { url: "/favicon-48.png", sizes: "48x48", type: "image/png" },
      { url: "/favicon-96.png", sizes: "96x96", type: "image/png" },
      { url: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { url: "/favicon.ico", sizes: "any" },
    ],
    apple: [
      { url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" },
    ],
    shortcut: ["/favicon.ico"],
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  viewportFit: "cover",
  interactiveWidget: "resizes-content",
  themeColor: "#f8f9f4",
};

const publicAnalyticsPaths = [
  "/", "/about/", "/avalara-certcapture-alternative/", "/best-saas-sales-tax-software/",
  "/blog/", "/california-saas-sales-tax-calculator/", "/california-sb-122-5m-direct-pay/",
  "/colorado-negotiated-license-exemption/", "/colorado-saas-sales-tax-calculator/",
  "/contact/", "/disclaimer/", "/exemptions/", "/exemptions/signup/", "/signup/", "/learn/",
  "/managed-intake/", "/pricing/", "/privacy-policy/", "/readiness-check/", "/refund-policy/", "/security/",
  "/stripe-tax-exemption-certificates/", "/terms/", "/try/",
  ...BLOG_POSTS.map(({ slug }) => `/blog/${slug}/`),
  ...LEARNING_GUIDES.map(({ slug }) => `/learn/${slug}/`),
  ...CA_RATES.map(({ city }) => `/california/${slugifyCity(city)}/`),
  ...CO_RATES.map(({ city }) => `/colorado/${slugifyCity(city)}/`),
];

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={`h-full ${sourceSerif.variable} ${caveat.variable}`}>
      <body className="min-h-full flex flex-col antialiased">
        {children}
        <Analytics />
        <SpeedInsights />
        <SafeAnalyticsFrame
          measurementId={process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID}
          allowedPaths={publicAnalyticsPaths}
        />
        <Script id="microsoft-clarity" strategy="afterInteractive">
          {`(function(c,l,a,r,i,t,y){
        c[a]=c[a]||function(){(c[a].q=c[a].q||[]).push(arguments)};
        t=l.createElement(r);t.async=1;t.src="https://www.clarity.ms/tag/"+i;
        y=l.getElementsByTagName(r)[0];y.parentNode.insertBefore(t,y);
    })(window, document, "clarity", "script", "zts1fhwkwu");`}
        </Script>
      </body>
    </html>
  );
}
