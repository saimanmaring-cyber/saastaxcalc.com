import type { MetadataRoute } from "next";
import { CA_RATES, CO_RATES, slugifyCity } from "@/lib/tax/taxData";
import { getPublishedBlogPosts } from "@/content/blogPosts";
import { LEARNING_GUIDES } from "@/content/learningCenter";

export const revalidate = 60;

const BASE_URL = "https://saastaxcalc.com";

export default function sitemap(): MetadataRoute.Sitemap {
  const lastModified = new Date("2026-12-14");

  const coreRoutes: MetadataRoute.Sitemap = [
    {
      url: `${BASE_URL}/`,
      lastModified,
      changeFrequency: "weekly",
      priority: 1.0,
    },
    {
      url: `${BASE_URL}/pricing/`,
      lastModified,
      changeFrequency: "weekly",
      priority: 0.95,
    },
    {
      url: `${BASE_URL}/managed-intake/`,
      lastModified: new Date("2026-12-25"),
      changeFrequency: "weekly",
      priority: 0.9,
    },
    {
      url: `${BASE_URL}/california-saas-sales-tax-calculator/`,
      lastModified,
      changeFrequency: "weekly",
      priority: 0.95,
    },
    {
      url: `${BASE_URL}/colorado-saas-sales-tax-calculator/`,
      lastModified,
      changeFrequency: "weekly",
      priority: 0.95,
    },
    {
      url: `${BASE_URL}/readiness-check/`,
      lastModified: new Date("2026-11-27"),
      changeFrequency: "weekly",
      priority: 0.9,
    },
    {
      url: `${BASE_URL}/try/`,
      lastModified: new Date("2026-11-27"),
      changeFrequency: "weekly",
      priority: 0.9,
    },
    {
      url: `${BASE_URL}/california-sb-122-5m-direct-pay/`,
      lastModified,
      changeFrequency: "monthly",
      priority: 0.9,
    },
    {
      url: `${BASE_URL}/colorado-negotiated-license-exemption/`,
      lastModified,
      changeFrequency: "monthly",
      priority: 0.9,
    },
    {
      url: `${BASE_URL}/best-saas-sales-tax-software/`,
      lastModified,
      changeFrequency: "monthly",
      priority: 0.85,
    },
    {
      url: `${BASE_URL}/stripe-tax-exemption-certificates/`,
      lastModified: new Date("2026-12-26"),
      changeFrequency: "weekly",
      priority: 0.9,
    },
    {
      url: `${BASE_URL}/avalara-certcapture-alternative/`,
      lastModified: new Date("2026-11-23"),
      changeFrequency: "weekly",
      priority: 0.9,
    },
    {
      url: `${BASE_URL}/blog/`,
      lastModified,
      changeFrequency: "weekly",
      priority: 0.85,
    },
  ];

  const blogRoutes: MetadataRoute.Sitemap = getPublishedBlogPosts().map((post) => ({
    url: `${BASE_URL}/blog/${post.slug}/`,
    lastModified: new Date(post.updatedAt || post.modifiedAt || post.publishedAt),
    changeFrequency: "monthly",
    priority: 0.85,
  }));

  const caCityRoutes: MetadataRoute.Sitemap = CA_RATES.map(({ city }) => ({
    url: `${BASE_URL}/california/${slugifyCity(city)}/`,
    lastModified,
    changeFrequency: "monthly",
    priority: 0.85,
  }));

  const coCityRoutes: MetadataRoute.Sitemap = CO_RATES.map(({ city }) => ({
    url: `${BASE_URL}/colorado/${slugifyCity(city)}/`,
    lastModified,
    changeFrequency: "monthly",
    priority: 0.85,
  }));

  const trustRoutes: MetadataRoute.Sitemap = [
    "/about/",
    "/contact/",
    "/privacy-policy/",
    "/security/",
    "/disclaimer/",
    "/terms/",
    "/refund-policy/",
  ].map((path) => ({
    url: `${BASE_URL}${path}`,
    lastModified,
    changeFrequency: "yearly",
    priority: 0.4,
  }));

  const learnRoutes: MetadataRoute.Sitemap = [
    {
      url: `${BASE_URL}/learn/`,
      lastModified: new Date("2026-11-26"),
      changeFrequency: "weekly",
      priority: 0.9,
    },
    ...LEARNING_GUIDES.map((guide) => ({
      url: `${BASE_URL}/learn/${guide.slug}/`,
      lastModified: new Date(guide.updatedAt),
      changeFrequency: "monthly" as const,
      priority: 0.85,
    })),
  ];

  return [
    ...coreRoutes,
    ...learnRoutes,
    ...blogRoutes,
    ...caCityRoutes,
    ...coCityRoutes,
    ...trustRoutes,
  ];
}
