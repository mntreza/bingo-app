# Prediction Bingo Maker

Aplikasi web statis untuk membuat kartu **bingo prediksi** saat menonton livestream, video, atau acara. Tidak perlu backend atau login.

## Fitur

- Edit kartu: judul, ukuran grid `3×3` / `4×4` / `5×5`, kotak tengah `FREE`, edit per kotak, dan tempel prediksi massal
- Mode Main: tandai kotak, deteksi BINGO (baris, kolom, diagonal), reset tanda
- Acak posisi prediksi
- Bagikan lewat tautan terkompresi dan unduh PNG
- Mode gelap default, plus mode terang
- Progres tersimpan di `localStorage`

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
