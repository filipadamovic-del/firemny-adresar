import Link from "next/link";

export default function NotFound() {
  return (
    <div className="mx-auto max-w-xl px-4 py-20 text-center">
      <h1 className="text-2xl font-bold">Stránku sme nenašli</h1>
      <p className="mt-2 text-muted">Záznam mohol byť odstránený alebo sa zmenila adresa.</p>
      <Link href="/" className="mt-6 inline-block rounded-lg bg-brand-600 px-5 py-2.5 font-medium text-white hover:bg-brand-700">
        Späť na vyhľadávanie
      </Link>
    </div>
  );
}
