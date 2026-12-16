# 08. Waktu dan loop

## Model
Hanya **jualan** yang real-time. Fase lain berbasis aksi: tiap aksi menghabiskan menit game, lalu status diperbarui (02) sebesar menit itu.

| Fase | Jam | Perilaku |
| --- | --- | --- |
| Belanja | 04.00–06.00 | Konfirmasi → lompat ke 06.00 |
| Masak | 06.00–10.00 | Tiap batch memakan durasi menu; "Selesai" → lompat ke 10.00 |
| Jualan | 10.00–17.00 | Real-time |
| Tutup kas | 17.00–18.00 | Ringkasan → 18.00 |
| Malam | 18.00–22.00 | Aksi memakan menit; "Tidur" → sisa waktu dilewati lalu tidur |

Lompatan waktu tetap menerapkan perubahan status.

## Tick jualan
1 tick = 1 detik nyata di 1x = 4 menit game. 420 menit = 105 tick. 2x/3x mengalikan laju tick, bukan ukuran tick.
Kedatangan: pelanggan ke-i (mulai 0) datang di menit `floor(i*390/N)` setelah 10.00. Sabar 30 menit game. Maksimal 5 antre; antre penuh = lost.
Jika tutup lebih awal, sisa waktu dilompati dan sisa pelanggan dihitung lost.

## Loop
Akumulator delta, maksimal 5 tick per frame, sisanya dibuang. Pause: dialog, menu, tab tersembunyi.

## Urutan pagi
1. day += 1. 2. Da Jon pergi? 3. Cek gulung tikar (`brokeStreak`). 4. Gelar karier. 5. Reset batas harian. 6. Auto-save.

## Urutan tutup kas
1. Buang stok. 2. Bayar biaya tetap. 3. Reputasi. 4. XP dagang. 5. Bayaran bon jatuh tempo. 6. Achievement. 7. Auto-save.

## Kalender
Hari 1 = Senin. Total 14 hari. Usia tidak berubah.
