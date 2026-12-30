type Env = { DB: D1Database; ASSETS: Fetcher; OWNER_KEY?: string };
export default {
  async fetch(req: Request, env: Env) {
    const path = new URL(req.url).pathname;
    if (path === "/api/links") {
      if (req.method === "GET") return GET(req, env);
      if (req.method === "POST") return POST(req, env);
      return new Response(null, { status: 405 });
    }
    if (!["GET", "HEAD"].includes(req.method))
      return new Response(null, { status: 405 });
    const match = path.match(/^\/([A-Za-z0-9_-]{1,64})\/?$/);
    if (match) return redirectLink(env, match[1], req.method === "GET");
    return env.ASSETS.fetch(req);
  },
};
const fields = "slug,url,active,expiry,clicks,created";
function reply(body: unknown, status = 200) {
  return Response.json(body, {
    status,
    headers: {
      "Cache-Control": "private, no-store",
      Vary: "Authorization, X-GoLink",
    },
  });
}
async function digest(value: string) {
  const bytes = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(value),
  );
  return Array.from(new Uint8Array(bytes), (n) =>
    n.toString(16).padStart(2, "0"),
  ).join("");
}
async function scope(req: Request, env: Env) {
  const token = req.headers.get("x-golink");
  if (
    !token ||
    !/^[a-f0-9]{64}$/.test(token) ||
    req.headers.get("sec-fetch-site") === "cross-site"
  )
    return null;
  const auth = req.headers.get("Authorization");
  const owner =
    !!auth &&
    !!env.OWNER_KEY &&
    env.OWNER_KEY.length >= 32 &&
    (await digest(auth)) === (await digest("Bearer " + env.OWNER_KEY));
  if (auth && !owner) return null;
  const id = await digest(token);
  return {
    id,
    owner,
    where: owner ? "(browser IS NULL OR browser=?)" : "browser=?",
  };
}
export async function GET(req: Request, env: Env) {
  const s = await scope(req, env);
  if (!s) return reply({ error: "Muat ulang halaman GoLink." }, 403);
  const list = await env
    .DB!.prepare(
      "SELECT " +
        fields +
        " FROM links WHERE " +
        s.where +
        " ORDER BY created DESC",
    )
    .bind(s.id)
    .all();
  return reply(list.results);
}
export async function POST(req: Request, env: Env) {
  const s = await scope(req, env);
  if (!s || !req.headers.get("content-type")?.startsWith("application/json"))
    return reply({ error: "Muat ulang halaman GoLink." }, 403);
  if (Number(req.headers.get("content-length")) > 32768)
    return reply({ error: "URL terlalu panjang." }, 413);
  const data: any = await req.json().catch(() => null);
  const { slug, url, active, expiry, action } = data || {};
  if (
    typeof slug !== "string" ||
    !/^[a-z0-9_-]{1,64}$/.test(slug) ||
    ["api", "cdn-cgi", "assets", "admin", "_headers", "_redirects"].includes(
      slug,
    )
  )
    return reply(
      { error: "Pilih akhiran lain. Gunakan 1–64 huruf, angka, - atau _." },
      400,
    );
  const db = env.DB!;
  const match = " WHERE slug=? AND " + s.where + " RETURNING " + fields;
  if (action === "toggle" && [0, 1].includes(active)) {
    const r = await db
      .prepare("UPDATE links SET active=?" + match)
      .bind(active, slug, s.id)
      .first();
    return r ? reply(r) : reply({ error: "Link tidak ditemukan." }, 404);
  }
  let target;
  try {
    if (typeof url !== "string" || url.length > 8192) throw Error();
    target = new URL(url);
    const host = target.hostname.replace(/\.$/, "");
    if (
      !["https:", "http:"].includes(target.protocol) ||
      target.username ||
      target.password ||
      !host.includes(".") ||
      [new URL(req.url).hostname].includes(host) ||
      /(^|\.)(localhost|local|internal)$|^(0|127|10|169\.254|192\.168|172\.(1[6-9]|2[0-9]|3[01]))\./.test(
        host,
      )
    )
      throw Error();
  } catch {
    return reply(
      {
        error: "Masukkan URL tujuan http atau https yang valid di luar GoLink.",
      },
      400,
    );
  }
  if (
    expiry !== null &&
    (!Number.isSafeInteger(expiry) ||
      expiry <= Date.now() ||
      expiry > 8640000000000000)
  )
    return reply({ error: "Pilih waktu kedaluwarsa yang akan datang." }, 400);
  if (action === "edit") {
    const r = await db
      .prepare("UPDATE links SET url=?,expiry=?" + match)
      .bind(target.href, expiry, slug, s.id)
      .first();
    return r ? reply(r) : reply({ error: "Link tidak ditemukan." }, 404);
  }
  if (action !== "create")
    return reply({ error: "Permintaan tidak valid." }, 400);
  if (!s.owner) {
    const hour = Math.floor(Date.now() / 3600000);
    const bucket = await digest(
      hour + ":" + (req.headers.get("cf-connecting-ip") || s.id),
    );
    const [, limit] = await db.batch([
      db.prepare('DELETE FROM limits WHERE "window"<?').bind(hour),
      db
        .prepare(
          'INSERT INTO limits(bucket,"window",count) VALUES(?,?,1) ON CONFLICT(bucket) DO UPDATE SET count=count+1 WHERE count<50 RETURNING count',
        )
        .bind(bucket, hour),
    ]);
    if (!limit.results.length)
      return reply(
        {
          error:
            "Batas pembuatan link tercapai. Coba lagi pada jam berikutnya.",
        },
        429,
      );
  }
  const row = await db
    .prepare(
      "INSERT INTO links(slug,url,created,expiry,browser) VALUES(?,?,?,?,?) ON CONFLICT(slug) DO NOTHING RETURNING " +
        fields,
    )
    .bind(slug, target.href, Date.now(), expiry, s.owner ? null : s.id)
    .first();
  return row
    ? reply(row)
    : reply(
        { error: "Akhiran sudah dipakai. Coba nama lain atau klik ikon acak." },
        409,
      );
}

async function redirectLink(env: Env, path: string, count: boolean) {
  const slug = path.toLowerCase();
  const headers = {
    "Cache-Control": "private, no-store",
    "X-Robots-Tag": "noindex, nofollow",
    "Referrer-Policy": "no-referrer",
  };
  const valid = "WHERE slug=? AND active=1 AND (expiry IS NULL OR expiry>?)";
  const query = count
    ? "UPDATE links SET clicks=clicks+1 " + valid + " RETURNING url"
    : "SELECT url FROM links " + valid;
  const link = /^[a-z0-9_-]{1,64}$/.test(slug)
    ? await env
        .DB!.prepare(query)
        .bind(slug, Date.now())
        .first<{ url: string }>()
    : null;
  if (link)
    return new Response(null, {
      status: 302,
      headers: { ...headers, location: link.url },
    });
  return new Response(
    '<!doctype html><html lang="id"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>GoLink | Link tidak tersedia</title><body style="background:#f4f8ff;color:#132e53;font:16px system-ui;text-align:center;padding:22vh 20px"><b style="color:#1459dc">GoLink</b><h1>Link tidak tersedia</h1>Periksa alamatnya atau minta link baru kepada pengirim.</body></html>',
    {
      status: 404,
      headers: { ...headers, "content-type": "text/html;charset=utf-8" },
    },
  );
}
