import { readFileSync, writeFileSync } from "node:fs";
import { createInterface } from "node:readline/promises";
const config = JSON.parse(readFileSync("wrangler.json", "utf8"));
const rl = createInterface({ input: process.stdin, output: process.stdout });
const id = (
  process.argv[2] ||
  (await rl.question("Database ID dari Cloudflare D1 (golink-db): "))
).trim();
rl.close();
if (
  !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id) ||
  /^0{8}-0000-0000-0000-0{12}$/.test(id)
)
  throw Error("ID D1 tidak valid.");
config.d1_databases[0].database_id = id;
writeFileSync("wrangler.json", JSON.stringify(config, null, 2) + "\n");
console.log(
  "ID D1 tersimpan di wrangler.json. Sertakan perubahan ini dalam commit.",
);
