# 18. Mode Tycoon (utama, menggantikan loop 14 hari)

Adaptasi mekanisme idle-management (referensi Papi Kos) dengan nama, teks,
angka, dan art sendiri. Mode 14 hari lama pensiun; save v1 dimigrasi ke v2
(nama + bonus kas maks Rp5jt).

## Loop
Iklan -> calon pelanggan tetap (kartu: budget, persona, sifat, kesabaran) ->
terima ke kapasitas meja -> pendapatan langganan + walk-in terakumulasi
real-time -> Ambil Kas -> tagihan akhir bulan (tutup buku + atur harga) ->
investasi surplus -> kapasitas/kualitas/reputasi naik -> calon lebih bagus,
XP/level -> ekspansi terbuka.

## Sistem
- Waktu kontinu: 1 hari ±60 detik (x1), x3/x10, jeda. Bulan 30 hari.
- Mata uang: Kas, Kekayaan, Reputasi, XP/Level, Bintang (earned only), Energi.
- Iklan 4 kanal bertumpuk + kedatangan organik.
- Ekspansi: gudang, lantai 2, kavling, rooftop, cabang (tukang + timer hari,
  lanjut offline). Fasilitas 8 + perawatan bulanan. Karyawan 5 + gaji.
- Warung mini: 4 barang, margin, stok menipis harian, penjaga auto-restock.
- Kerja sampingan: Masak Kilat (marker) + Sortir Bahan, energi 3, cap 6/hari.
- Misi harian/mingguan, bonus login kalender, Tips pill tujuan berikutnya,
  badge merah, konten terkunci abu-abu berlabel level/harga.
- Chat pelanggan + keputusan (kas vs reputasi), sifat tersembunyi terungkap
  setelah 5 hari, kepuasan/kebersihan/keamanan/kondisi menurun, risiko curi.
- Pinjaman bank vs rentenir, sita aset setelah 3 bulan rugi + kas minus.
  Investasi deposito & emas.
- Offline: pendapatan 50% maks 8 jam, konstruksi lanjut. Save lokal v2 +
  backup + ekspor/impor.

## Angka
Semua di `src/data/balance.ts` (TYCOON). Sim 12 bulan x 3 strategi:
`npm run sim`.
