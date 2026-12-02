#!/usr/bin/env bash
# Lokálne spustenie: databáza (Docker) + ukážka reálnych dát + web na http://localhost:3000
#
#   ./scripts/dev.sh            prvé spustenie aj ďalšie (import sa robí len raz)
#   ./scripts/dev.sh --reimport znova stiahne a naimportuje dáta
#   ./scripts/dev.sh --reset    zmaže lokálnu databázu a začne odznova
#
# Potrebuješ: Docker Desktop, Node.js 20+, Python 3.11+
set -euo pipefail
cd "$(dirname "$0")/.."
ROOT=$(pwd)

need() { command -v "$1" >/dev/null || { echo "Chýba $1 – nainštaluj ho a spusti znova."; exit 1; }; }
need docker; need node; need npm
PY=$(command -v python3 || command -v python || true)
[ -n "$PY" ] || { echo "Chýba Python 3.11+"; exit 1; }

if [ "${1:-}" = "--reset" ]; then
  docker compose down -v
fi

echo "▸ Spúšťam databázu…"
docker compose up -d --wait db

ADMIN_URL=postgresql://postgres:postgres@localhost:54329/adresar
WEB_URL=postgresql://adresar_web_app:dev@localhost:54329/adresar

echo "▸ Pripravujem Python prostredie…"
[ -d scraper/.venv ] || "$PY" -m venv scraper/.venv
VPY="$ROOT/scraper/.venv/bin/python"
[ -x "$VPY" ] || VPY="$ROOT/scraper/.venv/Scripts/python.exe"   # Windows (Git Bash)
"$VPY" -m pip install -q --upgrade pip
"$VPY" -m pip install -q -e "scraper[dev]"

COUNT=$(docker compose exec -T db psql -U postgres -d adresar -tAc "select count(*) from subjects")
if [ "$COUNT" = "0" ] || [ "${1:-}" = "--reimport" ]; then
  echo "▸ Importujem dáta (kategórie, lekári z ÚDZS, firmy z posledných 30 dní RPO)…"
  (cd scraper && DATABASE_URL=$ADMIN_URL "$VPY" -m adresar seed \
     && DATABASE_URL=$ADMIN_URL "$VPY" -m adresar import-pzs --download \
     && DATABASE_URL=$ADMIN_URL "$VPY" -m adresar import-rpo --sample-days 30)
  echo "  Celú Bratislavu (~1 GB, desiatky minút) naimportuješ:"
  echo "  cd scraper && DATABASE_URL=$ADMIN_URL .venv/bin/python -m adresar import-rpo --download"
else
  echo "▸ Databáza už má $COUNT subjektov – import preskakujem (--reimport ho vynúti)."
fi

echo "▸ Pripravujem web…"
cd web
[ -f .env.local ] || cat > .env.local <<ENV
DATABASE_URL=$WEB_URL
NEXT_PUBLIC_SITE_URL=http://localhost:3000
# lokálne vypnutá ochrana proti botom (limity by prekážali pri vývoji)
GUARD_DISABLED=1
ENV
[ -d node_modules ] || npm install
echo "▸ Web beží na http://localhost:3000  (zastavíš Ctrl+C)"
exec npm run dev
