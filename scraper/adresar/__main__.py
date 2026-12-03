"""CLI: python -m adresar <príkaz>

  seed                      naplní kategórie a mestské časti
  import-rpo [voľby]        import firiem a živnostníkov z RPO (Bratislava)
  import-pzs [voľby]        import poskytovateľov zdravotnej starostlivosti
  enrich [--limit N]        Scrapling: kontakty z webov subjektov
  discover [--limit N]      Scrapling: nájdi web podľa názvu (overí sa cez IČO)
  refresh                   prepočíta počty pre filtre a SEO stránky
"""

from __future__ import annotations

import argparse
import logging
import sys

from . import db


def main(argv: list[str] | None = None) -> None:
    ap = argparse.ArgumentParser(prog="adresar", description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("-v", "--verbose", action="store_true")
    sub = ap.add_subparsers(dest="cmd", required=True)

    sub.add_parser("seed")
    sub.add_parser("refresh")

    rpo = sub.add_parser("import-rpo", help="Register právnických osôb")
    rpo.add_argument("--file", action="append", default=[],
                     help="lokálny JSON/JSON.gz dávkový súbor RPO (dá sa zadať viackrát)")
    rpo.add_argument("--download", action="store_true", help="stiahni aktuálne dávkové súbory RPO")
    rpo.add_argument("--limit", type=int, default=None)
    rpo.add_argument("--sample-days", type=int, default=None,
                     help="iba posledných N denných súborov (rýchla ukážka na vývoj)")

    pzs = sub.add_parser("import-pzs", help="Register poskytovateľov zdravotnej starostlivosti")
    pzs.add_argument("--file", action="append", default=[], help="lokálny CSV/XLSX/JSON súbor")
    pzs.add_argument("--download", action="store_true")
    pzs.add_argument("--limit", type=int, default=None)

    for name in ("enrich", "discover"):
        p = sub.add_parser(name)
        p.add_argument("--limit", type=int, default=200)
        p.add_argument("--workers", type=int, default=8)
        p.add_argument("--kind", choices=["company", "sole_trader", "healthcare"], default=None)

    args = ap.parse_args(argv)
    logging.basicConfig(level=logging.DEBUG if args.verbose else logging.INFO,
                        format="%(asctime)s %(levelname)s %(name)s: %(message)s")
    if not args.verbose:
        # Scrapling loguje každý neexistujúci kandidátny web ako ERROR – to je pri discover bežné
        logging.getLogger("scrapling").setLevel(logging.CRITICAL)

    conn = db.connect()
    try:
        if args.cmd == "seed":
            db.seed(conn)
            print("Kategórie a mestské časti sú v DB.")
        elif args.cmd == "refresh":
            db.refresh_counts(conn)
            print("Počty prepočítané.")
        elif args.cmd == "import-rpo":
            from .importers import rpo
            stats = rpo.run(conn, files=args.file, download=args.download or bool(args.sample_days),
                           limit=args.limit, sample_days=args.sample_days)
            db.refresh_counts(conn)
            print(stats)
        elif args.cmd == "import-pzs":
            from .importers import pzs
            stats = pzs.run(conn, files=args.file, download=args.download, limit=args.limit)
            db.refresh_counts(conn)
            print(stats)
        elif args.cmd in ("enrich", "discover"):
            from .enrich import website
            stats = website.run(conn, mode=args.cmd, limit=args.limit, workers=args.workers, kind=args.kind)
            db.refresh_counts(conn)
            print(stats)
    finally:
        conn.close()


if __name__ == "__main__":
    sys.exit(main())
