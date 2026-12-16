# 13. Rencana implementasi

Kerjakan berurutan. Jangan mulai task berikutnya sebelum "Selesai jika" terpenuhi.

| # | Task | Rujukan | Selesai jika |
| --- | --- | --- | --- |
| [x] 1 | Setup proyek, script, CI | 07, 14 | typecheck, lint, test, build hijau |
| [x] 2 | Tipe, balance.ts, RNG, clamp | 09, 10 | test RNG deterministik |
| [x] 3 | Status, waktu, tidur, kondisi kritis | 02, 08 | test semua batas |
| [x] 4 | Belanja, masak | 02, 10 | contoh rumus cocok |
| [x] 5 | Jualan dan tutup kas | 02, 08 | simulasi 1 hari deterministik |
| [x] 6 | UI teks untuk loop 1 hari | 04, 06 | bisa dimainkan tanpa Phaser |
| [x] 7 | Save, backup, export/import | 09, 06 | round-trip dan file rusak lulus |
| [x] 8 | Aktivitas, relasi, skill, karier | 03, 10 | test ambang |
| [x] 9 | Kejadian dan adegan | 11 | tiap pilihan punya test |
| [x] 10 | Ending, achievement, upgrade | 03, 10 | semua ending tercapai lewat test |
| [x] 11 | `npm run sim`: 1000 run x 3 strategi | 10 | laporan sebaran ending; tidak ada ending > 70% di strategi wajar |
| [x] 12 | Phaser: adegan, minigame | 04, 07 | logika core tidak berubah |
| [x] 13 | Aset, audio, mobile | 04, 05 | lolos layar 360 px |
| [x] 14 | QA penuh, performa | 15, 16 | checklist hijau |
| [ ] 15 | Deploy | 17 | link publik jalan |

Balancing setelah task 11: ubah hanya balance.ts dan file 10, lalu jalankan ulang sim.
