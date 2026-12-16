# 10. Konten dan balancing

Sumber tunggal angka. Implementasi di `src/data/balance.ts`.

## Menu (1 batch = 10 porsi, harga termasuk nasi)
| id | Nama | Modal | Harga/porsi | Masak (menit) |
| --- | --- | --- | --- | --- |
| rendang | Rendang | 130.000 | 25.000 | 120 |
| ayam_pop | Ayam pop | 90.000 | 18.000 | 60 |
| gulai_ikan | Gulai ikan | 100.000 | 19.000 | 60 |
| dendeng | Dendeng balado | 120.000 | 21.000 | 90 |
| telur_dadar | Telur dadar | 40.000 | 10.000 | 30 |
Total waktu masak 240 menit. Kompor: durasi x0.75. Da Jon pergi: durasi x1.25. Keduanya dikalikan.

## Biaya tetap harian
Gaji Da Jon 80.000 + wageBonus; gas-listrik 40.000.

## Aktivitas (semua fase kecuali belanja dan jualan, kecuali makan)
| id | Menit | Biaya | Efek | Batas/hari |
| --- | --- | --- | --- | --- |
| makan | 30 (0 saat jualan) | 10.000 | hunger +35, mood +3 | 3 |
| istirahat | 60 | 0 | energy +20 | 2 |
| ngopi | 30 | 8.000 | energy +8, mood +5 | 2 |
| mantri | 60 | 75.000 | health +30 | 1 |
| jalan_sore (malam) | 60 | 20.000 | mood +15, energy -5 | 1 |
Aktivitas tidak boleh melewati batas jam fase.

## Upgrade (dibeli di malam, sekali)
| id | Harga | Efek |
| --- | --- | --- |
| etalase | 600.000 | pelanggan +10% |
| kipas | 250.000 | reputation +1 tiap tutup kas |
| kompor | 500.000 | durasi masak x0.75 |
| kasur | 400.000 | energy tidur +15 |

## Retune setelah sim (task 11, 2026-12-16)
Ambang kas ending diturunkan 2.200.000 → 1.350.000 (di `balance.ts`, tabel di 03 disesuaikan).
Alasan: strategi wajar rata-rata kas bersih akhir ±Rp1,19jt; ambang lama membuat
98,8% run wajar berakhir Warung Hangat. Setelah retune sebaran wajar terbagi
antara Warung Hangat dan Jaya Bareng (tidak ada ending > 70%).
