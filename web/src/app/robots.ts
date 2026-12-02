import type { MetadataRoute } from "next";
import { BLOCKED_CRAWLERS } from "@/lib/guard/bots";
import { TRAP_PATH } from "@/lib/guard/trap";

const BASE = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      // AI a SEO crawlery, ktoré zbierajú obsah – slušné to rešpektujú, ostatné blokuje middleware
      { userAgent: BLOCKED_CRAWLERS, disallow: "/" },
      // TRAP_PATH je pasca: kto ju napriek zákazu otvorí, je zablokovaný
      { userAgent: "*", allow: "/", disallow: ["/api/", "/hladat", "/nahlasit", TRAP_PATH] },
    ],
    // Pri nastavenom SITEMAP_TOKEN sa zoznam všetkých firiem nezverejňuje tu,
    // ale iba v Google Search Console / Bing Webmaster Tools (pozri app/sitemaps).
    sitemap: `${BASE}/sitemap.xml`,
  };
}
