import { BASE_URL, SITEMAP_LIMIT, getSitemapEntries } from "@/lib/sitemap";
import { sitemapIndexResponse } from "@/lib/sitemap-xml";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const entries = await getSitemapEntries();
    const count = Math.max(1, Math.ceil(entries.length / SITEMAP_LIMIT));
    return sitemapIndexResponse(count, BASE_URL);
  } catch {
    return Response.json({ success: false, message: "Sitemap data is temporarily unavailable." }, { status: 503 });
  }
}
