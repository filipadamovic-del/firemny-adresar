import { NextResponse, type NextRequest } from "next/server";
import { BLOCKED_UA, checkSearchEngine } from "@/lib/guard/bots";
import { getStore } from "@/lib/guard/store";
import { TRAP_PATH } from "@/lib/guard/trap";

/**
 * Ochrana proti hromadnému sťahovaniu (scrapingu):
 *  1. blokované User-Agenty (HTTP knižnice, headless prehliadače, AI/SEO crawlery)
 *  2. falošné vyhľadávače (UA „Googlebot“ bez overenia cez DNS) → 403
 *  3. pasca (honeypot) – odkaz zakázaný v robots.txt a neviditeľný pre ľudí;
 *     kto ho otvorí, je bot, ktorý ignoruje pravidlá → IP blok na 7 dní
 *  4. limity požiadaviek na IP (minúta / hodina / deň); kto prekročí denný
 *     limit stránok, je zablokovaný do konca dňa
 * Overené vyhľadávače (Google, Bing, Seznam …) idú bez limitov kvôli SEO.
 */

type Limit = { window: number; max: number };
const LIMITS: Record<string, Limit[]> = {
  page: [
    { window: 60, max: 40 },
    { window: 3600, max: 400 },
    { window: 86400, max: 1500 },
  ],
  suggest: [
    { window: 60, max: 90 },
    { window: 86400, max: 3000 },
  ],
  contact: [
    { window: 600, max: 20 },
    { window: 86400, max: 80 },
  ],
};

function clientIp(req: NextRequest): string {
  return (
    req.headers.get("cf-connecting-ip") ??
    req.headers.get("x-real-ip") ??
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    "unknown"
  );
}

function bucketFor(path: string): keyof typeof LIMITS {
  if (path.startsWith("/api/suggest")) return "suggest";
  if (path.startsWith("/api/kontakt")) return "contact";
  return "page";
}

function deny(status: 403 | 429, retryAfter?: number) {
  return new NextResponse(
    status === 429
      ? "Príliš veľa požiadaviek. Skúste to o chvíľu znova."
      : "Prístup zamietnutý. Ak ide o omyl, napíšte nám cez formulár na webe.",
    {
      status,
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Cache-Control": "no-store",
        ...(retryAfter ? { "Retry-After": String(retryAfter) } : {}),
      },
    },
  );
}

export async function middleware(req: NextRequest) {
  if (process.env.GUARD_DISABLED === "1") return NextResponse.next();

  const path = req.nextUrl.pathname;
  const ua = req.headers.get("user-agent") ?? "";
  const ip = clientIp(req);
  const store = getStore();

  try {
    if (await store.get(`block:${ip}`)) return deny(403);

    const bot = await checkSearchEngine(ip, ua, store);
    if (bot === "verified") return NextResponse.next();
    if (bot === "fake") return deny(403);

    if (path === TRAP_PATH) {
      await store.set(`block:${ip}`, "trap", 7 * 86400);
      console.warn(`[guard] pasca: ${ip} ${ua}`);
      return deny(403);
    }

    if (!ua || BLOCKED_UA.test(ua)) return deny(403);

    const bucket = bucketFor(path);
    const now = Math.floor(Date.now() / 1000);
    for (const { window, max } of LIMITS[bucket]) {
      const slot = Math.floor(now / window);
      const n = await store.incr(`rl:${bucket}:${window}:${ip}:${slot}`, window);
      if (n > max) {
        const retry = (slot + 1) * window - now;
        if (window === 86400 && bucket === "page") {
          await store.set(`block:${ip}`, "daily-limit", retry);
          console.warn(`[guard] denný limit: ${ip} ${ua}`);
        }
        return deny(429, retry);
      }
    }
  } catch (e) {
    // Výpadok úložiska nesmie zhodiť web – radšej pustiť ako blokovať ľudí
    console.error("[guard]", e);
  }
  return NextResponse.next();
}

export const config = {
  // Node runtime kvôli overeniu vyhľadávačov cez DNS
  runtime: "nodejs",
  matcher: ["/((?!_next/static|_next/image|favicon.ico|robots.txt).*)"],
};
