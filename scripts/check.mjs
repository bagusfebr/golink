import { readFileSync } from "node:fs";
const id = JSON.parse(readFileSync("wrangler.json", "utf8")).d1_databases[0]
  .database_id;
if (
  !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id) ||
  /^0{8}-0000-0000-0000-0{12}$/.test(id)
)
  throw Error("Jalankan npm run setup dengan ID D1 milikmu sebelum deploy.");
