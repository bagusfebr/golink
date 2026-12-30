# GoLink

Pemendek link publik buatan Bagus. Pengunjung bisa memilih akhiran, menyalin link, mengunduh QR PNG, mengatur masa aktif, mengubah tujuan dan mengecek jumlah klik tanpa akun ChatGPT.

**Alur yang disarankan** — Simpan kode di GitHub, jalankan aplikasi di Cloudflare Workers, dan simpan link di Cloudflare D1. Domain yang dipakai untuk membuka halaman otomatis dipakai juga di link dan QR baru.

## 1. Coba di laptop

Ekstrak ZIP. Buka PowerShell atau terminal di folder yang berisi `package.json`. Gunakan Node.js 24 dan Git.

```sh
npm ci
npm test
npm run dev
```

Buka http://localhost:8787. Tekan Ctrl+C untuk berhenti. Data lokal terpisah dari produksi. Ulangi perintah terakhir setelah mengedit antarmuka. Jangan membagikan link localhost.

## 2. Siapkan database dan terbitkan

Gunakan akun Cloudflare tujuan. Perintah ini membuat satu database bernama `golink-db` di wilayah Asia Pasifik. Jika sudah punya database tersebut, lewati pembuatan dan ambil ID-nya dari dashboard D1.

```sh
npx wrangler login
npx wrangler d1 create golink-db --location apac --update-config=false
npm run setup
npm run deploy
```

Saat setup, masukkan **Database ID** dari langkah sebelumnya. Skrip memperbarui `wrangler.json`. ID ini adalah pengenal database. Simpan token API dan kunci privat di luar repo.

Deploy menjalankan build, memeriksa ID, menerapkan migrasi D1 yang tertunda, lalu menerbitkan Worker. Ikuti konfirmasi Wrangler. Pastikan URL hasil deploy menampilkan form. Bila nama Worker `golink` sudah dipakai di akun tersebut, ganti kolom `name` di `wrangler.json` sebelum deploy agar proyek lain aman.

## 3. Push ke GitHub

Buat repo kosong bernama `golink` di GitHub. Gunakan repo privat jika kode hanya untuk tim. Ganti USERNAME di bawah. Jika memakai GitHub Desktop, tambahkan folder hasil ekstrak dan publikasikan sebagai repo.

```sh
git init -b main
git add .
git status
git commit -m "Initial GoLink release"
git remote add origin https://github.com/USERNAME/golink.git
git push -u origin main
```

Pastikan `.github/workflows/check.yml`, `.gitignore`, `wrangler.json`, `migrations`, dan `package-lock.json` ikut terunggah. Jangan unggah ZIP sebagai satu file ke repo. GitHub Pages hanya menyajikan file statis sehingga API, database dan pengalihan GoLink memerlukan Worker.

## 4. Aktifkan deploy otomatis

Di Cloudflare buka **Workers & Pages → golink → Settings → Builds** dan hubungkan repo GitHub. Izinkan akses hanya ke repo GoLink.

| Pengaturan | Nilai |
| --- | --- |
| Nama Worker | Sama dengan kolom `name` di `wrangler.json` |
| Cabang produksi | `main` |
| Root | Folder yang berisi `package.json` |
| Build command | `npm test` |
| Deploy command | `npm run deploy` |
| Versi Node | 24 |

Berikan proses deploy akses menerbitkan Worker dan menerapkan migrasi D1 pada akun tujuan. Matikan deploy untuk cabang nonproduksi jika memakai database yang sama. GitHub Actions menjalankan pemeriksaan tanpa rahasia produksi. Cloudflare menjalankan deploy. Jika izin migrasi otomatis belum disiapkan, pakai `npm run deploy` dari laptop setelah menarik versi terbaru.

Untuk revisi, gunakan branch dan pull request. Tinjau perubahan serta hasil pemeriksaan, lalu merge ke `main`. Pakai commit baru untuk membatalkan perubahan. Pertahankan riwayat migrasi lama dan tambahkan file SQL baru untuk perubahan skema.

## 5. Pasang domain

Aktifkan domain di Cloudflare dan gunakan nama host yang belum dipakai layanan lain. Di **Workers & Pages → golink → Settings → Domains & Routes** pilih **Add → Custom Domain**. Masukkan domain atau subdomain yang kamu miliki. Tunggu HTTPS aktif, lalu buka domain tersebut untuk membuat link. Gunakan satu alamat utama sejak awal.

Uji dengan tujuan `https://example.com/?asal=tes`. Buka link pendek dari jendela samaran, periksa tujuan, kembali ke browser pembuat dan perbarui klik. Coba ubah tujuan, pindai ulang QR yang sama, lalu nonaktifkan link uji.

## Data dan akses

- Database baru mulai kosong. ZIP ini tidak menyalin riwayat, akses browser, atau akun dari versi ChatGPT Sites. Pertahankan situs lama untuk link yang sudah tersebar. Domain baru tidak mengubah isi QR yang sudah dicetak.
- Pengunjung mengelola link dari profil browser dan domain tempat link dibuat. Menghapus data situs atau menutup sesi samaran menghilangkan akses edit. Orang lain dengan profil browser yang sama juga bisa mengelolanya.
- Untuk link bisnis lintas perangkat, aktifkan **Akses pemilik** sebelum membuatnya. Buat kunci acak minimal 32 karakter ASCII di pengelola kata sandi. Jalankan `npx wrangler secret put OWNER_KEY`, tempel kunci saat diminta, lalu buka menu Akses pemilik di footer. Akses berlaku di tab tersebut hingga keluar atau sesi berakhir. Hanya link yang dibuat dalam mode pemilik yang tersinkron antarbrowser lewat kunci ini. Simpan kunci di luar Git. Tanpa kunci, form publik tetap berfungsi.
- Batas publik 50 percobaan pembuatan per jam per alamat IP, atau per browser jika IP tidak tersedia. Jaringan kantor bisa berbagi kuota. Setiap pengalihan GET yang sukses dihitung, termasuk bot pratinjau. HEAD tidak dihitung.
- Link publik dapat disalahgunakan. Sebelum promosi luas, pantau tujuan di D1, siapkan kontak pelaporan dan pertimbangkan aturan pembatasan akses tambahan di Cloudflare. Untuk menghentikan link bermasalah, cek akhiran di tabel `links` lalu set `active` ke 0. Untuk pemblokiran permanen, blokir path tersebut di Cloudflare karena pembuat link dapat mengaktifkan ulang link miliknya.

## Referensi

- [Cloudflare Workers Builds](https://developers.cloudflare.com/workers/ci-cd/builds/)
- [Perintah Wrangler D1](https://developers.cloudflare.com/workers/wrangler/commands/d1/)
- [Custom Domains](https://developers.cloudflare.com/workers/configuration/routing/custom-domains/)
