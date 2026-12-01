import type { MetadataRoute } from "next";

const CACHE_CONTROL = "public, s-maxage=3600, stale-while-revalidate=86400";

function escapeXml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

export function sitemapResponse(entries: MetadataRoute.Sitemap) {
  const rows = entries.map((entry) => {
    const lastmod = entry.lastModified
      ? new Date(entry.lastModified).toISOString()
      : null;
    return [
      "  <url>",
      `    <loc>${escapeXml(entry.url)}</loc>`,
      ...(lastmod ? [`    <lastmod>${lastmod}</lastmod>`] : []),
      ...(entry.changeFrequency ? [`    <changefreq>${entry.changeFrequency}</changefreq>`] : []),
      ...(entry.priority !== undefined ? [`    <priority>${entry.priority}</priority>`] : []),
      "  </url>",
    ].join("\n");
  });
  return new Response(
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${rows.join("\n")}\n</urlset>`,
    {
      headers: {
        "Content-Type": "application/xml; charset=utf-8",
        "Cache-Control": CACHE_CONTROL,
      },
    }
  );
}

export function sitemapIndexResponse(count: number, baseUrl: string) {
  const rows = Array.from({ length: count }, (_, id) =>
    `  <sitemap><loc>${escapeXml(`${baseUrl}/sitemap/${id}`)}</loc></sitemap>`
  );
  return new Response(
    `<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${rows.join("\n")}\n</sitemapindex>`,
    {
      headers: {
        "Content-Type": "application/xml; charset=utf-8",
        "Cache-Control": CACHE_CONTROL,
      },
    }
  );
}
