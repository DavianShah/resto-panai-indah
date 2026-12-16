# 11. Kejadian dan dialog

## Aturan
- Peluang 60% per hari, maksimal 1, id yang sama tidak muncul dalam 3 hari.
- Waktu muncul sesuai kolom "Fase" (di awal fase; untuk jualan di menit ke-180).
- Diundi di pagi hari dengan RNG. Hari 1, 5 tanpa kejadian acak.
- Pilihan berbayar sukarela nonaktif jika uang kurang; selalu ada satu pilihan yang bisa diambil.
- Id kejadian hari ini disimpan di `today.eventId`.
- Jika syarat tidak terpenuhi saat waktunya muncul (mis. `bon` tapi stok kosong), kejadian batal tanpa pengganti.

## Kejadian
| id | Fase | Pilihan A | Pilihan B |
| --- | --- | --- | --- |
| cabai_naik | belanja | Beli: modal hari ini +20% | Kurangi sambal: reputation -4 |
| bon | jualan | Kasih: porsi 1 keluar, 25.000 dibayar 3 hari lagi (80%), reputation +2, bonCount+1 | Tolak: reputation -2 |
| demam (health < 70) | masak | Paksa: health -20 | Istirahat: health +20, langsung ke malam tanpa jualan, stok hangus |
| kiriman_mamak | malam | Simpan: money +300.000, uni -5 | Bagi: money +150.000, uni +8 |
| gaji_dajon (Da Jon ada) | malam | Setuju: wageBonus +20.000, dajon +12 | Tolak: dajon -15 |
| katering | masak | Ambil: money +400.000, energy -30 | Tolak: reputation -1 |
| etalase_pecah | masak | Ganti: money -150.000 (sukarela) | Tunda: reputation -5 |
| review_viral | malam | Minta maaf: reputation -2 | Debat: 50% +4, 50% -8 |
| uni_bagian | malam | Kasih: money -200.000 (sukarela), uni +15 | Tolak: uni -15 |
| preman | jualan | Kasih: money -50.000 (wajib) | Lapor RT: mood -10, reputation +3 |

## Adegan cerita (tetap, bukan acak)
### amak_resep (malam, amak >= 60, sekali)
Amak: "Amak mau ajarin randang. Kau kuat begadang sedikit?"
- "Kuat, Mak." → energy -20, amak +8, flag resep_rahasia
- "Besok aja, Mak." → amak -6 (muncul lagi besok malam jika masih >= 60)

### uni_protes (malam hari 5)
Uni: "Dari dulu aku yang bantu Amak. Kenapa kau yang pegang?"
- "Kita pegang bareng, Ni." → uni +12
- "Kasih aku waktu buat buktiin." → uni +2
- "Itu keputusan Apak." → uni -12

### dajon_tawaran (malam hari 6, Da Jon ada)
Da Jon: "Rumah makan seberang nawarin gaji lebih, Da."
- "Bertahanlah, gaji kunaikkan." → wageBonus +20.000, dajon +15
- "Aku belum sanggup, tapi aku butuh Uda." → dajon +3
- "Silakan kalau mau pergi." → dajon -20

Adegan cerita didahulukan; jika ada adegan malam, kejadian acak malam dibatalkan.
