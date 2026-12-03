import { lookup, reverse } from "node:dns/promises";
import type { GuardStore } from "./store";

/**
 * Vyhľadávače, ktoré chceme púšťať bez limitov (kvôli SEO). Identitu overujeme
 * reverzným + dopredným DNS (postup, ktorý odporúča Google aj Bing) – samotný
 * User-Agent sa dá ľahko sfalšovať.
 */
const SEARCH_ENGINES: { ua: RegExp; hosts: RegExp }[] = [
  { ua: /Googlebot|Google-InspectionTool|GoogleOther|Storebot-Google|AdsBot-Google/i, hosts: /\.(googlebot|google)\.com$/ },
  { ua: /bingbot|BingPreview/i, hosts: /\.search\.msn\.com$/ },
  { ua: /Applebot/i, hosts: /\.applebot\.apple\.com$/ },
  { ua: /DuckDuckBot/i, hosts: /\.duckduckgo\.com$/ },
  { ua: /SeznamBot/i, hosts: /\.seznam\.cz$/ },
  { ua: /YandexBot/i, hosts: /\.yandex\.(ru|com|net)$/ },
];

/** Knižnice a crawlery, ktoré na webe nechceme (žiadny človek nimi nebrowsuje). */
export const BLOCKED_UA =
  /python-requests|python-urllib|aiohttp|httpx|scrapy|scrapling|curl\/|wget|go-http-client|java\/|okhttp|node-fetch|undici|axios|libwww|httpclient|apache-httpclient|guzzle|headlesschrome|phantomjs|puppeteer|playwright|selenium|GPTBot|ChatGPT-User|OAI-SearchBot|CCBot|Bytespider|ClaudeBot|Claude-Web|anthropic-ai|PerplexityBot|Amazonbot|Applebot-Extended|Google-Extended|meta-externalagent|FacebookBot|Diffbot|ImagesiftBot|Omgili|AhrefsBot|SemrushBot|MJ12bot|DotBot|PetalBot|DataForSeoBot|BLEXBot|serpstatbot|SeekportBot|Barkrowler|ZoominfoBot/i;

/** Názvy pre robots.txt (aby slušné AI/SEO crawlery vedeli, že sú nevítané). */
export const BLOCKED_CRAWLERS = [
  "GPTBot", "ChatGPT-User", "OAI-SearchBot", "CCBot", "Bytespider", "ClaudeBot", "anthropic-ai",
  "PerplexityBot", "Amazonbot", "Applebot-Extended", "Google-Extended", "meta-externalagent",
  "Diffbot", "AhrefsBot", "SemrushBot", "MJ12bot", "DotBot", "PetalBot", "DataForSeoBot", "BLEXBot",
];

export type BotVerdict = "verified" | "fake" | "none";

export async function checkSearchEngine(ip: string, ua: string, store: GuardStore): Promise<BotVerdict> {
  const engine = SEARCH_ENGINES.find((e) => e.ua.test(ua));
  if (!engine) return "none";
  const cacheKey = `bot:${ip}`;
  const cached = await store.get(cacheKey);
  if (cached) return cached as BotVerdict;
  let verdict: BotVerdict = "fake";
  try {
    const names = await reverse(ip);
    const host = names.find((n) => engine.hosts.test(n));
    if (host) {
      const addrs = await lookup(host, { all: true });
      if (addrs.some((a) => a.address === ip)) verdict = "verified";
    }
  } catch {
    verdict = "fake";
  }
  await store.set(cacheKey, verdict, 24 * 3600);
  return verdict;
}
