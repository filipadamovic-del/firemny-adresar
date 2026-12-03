import postgres from "postgres";

declare global {
  var __sql: ReturnType<typeof postgres> | undefined;
}

function create() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("Chýba DATABASE_URL – pozri web/.env.example");
  return postgres(url, {
    max: 5,
    idle_timeout: 20,
    // Supabase transaction pooler (port 6543) nepodporuje prepared statements
    prepare: !url.includes(":6543"),
  });
}

// V dev režime Next.js reloaduje moduly – pool držíme v globáli.
export const sql = globalThis.__sql ?? create();
if (process.env.NODE_ENV !== "production") globalThis.__sql = sql;
