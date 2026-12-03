import type { Category, District } from "./queries";

/** Nadpis a popis SEO stránky kategória × mestská časť. */
export function categoryCopy(cat: Category, district: District | null, total: number) {
  const plural = cat.name_plural ?? cat.name;
  const where = district ? `Bratislava – ${district.name}` : "Bratislava";
  const title = `${plural} – ${where}`;
  const what = total > 0 ? `${total} ${plural.toLowerCase()}` : plural;
  const description = `${what} v lokalite ${where}: adresy, telefóny, weby${
    cat.kind === "zdravotnictvo" ? ", ordinačné hodiny a zdravotné poisťovne" : " a otváracie hodiny"
  }.`;
  return { title, description };
}
