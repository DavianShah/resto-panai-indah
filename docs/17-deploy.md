# 17. Deploy

## Sebelum rilis
typecheck, lint, test, build, checklist 16, CREDITS.md lengkap, tombol debug tidak ikut.

## Vercel
1. Push ke GitHub.
2. Import repo, preset Vite, build `npm run build`, output `dist`.
3. Cek preview di HP, lalu merge ke main.
4. Domain: Settings → Domains, pasang record DNS sesuai petunjuk.

## Alternatif
Netlify (pengaturan sama). GitHub Pages: set `base`, deploy `dist` lewat GitHub Actions.

## Rollback dan save
Rollback ke deployment sebelumnya. Jangan rilis versi yang menurunkan schemaVersion. Save terikat domain: minta pemain export sebelum pindah domain.

## Status 2026-12-16
Kode selesai lokal (task 1-14). Deploy publik terblokir satu langkah:
repo GitHub `resto-panai-indah` belum ada dan Muse GitHub App tidak bisa
membuat repo baru (403). Langkah Tanaka:
1. Buat repo publik `resto-panai-indah` di GitHub (tanpa README).
2. Pilih repo itu untuk Muse GitHub App (Settings → Applications).
3. Bilang "push resto" — petot push `main`, lalu import ke Vercel
   (preset Vite, build `npm run build`, output `dist`; `vercel.json` sudah siap).
Build produksi terverifikasi lokal: `npm run build` hijau, dist 1,8 MB,
playtest headless dari build produksi lolos satu hari penuh.
