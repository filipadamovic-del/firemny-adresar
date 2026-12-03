export type Hours = Partial<Record<DayKey, [string, string][]>>;
export type DayKey = "mo" | "tu" | "we" | "th" | "fr" | "sa" | "su";

export const DAY_KEYS: DayKey[] = ["mo", "tu", "we", "th", "fr", "sa", "su"];
export const DAY_NAMES: Record<DayKey, string> = {
  mo: "Pondelok",
  tu: "Utorok",
  we: "Streda",
  th: "Štvrtok",
  fr: "Piatok",
  sa: "Sobota",
  su: "Nedeľa",
};

/** Aktuálny deň a čas v Bratislave (server môže bežať v UTC). */
export function nowInBratislava(date = new Date()): { day: DayKey; time: string } {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Bratislava",
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(date);
  const wd = parts.find((p) => p.type === "weekday")!.value.toLowerCase().slice(0, 2) as DayKey;
  const h = parts.find((p) => p.type === "hour")!.value.replace("24", "00");
  const m = parts.find((p) => p.type === "minute")!.value;
  return { day: wd, time: `${h}:${m}` };
}

export function isOpenNow(hours: Hours | null | undefined, date = new Date()): boolean | null {
  if (!hours || Object.keys(hours).length === 0) return null;
  const { day, time } = nowInBratislava(date);
  return (hours[day] ?? []).some(([a, b]) => a <= time && time < b);
}

export function formatPhone(e164: string): string {
  if (!e164.startsWith("+421")) return e164;
  const n = e164.slice(4);
  if (n.startsWith("2") && n.length === 9) return `+421 2 ${n.slice(1, 5)} ${n.slice(5)}`;
  if (n.length === 9) return `+421 ${n.slice(0, 3)} ${n.slice(3, 6)} ${n.slice(6)}`;
  return `+421 ${n}`;
}

export function displayUrl(url: string): string {
  return url.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "");
}

export function formatAddress(a: {
  street?: string | null;
  building_no?: string | null;
  postal_code?: string | null;
  municipality?: string | null;
}): string {
  const line1 = [a.street, a.building_no].filter(Boolean).join(" ");
  const line2 = [a.postal_code, a.municipality].filter(Boolean).join(" ");
  return [line1, line2].filter(Boolean).join(", ");
}

export const INSURERS: Record<string, string> = {
  vszp: "VšZP",
  dovera: "Dôvera",
  union: "Union",
};

export const KIND_LABEL: Record<string, string> = {
  company: "Firma",
  sole_trader: "Živnostník",
  healthcare: "Zdravotníctvo",
  public_body: "Verejná inštitúcia",
  nonprofit: "Nezisková organizácia",
  other: "Iné",
};

export function plural(n: number, one: string, few: string, many: string): string {
  if (n === 1) return one;
  if (n >= 2 && n <= 4) return few;
  return many;
}

export function formatCount(n: number): string {
  return new Intl.NumberFormat("sk-SK").format(n);
}

/** „+421905123456“ → „+421 905 ••• •••“ (plné číslo sa do HTML nedostane). */
export function maskPhone(e164: string): string {
  const f = formatPhone(e164);
  if (f.startsWith("+421 2 ")) return "+421 2 •••• ••••";
  return f.slice(0, 8) + " ••• •••";
}

/** „info@firma.sk“ → „i•••@firma.sk“ */
export function maskEmail(email: string): string {
  const [user, domain] = email.split("@");
  return `${user.slice(0, 1)}•••@${domain ?? ""}`;
}
