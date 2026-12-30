import { useEffect, useState, useRef, FormEvent } from "react";
import {
  CircleHelp,
  ChevronDown,
  Link2,
  Globe,
  CalendarDays,
  Shuffle,
  Search,
  X,
  Copy,
  QrCode,
  Pencil,
  Power,
  Download,
  LogOut,
  Check,
  RefreshCw,
} from "lucide-react";
import { QRCodeCanvas } from "qrcode.react";
type Row = {
  slug: string;
  url: string;
  created: number;
  expiry: number | null;
  active: number;
  clicks: number;
};
const host = location.host + "/";
const short = (s: string) => location.origin + "/" + s;
const random = () =>
  Array.from(
    crypto.getRandomValues(new Uint8Array(6)),
    (x) => "abcdefghijkmnpqrstuvwxyz23456789"[x % 32],
  ).join("");
const local = (n: number) =>
  new Date(n - new Date(n).getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);
const fmt = (n: number) =>
  new Date(n).toLocaleString("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
async function request(
  data?: object,
  ownerKey = sessionStorage.getItem("golink.owner"),
) {
  let token: string;
  try {
    const key = "golink.device.v1";
    token = localStorage.getItem(key) || "";
    if (!/^[0-9a-f]{64}$/.test(token)) {
      token = Array.from(crypto.getRandomValues(new Uint8Array(32)), (n) =>
        n.toString(16).padStart(2, "0"),
      ).join("");
      localStorage.setItem(key, token);
    }
  } catch {
    throw Error(
      "Aktifkan penyimpanan situs agar kamu bisa mengelola link di browser ini.",
    );
  }
  const headers = {
    ...(ownerKey ? { Authorization: "Bearer " + ownerKey } : {}),
    "content-type": "application/json",
    "x-golink": token,
  };
  const res = await fetch("/api/links", {
    method: data ? "POST" : "GET",
    headers,
    body: data ? JSON.stringify(data) : undefined,
    cache: "no-store",
    redirect: "error",
  });
  const result: any = await res.json();
  if (!res.ok) throw Error(result.error || "Coba lagi nanti.");
  return result;
}
export default function Dashboard() {
  const owner = !!sessionStorage.getItem("golink.owner");
  const [loginError, setLoginError] = useState("");
  async function login(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const password = String(
      new FormData(e.currentTarget).get("password") || "",
    ).trim();
    if (!password) return;
    try {
      await request(undefined, password);
      sessionStorage.setItem("golink.owner", password);
      location.reload();
    } catch {
      setLoginError("Kunci tidak valid atau akses pemilik belum diaktifkan.");
    }
  }

  const [rows, setRows] = useState<Row[]>([]),
    [busy, lock] = useState(false),
    [loading, load] = useState(true),
    [fail, failure] = useState(false);
  const [url, U] = useState(""),
    [slug, S] = useState(""),
    [expiry, E] = useState(""),
    [date, D] = useState(false),
    [edit, Edit] = useState(false),
    [error, Err] = useState("");
  const [search, Q] = useState(""),
    [modal, M] = useState(""),
    [selected, Select] = useState(""),
    [notice, N] = useState(""),
    [now, Time] = useState(0);
  const dialog = useRef<HTMLDialogElement>(null),
    input = useRef<HTMLInputElement>(null),
    timer = useRef(0);
  function notify(s: string) {
    N(s);
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => N(""), 2800);
  }
  async function refresh() {
    load(true);
    try {
      setRows(await request());
      failure(false);
    } catch {
      failure(true);
    } finally {
      load(false);
    }
  }
  useEffect(() => {
    refresh();
    Time(Date.now());
    const t = setInterval(() => Time(Date.now()), 10000);
    window.addEventListener("focus", refresh);
    return () => {
      clearInterval(t);
      window.removeEventListener("focus", refresh);
    };
  }, []);
  function popup(m: string, s = "") {
    Select(s);
    M(m);
    dialog.current?.showModal();
  }
  function reset() {
    Edit(false);
    U("");
    S("");
    E("");
    D(false);
    Err("");
  }
  async function save(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    const key = slug.trim().toLowerCase() || random();
    const raw = url.trim();
    if (!raw) {
      Err("Isi URL tujuan terlebih dahulu.");
      return;
    }
    const target = /^[a-z][a-z\d+.-]*:/i.test(raw) ? raw : "https://" + raw;
    if (date && !expiry) {
      Err("Pilih waktu kedaluwarsa.");
      return;
    }
    lock(true);
    Err("");
    try {
      const row = await request({
        action: edit ? "edit" : "create",
        slug: key,
        url: target,
        expiry: date ? new Date(expiry).getTime() : null,
      });
      setRows((old) => [row, ...old.filter((x) => x.slug !== key)]);
      Q("");
      reset();
      popup(edit ? "Link diperbarui" : "Link berhasil dibuat", key);
    } catch (err) {
      Err((err as Error).message);
    } finally {
      lock(false);
    }
  }
  async function toggle(r: Row) {
    lock(true);
    try {
      const row = await request({
        action: "toggle",
        slug: r.slug,
        active: r.active ? 0 : 1,
      });
      setRows((old) => old.map((x) => (x.slug === r.slug ? row : x)));
      notify(row.active ? "Link diaktifkan" : "Link dinonaktifkan");
    } catch {
      notify("Gagal mengubah status. Coba lagi.");
    } finally {
      lock(false);
    }
  }
  async function copy(s: string) {
    try {
      await navigator.clipboard.writeText(short(s));
      notify("Link disalin");
    } catch {
      popup("Salin link secara manual", s);
    }
  }
  const filtered = rows.filter((r) =>
    (r.slug + " " + r.url).toLowerCase().includes(search.toLowerCase().trim()),
  );
  return (
    <>
      <header>
        <nav>
          <div className="brand">
            <img src="/favicon.svg" alt="" />
            Go<span>Link</span>
          </div>
          <button className="help" onClick={() => popup("Bantuan")}>
            <CircleHelp size={19} />
            Bantuan
          </button>
          {owner && (
            <details
              onBlur={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget))
                  e.currentTarget.open = false;
              }}
            >
              <summary>
                <b>B</b>
                <span>Bagus</span>
                <ChevronDown size={16} />
              </summary>
              <button
                onClick={() => {
                  sessionStorage.removeItem("golink.owner");
                  location.reload();
                }}
              >
                <LogOut size={16} />
                Keluar
              </button>
            </details>
          )}
        </nav>
      </header>
      <main>
        <section className="panel">
          <div className="banner">
            <h1>{edit ? "Edit link" : "Buat link pendek"}</h1>
            <p>
              {edit
                ? "Alamat pendek tetap sama."
                : "Tempel URL tujuan dan pilih akhiran link kamu."}
            </p>
          </div>
          <form onSubmit={save}>
            <label htmlFor="url">URL tujuan</label>
            <div className="field">
              <Globe size={20} />
              <input
                id="url"
                ref={input}
                inputMode="url"
                autoComplete="off"
                required
                placeholder="https://contoh.com/halaman-tujuan"
                value={url}
                onChange={(e) => U(e.target.value)}
              />
            </div>
            <label htmlFor="slug">Link pendek</label>
            <div className="field split">
              <span>{host}</span>
              <input
                id="slug"
                disabled={edit}
                value={slug}
                onChange={(e) => S(e.target.value.toLowerCase())}
                maxLength={64}
                autoCapitalize="none"
                autoComplete="off"
                spellCheck={false}
                placeholder="nama-link"
              />
              {!edit && (
                <button
                  type="button"
                  title="Acak akhiran"
                  aria-label="Acak akhiran"
                  onClick={() => S(random())}
                >
                  <Shuffle size={19} />
                </button>
              )}
            </div>
            {!edit && <small>Kosongkan akhiran untuk membuat kode acak.</small>}
            {error && (
              <p className="error" role="alert">
                {error}
              </p>
            )}
            <div className="controls">
              <button
                className="dates"
                type="button"
                aria-expanded={date}
                onClick={() => {
                  D(!date);
                  E("");
                }}
              >
                <CalendarDays size={18} />
                {date ? "Hapus kedaluwarsa" : "Atur kedaluwarsa"}
                {date ? <X size={15} /> : <ChevronDown size={16} />}
              </button>
              {date && (
                <input
                  aria-label="Waktu kedaluwarsa lokal"
                  type="datetime-local"
                  value={expiry}
                  required
                  onChange={(e) => E(e.target.value)}
                />
              )}
              {edit && (
                <button className="cancel" type="button" onClick={reset}>
                  Batal
                </button>
              )}
              <button className="primary" disabled={busy}>
                {edit ? <Check /> : <Link2 />}
                {busy ? "Memproses…" : edit ? "Simpan" : "Buat link"}
              </button>
            </div>
          </form>
        </section>
        <section className="panel list">
          <div className="listTop">
            <h2>Link saya</h2>
            <strong>{rows.length}</strong>
            <div className="field find">
              <Search size={18} />
              <input
                type="search"
                aria-label="Cari link"
                placeholder="Cari link..."
                value={search}
                onChange={(e) => Q(e.target.value)}
              />
            </div>
            {rows.length > 0 && (
              <button
                className="refresh"
                aria-label="Perbarui klik"
                title="Perbarui klik"
                onClick={refresh}
              >
                <RefreshCw size={17} />
              </button>
            )}
          </div>
          {!owner && (
            <p className="scope">
              Link hanya bisa dikelola dari browser ini. Jika data situs
              dihapus, akses edit ikut hilang.
            </p>
          )}
          <div className="grid titles">
            <span>Link pendek &amp; tujuan</span>
            <span>Klik</span>
            <span>Status</span>
            <span>Aksi</span>
          </div>
          {fail ? (
            <div className="empty">
              Daftar gagal dimuat.<button onClick={refresh}>Coba lagi</button>
            </div>
          ) : !filtered.length ? (
            <div className="empty">
              <img src="/folder.svg" alt="" />
              <b>
                {loading
                  ? "Memuat link…"
                  : search
                    ? "Link tidak ditemukan"
                    : "Belum ada link"}
              </b>
              {!loading &&
                (search ? (
                  <button onClick={() => Q("")}>Hapus pencarian</button>
                ) : (
                  <small>Link yang kamu buat akan muncul di sini.</small>
                ))}
            </div>
          ) : (
            filtered.map((r) => {
              const expired = r.expiry && r.expiry <= now;
              return (
                <div className="grid row" key={r.slug}>
                  <div className="info">
                    <a
                      href={"/" + r.slug}
                      target="_blank"
                      rel="noreferrer"
                      title={short(r.slug)}
                    >
                      /{r.slug}
                    </a>
                    <small title={r.url}>{r.url}</small>
                    {r.expiry && <small>Berakhir {fmt(r.expiry)}</small>}
                  </div>
                  <span className="count">
                    {r.clicks.toLocaleString("id-ID")}
                  </span>
                  <span
                    className={r.active && !expired ? "green status" : "status"}
                  >
                    {expired ? "Kedaluwarsa" : r.active ? "Aktif" : "Nonaktif"}
                  </span>
                  <div className="actions">
                    {[
                      ["Salin link", Copy, () => copy(r.slug)],
                      ["Kode QR", QrCode, () => popup("Kode QR", r.slug)],
                      [
                        "Edit link",
                        Pencil,
                        () => {
                          Edit(true);
                          U(r.url);
                          S(r.slug);
                          D(!!r.expiry);
                          E(r.expiry ? local(r.expiry) : "");
                          Err("");
                          input.current?.focus();
                          window.scrollTo({ top: 0, behavior: "smooth" });
                        },
                      ],
                      [
                        r.active ? "Nonaktifkan" : "Aktifkan",
                        Power,
                        () => toggle(r),
                      ],
                    ].map((v: any) => {
                      const Icon = v[1];
                      return (
                        <button
                          key={v[0]}
                          disabled={busy}
                          title={v[0]}
                          aria-label={v[0] + " /" + r.slug}
                          onClick={v[2]}
                        >
                          <Icon size={18} />
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })
          )}
        </section>
      </main>
      <footer>
        GoLink <span>•</span> Made by Bagus
        {!owner && (
          <>
            <span>•</span>
            <button
              onClick={() => {
                setLoginError("");
                popup("Akses pemilik");
              }}
            >
              Akses pemilik
            </button>
          </>
        )}
      </footer>
      <dialog ref={dialog} onClose={() => M("")}>
        <button
          aria-label="Tutup"
          className="close"
          onClick={() => dialog.current?.close()}
        >
          <X size={20} />
        </button>
        <h2>{modal}</h2>
        {modal === "Akses pemilik" ? (
          <form onSubmit={login}>
            <label htmlFor="key">Kunci pemilik</label>
            <div className="field">
              <input
                id="key"
                name="password"
                type="password"
                autoComplete="current-password"
                required
              />
            </div>
            {loginError && <p className="error">{loginError}</p>}
            <button className="primary">Masuk</button>
          </form>
        ) : modal === "Bantuan" ? (
          <div className="tips">
            <p>
              Tanpa login, gunakan browser yang sama untuk mengelola link. Link
              tetap dapat dibuka oleh siapa saja. Hindari mode samaran jika
              ingin mengeditnya lagi.
            </p>
            <p>
              Masukkan URL tujuan. Gunakan huruf kecil, angka, tanda hubung atau
              garis bawah untuk akhirannya. Contoh <b>/demo-2027</b>.
            </p>
            <p>
              Pilih <b>Atur kedaluwarsa</b> untuk membatasi masa aktif sesuai
              waktu perangkatmu. Tanpa tanggal, link tetap aktif sampai kamu
              menonaktifkannya.
            </p>
            <p>
              Di daftar link, gunakan ikon untuk menyalin, mengunduh QR,
              mengedit tujuan, atau mengubah status. Kode QR tetap sama saat
              tujuan diubah.
            </p>
            <p>
              Klik dihitung setiap kali link mengalihkan pengunjung, termasuk
              kunjungan berulang dan pratinjau otomatis. Tekan ikon muat ulang
              untuk melihat angka terbaru.
            </p>
          </div>
        ) : (
          selected && (
            <>
              {modal === "Kode QR" && (
                <QRCodeCanvas
                  value={short(selected)}
                  size={720}
                  marginSize={4}
                  level="M"
                  style={{ width: 225, height: 225 }}
                />
              )}
              <p className="result">{short(selected)}</p>
              <div className="modalActions">
                <button className="primary" onClick={() => copy(selected)}>
                  <Copy />
                  Salin link
                </button>
                {modal === "Kode QR" ? (
                  <button
                    onClick={() => {
                      const a = document.createElement("a");
                      a.href = dialog
                        .current!.querySelector("canvas")!
                        .toDataURL();
                      a.download = selected + ".png";
                      a.click();
                    }}
                  >
                    <Download />
                    Unduh PNG
                  </button>
                ) : (
                  <button onClick={() => M("Kode QR")}>
                    <QrCode />
                    Kode QR
                  </button>
                )}
              </div>
            </>
          )
        )}
        {notice && <p role="status">{notice}</p>}
      </dialog>
      {notice && !modal && <aside role="status">{notice}</aside>}
    </>
  );
}
