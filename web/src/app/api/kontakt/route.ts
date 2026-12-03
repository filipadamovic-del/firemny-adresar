import { NextResponse } from "next/server";
import { getContacts } from "@/lib/queries";

/**
 * Odkrytie telefónov a e-mailov po kliknutí. Kontakty nie sú v HTML stránky,
 * takže ich scraper nezíska prechádzaním stránok – musí volať toto API, ktoré
 * má prísny limit na IP (pozri middleware.ts, bucket „contact“).
 */
export async function POST(req: Request) {
  // Iba z vlastného webu (zastaví naivné skripty; limit v middleware rieši zvyšok)
  const origin = req.headers.get("origin");
  const host = req.headers.get("host");
  if (!origin || !host || new URL(origin).host !== host) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }
  let slug: unknown;
  try {
    ({ slug } = await req.json());
  } catch {
    return NextResponse.json({ error: "bad request" }, { status: 400 });
  }
  if (typeof slug !== "string" || slug.length > 200) {
    return NextResponse.json({ error: "bad request" }, { status: 400 });
  }
  const c = await getContacts(slug);
  if (!c) return NextResponse.json({ error: "not found" }, { status: 404 });
  return NextResponse.json(c, {
    headers: { "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex" },
  });
}
