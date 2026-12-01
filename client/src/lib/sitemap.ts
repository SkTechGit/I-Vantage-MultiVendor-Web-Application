import type { MetadataRoute } from "next";

export const BASE_URL = "https://i-vantage.in";
export const SITEMAP_LIMIT = 50_000;
const CITIES = [
  "gurugram",
  "delhi",
  "noida",
  "bengaluru",
  "mumbai",
  "hyderabad",
  "pune",
  "chennai",
  "kolkata",
  "ahmedabad",
  "jaipur",
];
const STATIC_PATHS = [
  "/",
  "/about",
  "/services",
  "/blogs",
  "/contact",
  "/spaces",
  "/list-your-space",
  "/professionals",
  "/professionals/category",
  "/professionals/location",
  "/consultants",
  "/consultants/terms",
  "/consultants/privacy",
  "/join-as-consultant",
  "/terms-of-use",
  "/terms-of-use/ai-automation-desk",
  "/terms-of-use/business-growth-desk",
  "/terms-of-use/business-setup-desk",
  "/terms-of-use/customer-support-desk",
  "/terms-of-use/finance-desk",
  "/terms-of-use/hr-desk",
  "/terms-of-use/legal-desk",
  "/terms-of-use/marketing-desk",
  "/terms-of-use/premium-services-desk",
  "/terms-of-use/technology-desk",
  "/terms-of-use/workspace-administration-desk",
  "/privacy-policy",
  "/refund-policy",
];

interface ApiPayload {
  success?: boolean;
  data?: unknown;
  pagination?: { pages?: number; chunks?: number };
  meta?: { totalPages?: number };
}

interface SitemapRecord {
  slug?: string;
  url?: string;
  city?: string;
  categorySlug?: string;
  updatedAt?: string | Date;
  publishedAt?: string | Date;
  createdAt?: string | Date;
}

