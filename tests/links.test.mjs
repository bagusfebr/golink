import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync, readdirSync } from "node:fs";
import { build } from "esbuild";
import { randomBytes } from "node:crypto";

const output = await build({
  entryPoints: ["src/worker.ts"],
  write: false,
  bundle: true,
  format: "esm",
});
const worker = (
  await import(
    "data:text/javascript;base64," +
      Buffer.from(output.outputFiles[0].contents).toString("base64")
  )
).default;
const db = new DatabaseSync(":memory:");
for (const file of readdirSync("migrations")
  .filter((f) => f.endsWith(".sql"))
  .sort())
  db.exec(readFileSync("migrations/" + file, "utf8"));
const env = {
  OWNER_KEY: randomBytes(32).toString("hex"),
  DB: {
    prepare(sql) {
      const p = db.prepare(sql);
      return {
        bind(...args) {
          return {
            all: () => ({ results: p.all(...args) }),
            first: () => p.get(...args),
          };
        },
      };
    },
    batch: async (stmts) => stmts.map((s) => s.all()),
  },
};
const origin = "https://go.example.org";
const make = (path, opts = {}) =>
  worker.fetch(new Request(origin + path, opts), env);
const send = async (key, data, status = 200, auth = "") => {
  const headers = {
    "x-golink": key.repeat(64),
    "content-type": "application/json",
  };
  if (auth) headers.authorization = "Bearer " + auth;
  const res = await make("/api/links", {
    method: data ? "POST" : "GET",
    headers,
    body: JSON.stringify(data),
  });
  assert.equal(res.status, status);
  return res.json();
};
const link = {
  slug: "sample",
  url: "https://example.com/test?from=id#form",
  expiry: null,
  action: "create",
};
test("Custom slug, redirect, HEAD, clicks and edits", async () => {
  await send("a", link);
  await send("b", link, 409);
  assert.equal((await make("/sample", { method: "HEAD" })).status, 302);
  const res = await make("/SAMPLE");
  assert.equal(res.status, 302);
  assert.equal(res.headers.get("location"), link.url);
  assert.equal((await send("a"))[0].clicks, 1);
  await send("a", { ...link, action: "edit", url: "https://example.org/" });
  assert.equal(
    (await make("/sample")).headers.get("location"),
    "https://example.org/",
  );
});
test("Browser isolation and deactivation", async () => {
  assert.deepEqual(await send("b"), []);
  await send("b", { ...link, action: "edit" }, 404);
  await send("b", { ...link, action: "toggle", active: 0 }, 404);
  await send("a", { ...link, action: "toggle", active: 0 });
  assert.equal((await make("/sample")).status, 404);
});
test("Expired, invalid URLs and same host", async () => {
  for (const url of [
    "javascript:alert(1)",
    origin + "/loop",
    "http://127.0.0.1/",
  ])
    await send("c", { ...link, url }, 400);
  await send("c", { ...link, expiry: Date.now() - 5 }, 400);
  db.exec(
    "INSERT INTO links(slug,url,created,expiry,browser) VALUES('old','https://example.org',123,124,'old')",
  );
  assert.equal((await make("/old")).status, 404);
});
test("Optional owner access across two devices", async () => {
  await send("d", undefined, 403, "incorrect");
  await send("d", { ...link, slug: "owner" }, 200, env.OWNER_KEY);
  assert.deepEqual(await send("d"), []);
  assert.equal(
    (await send("e", undefined, 200, env.OWNER_KEY))[0].slug,
    "owner",
  );
  await send("e", { ...link, slug: "owner", action: "edit" }, 404);
});
test("Hourly quota", async () => {
  for (let i = 0; i < 50; i++) await send("f", { ...link, slug: "test" + i });
  await send("f", { ...link, slug: "test50" }, 429);
});
