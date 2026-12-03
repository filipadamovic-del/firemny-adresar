import { getSitemapEntries } from "@/lib/queries";

/**
 * Tajný sitemap s detailmi firiem: /sitemaps/<SITEMAP_TOKEN>.xml
 * Adresu zadáš iba do Google Search Console a Bing Webmaster Tools –
 * nie je v robots.txt ani nikde odkázaná, takže scraper ju nepozná.
 */
const BASE = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";

export async function GET(_req: Request, { params }: { params: Promise<{ file: string }> }) {
  const token = process.env.SITEMAP_TOKEN;
  const { file } = await params;
  if (!token || token.length < 16 || file !== `${token}.xml`) {
    return new Response("Not found", { status: 404 });
  }
  const rows = await getSitemapEntries();
  const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
  const body =
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
    rows
      .map((r) => `<url><loc>${esc(`${BASE}/firma/${r.slug}`)}</loc><lastmod>${new Date(r.updated_at).toISOString()}</lastmod></url>`)
      .join("\n") +
    `\n</urlset>`;
  return new Response(body, {
    headers: { "Content-Type": "application/xml; charset=utf-8", "X-Robots-Tag": "noindex", "Cache-Control": "public, s-maxage=86400" },
  });
}
