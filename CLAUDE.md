# Resto Panai Indah: instruksi untuk AI agent

Game life sim + manajemen warung Padang, browser, single-player, offline.

## Wajib sebelum ngoding
1. Baca `README.md` (peta dokumen).
2. Baca `docs/13-implementation-plan.md`, ambil SATU task yang belum selesai.
3. Baca dokumen yang dirujuk task itu.
4. Kalau spek kosong atau bertentangan: BERHENTI dan tanya. Jangan ngarang angka atau fitur.

## Perintah
- `npm run dev` | `npm run test` | `npm run lint` | `npm run typecheck` | `npm run build` | `npm run sim`

## Struktur
```
src/core/    aturan game, fungsi murni
src/data/    konten + angka balancing (JSON/TS) + skema Zod
src/store/   Zustand, satu-satunya jalur ubah state
src/scenes/  Phaser
src/ui/      React
src/save/    simpan, muat, migrasi
tests/       unit + e2e
scripts/     simulate.ts
```

## Aturan keras
- `core/` tidak boleh import React, Phaser, Zustand, DOM, `Date.now`, atau `Math.random`.
- `ui/` dan `scenes/` hanya membaca state dan memanggil action. Tidak menghitung uang atau status.
- Semua angka balancing ada di `src/data/balance.ts`. Tidak ada angka ajaib di tempat lain.
- Semua random lewat RNG ber-seed yang state-nya disimpan.
- TypeScript strict, tanpa `any`, tanpa `@ts-ignore`.
- Ubah bentuk save = naikkan `schemaVersion` + migrasi + test.
- Jangan refactor di luar scope task. Jangan hapus atau melemahkan test supaya lulus.
- Dependency baru harus disetujui dulu.

## Definition of done
typecheck, lint, test, build lulus; kriteria task terpenuhi; dokumen di-update kalau perilaku berubah.


> Mode utama sekarang: tycoon kontinu — lihat `docs/18-tycoon-design.md`. Dokumen 01-17 adalah desain mode 14 hari lama (pensiun).
