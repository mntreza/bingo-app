# Prediction Bingo

Aplikasi web statis untuk membuat kartu **bingo prediksi** saat menonton livestream, video, atau acara. Tidak perlu backend atau login.

## Fitur

- Edit kartu: judul, ukuran grid `3×3` / `4×4` / `5×5`, Piala Emas di kotak tengah, edit per kotak, dan tempel prediksi massal
- Mode Main: tandai kotak, deteksi BINGO (baris, kolom, diagonal), reset tanda
- Acak posisi prediksi
- Bagikan lewat tautan terkompresi dan unduh PNG
- Simpan papan ke kode 8 karakter, bagikan tautan `/?board=CODE`, dan muat ulang dari perangkat lain
- Seret kotak prediksi untuk menyusun ulang; Piala Emas di tengah tetap terkunci
- Mode terang default untuk pengguna baru, plus mode gelap; preferensi tema tersimpan
- Progres tersimpan di `localStorage`

Kartu lama yang memakai kotak tengah `FREE` tetap kompatibel: kotak itu ditampilkan sebagai Piala Emas.

## Pengembangan

```bash
npm install
npm run dev
```

## Build

```bash
npm run build
```

Hasil build ada di folder `dist/`.

## Deploy ke Cloudflare

Proyek ini siap untuk **Cloudflare Workers Static Assets** dan **Cloudflare Pages**.

### Workers Static Assets

```bash
npm run build
npx wrangler deploy
```

Konfigurasi ada di `wrangler.jsonc` (`assets.directory` mengarah ke `./dist`).

### Cloudflare Pages

- Build command: `npm run build`
- Output directory: `dist`

File `public/_redirects` menjaga fallback SPA jika dipasang di Pages.

Pages Functions di `functions/api/boards.ts` dan `functions/api/boards/[code].ts` menyimpan snapshot papan di D1 (`DB` → `bingo-boards`). Skema ada di `migrations/0001_create_boards.sql`.

Untuk mencoba API secara lokal:

```bash
npm run build
npx wrangler d1 execute bingo-boards --local --file migrations/0001_create_boards.sql
npx wrangler pages dev dist
```
