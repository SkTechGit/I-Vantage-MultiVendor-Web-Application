import { SITEMAP_LIMIT, getSitemapEntries } from "@/lib/sitemap";
import { sitemapResponse } from "@/lib/sitemap-xml";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const index = Number(id);
  if (!Number.isInteger(index) || index < 0) {
    return Response.json({ success: false, message: "Invalid sitemap identifier." }, { status: 400 });
  }

  try {
    const entries = await getSitemapEntries();
    const count = Math.max(1, Math.ceil(entries.length / SITEMAP_LIMIT));
    if (index >= count) {
      return Response.json({ success: false, message: "Sitemap not found." }, { status: 404 });
    }
    const start = index * SITEMAP_LIMIT;
    return sitemapResponse(entries.slice(start, start + SITEMAP_LIMIT));
  } catch {
    return Response.json({ success: false, message: "Sitemap data is temporarily unavailable." }, { status: 503 });
  }
}
