# 05. Aset

Semua file di `public/assets/`, nama kebab-case. MVP boleh pakai kotak warna sampai task 12.

## Visual
| File | Ukuran | Frame | Prompt/sumber |
| --- | --- | --- | --- |
| chr-player.png, chr-amak.png, chr-uni.png, chr-dajon.png | 32x32 | 4 arah x 4 | "pixel art 32x32 walk cycle, Indonesian [karakter], transparent" |
| chr-customer-1..5.png | 32x32 | 4x4 | idem, variasi pelanggan |
| bg-warung.png, bg-pasar.png | 640x360 | 1 | "top-down pixel art Padang eatery / morning market" |
| icon-rendang, -ayam-pop, -gulai-ikan, -dendeng, -telur-dadar .png | 32x32 | 1 | "pixel icon [menu] on small plate" |
| icon-hunger, -energy, -mood, -health, -money, -reputation .png | 16x16 | 1 | gambar sendiri / kenney.nl |
| portrait-{amak,uni,dajon}-{neutral,happy,upset}.png | 96x96 | 1 | "pixel art portrait, [ekspresi]" |

## Audio (OGG + MP3)
| File | Isi |
| --- | --- |
| bgm-day | loop 60–90 dtk, nuansa saluang/talempong |
| bgm-night | loop pelan |
| sfx-coin, sfx-plate, sfx-fry, sfx-click, sfx-fail, sfx-unlock | jsfxr / freesound.org |

## Aturan
- Catat sumber dan lisensi tiap file di `CREDITS.md`. Tanpa lisensi jelas = jangan dipakai.
- Satu palet untuk semua sprite.
- Aset gagal dimuat → placeholder, game tetap jalan.
