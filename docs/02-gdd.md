# 02. Core mechanics

## Status
| Field | Rentang | Awal | Catatan |
| --- | --- | --- | --- |
| hunger | 0–100 | 80 | 100 = kenyang |
| energy | 0–100 | 100 | |
| mood | 0–100 | 70 | |
| health | 0–100 | 100 | |
| money | integer >= 0 | 1.000.000 | rupiah |
| debt | integer >= 0 | 0 | |
| reputation | 0–100 | 40 | |

Status disimpan sebagai desimal, ditampilkan dibulatkan ke bawah. Uang selalu integer. Clamp setelah SETIAP perubahan.

## Perubahan per jam game (diterapkan proporsional per menit)
| Kondisi | hunger | energy | mood | health |
| --- | --- | --- | --- | --- |
| Masak, jualan | -3 | -5 | -1 | 0 |
| Fase lain | -3 | -3 | -1 | 0 |
| Tambahan jika hunger < 20 | | | -3 | -3 |
| Tambahan jika energy < 20 | | | -2 | |

## Tidur (selalu mengakhiri hari)
energy +75, hunger -10, mood +10. health +5 jika sebelum tidur hunger > 50 dan energy > 20.

## Kualitas masakan (per batch)
`q = clamp(40 + 8*levelMasak + 0.2*mood + skorMinigame + bonus, 0, 100)`
- skorMinigame: 0–20 (tepat tengah 20, area baik 12, meleset 4).
- bonus: +10 rendang jika flag `resep_rahasia`; -10 semua menu jika Da Jon pergi.
Contoh: level 1, mood 70, skor 12 → 40+8+14+12 = 74.

## Permintaan
`pelanggan = round(30 * (0.5 + reputation/100) * faktorHari * (1 + bonusEtalase))`
faktorHari: hari 6, 7, 13 = 1.2; hari 12, 14 = 0.8; lainnya 1.0. Akhir pekan mengalahkan tanggal tua.
Dihitung sekali di awal fase jualan.
Contoh: reputasi 40, hari 1 → round(30*0.9) = 27.

## Pelayanan
Tiap pelanggan minta 1 porsi menu yang stoknya masih ada (bobot sama). Pemain harus klik dalam batas sabar (08). Stok semua habis atau lewat batas = pelanggan hilang (`lost`).

## Reputasi (dihitung saat tutup kas)
- rata-rata q porsi terjual >= 70: +2; < 50: -3; tidak ada penjualan: 0.
- lost: -floor(lost/3), maksimal -6.

## Sisa stok
Dibuang saat tutup kas. Tidak dibawa ke besok.

## Uang dan utang
- Pengeluaran sukarela (belanja, aktivitas, upgrade): tombol nonaktif jika money kurang.
- Pengeluaran wajib (gaji, gas, dirawat, pingsan, kejadian paksa): kekurangan masuk debt.
- Setiap pemasukan melunasi debt lebih dulu.

## Kondisi kritis
| Kondisi | Akibat |
| --- | --- |
| energy = 0 | Pingsan: biaya 50.000, mood -20, hari selesai |
| health = 0 | Dirawat: biaya 300.000, lewati 2 hari, health 60, energy 100, hunger 80 |
| Gulung tikar | Dua pagi berturut-turut money < 40.000 (tidak bisa belanja apa pun) |

Urutan jika bersamaan: health, lalu energy.
Pingsan/dirawat: stok hangus, biaya tetap hari itu tetap dibayar, hari yang dilewati tanpa biaya tetap. Jika melewati hari 14 → langsung ending.
