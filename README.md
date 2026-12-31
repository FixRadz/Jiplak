# Jiplak

Alat AR drawing di browser. Web statis tanpa proses build: HTML, CSS, dan JavaScript biasa.

## Pasang di Cloudflare Pages

1. Dashboard Cloudflare > Workers & Pages > Create > Pages > Connect to Git, lalu pilih repo ini.
2. Framework preset: None. Build command: kosongkan. Build output directory: `/`.
3. Setelah deploy selesai, buka Custom domains dan tambahkan subdomain, misalnya `jiplak.fixzradz.my.id`.

Kamera hanya jalan lewat https. Cloudflare sudah mengaturnya otomatis.

## Isi

| File | Fungsi |
|---|---|
| `index.html` | Beranda, koleksi, dan layar gambar |
| `app.js` | Koleksi, kamera, sentuhan, grid, dan panel |
| `engine.js` | Garis, arsiran, hapus putih, dan perspektif |
| `samples.js` | Gambar contoh |
| `geist.woff2` | Font Geist (lisensi di `geist-LICENSE.txt`) |
| `_headers` | Izin kamera dan cache untuk Cloudflare |

Foto disimpan di IndexedDB dan pengaturan di localStorage pada perangkat pengguna. Tidak ada server.

Coba di komputer: `python3 -m http.server`, lalu buka `http://localhost:8000`.
