# 04. UI/UX

## Layar
Judul, Intro, Belanja, Masak, Jualan, Tutup Kas, Malam, Ending, Pengaturan, Pause.

## Layout desktop (>= 900 px)
- Atas: hari, jam, kas, utang (jika > 0), reputasi, pause, 1x/2x/3x.
- Tengah: kanvas 640x360, diskalakan menjaga rasio.
- Kiri bawah: bar hunger, energy, mood, health (ikon + angka).
- Kanan: relasi dan skill.
- Bawah: tombol aksi sesuai fase.

## Mobile (< 900 px)
Kanvas di atas, status 2x2, tombol aksi menempel di bawah (min 44 px, hormati safe area), relasi/skill di drawer. Portrait didukung.

## Komponen dan status
| Komponen | Aturan |
| --- | --- |
| Tombol nonaktif | Tampilkan alasan teks ("Kas kurang 20.000") |
| Bar < 20 | Ikon peringatan + teks "Kritis" |
| Konfirmasi | Beli upgrade, tidur, mulai baru, import |
| Toast | Perubahan status/uang, 2 detik, maksimal 3 |
| Dialog | Waktu berhenti, pilihan bernomor |

## Kontrol
Mouse/sentuh untuk semua. Keyboard: 1–5 pilih piring/pilihan, Spasi stop minigame, P/Esc pause.

## Gaya
Pixel art 2D top-down, tile 32x32, skala integer jika memungkinkan, `image-rendering: pixelated`. Font: "Pixelify Sans" (judul), system-ui (teks).

## Warna
| Token | Hex | Dipakai |
| --- | --- | --- |
| --merah | #A8261D | aksi utama (teks krem) |
| --emas | #E5A823 | sorotan, uang (teks hitam) |
| --hitam | #231A16 | teks |
| --krem | #F6EBD3 | latar |
| --hijau | #4F7A35 | sukses (teks krem) |

## Animasi
Jalan 4 frame, asap masak, angka uang melayang 600 ms, bar 200 ms. `reducedMotion` mematikan semuanya.
