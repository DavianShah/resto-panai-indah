# 03. Progression dan relasi

## Skill (level 1–5)
XP ke level berikut = 100 * level sekarang. Kelebihan XP terbawa.
| Skill | XP | Efek |
| --- | --- | --- |
| masak | +20 per batch | lihat rumus q di 02 |
| dagang | +15 tiap 10 porsi terjual (kumulatif) | harga belanja -3% per level di atas 1, dibulatkan ke 500 |
| ngobrol | +15 per obrolan | +1 kedekatan per level di atas 1 |

## Gelar karier (dicek tiap pagi, tidak bisa turun)
| Gelar | Syarat |
| --- | --- |
| Anak Bawang | awal |
| Juru Kas | hari >= 4, reputation >= 45 |
| Pengelola | hari >= 8, reputation >= 55, masak >= 2, sudah Juru Kas |
| Penerus | hari >= 12, reputation >= 65, amak >= 60, sudah Pengelola |
Gelar hanya status cerita, tanpa bonus angka.

## Relasi (0–100)
Awal: amak 50, uni 30, dajon 40. Hanya di fase malam.
| Aksi | Efek | Biaya | Batas |
| --- | --- | --- | --- |
| Ngobrol | +4 (+ bonus skill) | 30 menit | 1x/hari/orang |
| Bantu | +8 | 30 menit, energy -10 | 1x/hari/orang |
| Hadiah | +6 | 30.000 | 1x/hari/orang |

## Efek ambang
- amak >= 60: membuka adegan `amak_resep` (11).
- uni >= 60: energy saat jualan -3/jam (bukan -5).
- dajon < 25 pada pagi hari >= 7: Da Jon pergi permanen. Gaji berhenti, q -10, waktu masak +25%.

## Ending (dicek setelah malam hari 14)
`bersih = money - debt`, `rata = (amak + uni + dajon) / 3`
| Ending | bersih | rata |
| --- | --- | --- |
| Jaya Bareng | >= 1.350.000 | >= 60 |
| Juragan Sepi | >= 1.350.000 | < 60 |
| Warung Hangat | < 1.350.000 | >= 60 |
| Bertahan | < 1.350.000 | < 60 |
Gulung Tikar bisa terjadi kapan saja (02).

## Achievement
| ID | Syarat |
| --- | --- |
| rendang_pertama | masak rendang 1x |
| ludes | stok habis terjual dan lost = 0 dalam sehari |
| anak_berbakti | amak >= 80 |
| akur | uni >= 80 |
| juragan | money >= 3.000.000 |
| tukang_ngutangin | terima 2 kejadian bon dalam satu run |