function record(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function sitemapRecord(value: unknown): SitemapRecord {
  return (record(value) as SitemapRecord | null) || {};
}

function getApiBase() {
  return (process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:5000/api/v1")
    .replace("//localhost", "//127.0.0.1")
    .replace(/\/+$/, "");
}

async function fetchApi(path: string): Promise<ApiPayload> {
  const response = await fetch(`${getApiBase()}/${path.replace(/^\/+/, "")}`, {
    next: { revalidate: 3600 },
  });
  if (!response.ok) {
    throw new Error(`Sitemap data request ${path} failed with HTTP ${response.status}.`);
  }
  const payload = (await response.json()) as ApiPayload;
  if (payload.success !== true) {
    throw new Error(`Sitemap data request ${path} returned an invalid response.`);
  }
  return payload;
}

function responseItems(payload: ApiPayload, nestedKey?: string): unknown[] {
  const data = nestedKey ? record(payload.data)?.[nestedKey] : payload.data;
  if (!Array.isArray(data)) {
    throw new Error(`Sitemap data response is missing its ${nestedKey || "data"} array.`);
  }
  return data;
}

function responsePages(payload: ApiPayload): number {
  const data = record(payload.data);
  const value = Number(
    data?.totalPages ?? payload.pagination?.pages ?? payload.meta?.totalPages ?? 1
  );
  if (!Number.isInteger(value) || value < 1) {
    throw new Error("Sitemap API returned an invalid page count.");
  }
  return value;
}

async function fetchPagedItems(path: string, limit: number, nestedKey?: string) {
  const first = await fetchApi(`${path}?page=1&limit=${limit}`);
  const items = responseItems(first, nestedKey);
  const pages = responsePages(first);
  for (let page = 2; page <= pages; page += 1) {
    const next = await fetchApi(`${path}?page=${page}&limit=${limit}`);
    items.push(...responseItems(next, nestedKey));
  }
  return items;
}

async function fetchListingChunk(chunk: number) {
  const payload = await fetchApi(`listings/sitemap?chunk=${chunk}&limit=5000`);
  return {
    items: responseItems(payload),
    chunks: Number(payload.pagination?.chunks || 1),
  };
}

async function fetchAllListingRecords() {
  const first = await fetchListingChunk(1);
  if (!Number.isInteger(first.chunks) || first.chunks < 1) {
    throw new Error("Listing sitemap returned an invalid chunk count.");
  }
  const items = [...first.items];
  for (let chunk = 2; chunk <= first.chunks; chunk += 1) {
    const next = await fetchListingChunk(chunk);
    items.push(...next.items);
  }
  return items;
}

async function fetchOptional<T>(label: string, request: () => Promise<T>, fallback: T) {
  try {
    return await request();
  } catch (error) {
    console.error(`[sitemap] Could not load ${label}; those URLs are omitted.`, error);
    return fallback;
  }
}

function dateFrom(...values: Array<string | Date | undefined>) {
  const value = values.find(Boolean);
  const date = value ? new Date(value) : new Date();
  return Number.isNaN(date.getTime()) ? new Date() : date;
}

async function fetchCategoryRecords(path: string) {
  const payload = await fetchApi(path);
  return responseItems(payload).map((item) => sitemapRecord(item));
}

export async function buildSitemapEntries(): Promise<MetadataRoute.Sitemap> {
  const internalData = await Promise.all([
    fetchOptional("published blogs", () => fetchPagedItems("blogs", 100, "blogs"), []),
    fetchOptional("published professionals", () => fetchPagedItems("professionals", 50), []),
    fetchOptional("active professional categories", () => fetchCategoryRecords("professionals/categories"), []),
    fetchOptional("published consultants", () => fetchPagedItems("consultants", 50), []),
    fetchOptional("active workspace categories", () => fetchCategoryRecords("marketplace-categories"), []),
    fetchAllListingRecords(),
  ]);
  const [blogs, professionals, professionalCategories, consultants, marketplaceCategories, listings] =
    internalData;
  const now = new Date();

  const staticRoutes: MetadataRoute.Sitemap = [
    ...STATIC_PATHS.map((path) => ({
      url: `${BASE_URL}${path === "/" ? "" : path}`,
      lastModified: now,
      changeFrequency: "monthly" as const,
      priority: path === "/" ? 1 : 0.7,
    })),
    ...CITIES.map((city) => ({
      url: `${BASE_URL}/${city}`,
      lastModified: now,
      changeFrequency: "daily" as const,
      priority: 0.85,
    })),
  ];

  const listingRoutes: MetadataRoute.Sitemap = listings.map((item) => {
    const listing = sitemapRecord(item);
    const path = listing.url || `/${listing.city || "gurugram"}/${listing.categorySlug || "coworking-spaces"}/${listing.slug || ""}`;
    return {
      url: `${BASE_URL}${path.startsWith("/") ? path : `/${path}`}`,
      lastModified: dateFrom(listing.updatedAt, listing.publishedAt),
      changeFrequency: "daily",
      priority: 0.9,
    };
  });

  const blogRoutes: MetadataRoute.Sitemap = blogs.map((item) => {
    const blog = sitemapRecord(item);
    return {
      url: `${BASE_URL}/blogs/${blog.slug}`,
      lastModified: dateFrom(blog.updatedAt, blog.publishedAt),
      changeFrequency: "weekly",
      priority: 0.7,
    };
  });

  const professionalRoutes: MetadataRoute.Sitemap = professionals.map((item) => {
    const professional = sitemapRecord(item);
    return {
      url: `${BASE_URL}/professionals/${professional.slug}`,
      lastModified: dateFrom(professional.updatedAt, professional.createdAt),
      changeFrequency: "weekly",
      priority: 0.85,
    };
  });

  const consultantRoutes: MetadataRoute.Sitemap = consultants.map((item) => {
    const consultant = sitemapRecord(item);
    return {
      url: `${BASE_URL}/consultants/${consultant.slug}`,
      lastModified: dateFrom(consultant.updatedAt, consultant.createdAt),
      changeFrequency: "weekly",
      priority: 0.85,
    };
  });

  const professionalCategoryRoutes: MetadataRoute.Sitemap = professionalCategories
    .filter((category) => category.slug)
    .map((category) => ({
      url: `${BASE_URL}/professionals/category/${category.slug}`,
      lastModified: dateFrom(category.updatedAt, category.createdAt),
      changeFrequency: "weekly",
      priority: 0.8,
    }));

  const professionalLocationRoutes: MetadataRoute.Sitemap = CITIES.map((city) => ({
    url: `${BASE_URL}/professionals/location/${city}`,
    lastModified: now,
    changeFrequency: "weekly",
    priority: 0.75,
  }));

  const marketplaceCategoryRoutes: MetadataRoute.Sitemap = CITIES.flatMap((city) =>
    marketplaceCategories
      .filter((category) => category.slug)
      .map((category) => ({
        url: `${BASE_URL}/${city}/${category.slug}`,
        lastModified: dateFrom(category.updatedAt, category.createdAt),
        changeFrequency: "daily" as const,
        priority: 0.8,
      }))
  );

  const byCanonicalUrl = new Map<string, MetadataRoute.Sitemap[number]>();
  for (const entry of [
    ...staticRoutes,
    ...listingRoutes,
    ...blogRoutes,
    ...professionalRoutes,
    ...consultantRoutes,
    ...professionalCategoryRoutes,
    ...professionalLocationRoutes,
    ...marketplaceCategoryRoutes,
  ]) {
    byCanonicalUrl.set(entry.url, entry);
  }
  return [...byCanonicalUrl.values()];
}

let cachedEntries: MetadataRoute.Sitemap | null = null;
let cachedAt = 0;
let inFlight: Promise<MetadataRoute.Sitemap> | null = null;

export async function getSitemapEntries() {
  if (cachedEntries && Date.now() - cachedAt < 60 * 60 * 1000) return cachedEntries;
  if (!inFlight) {
    inFlight = buildSitemapEntries()
      .then((entries) => {
        cachedEntries = entries;
        cachedAt = Date.now();
        return entries;
      })
      .finally(() => {
        inFlight = null;
      });
  }
  return inFlight;
}

export function resetSitemapCacheForTests() {
  cachedEntries = null;
  cachedAt = 0;
  inFlight = null;
}
