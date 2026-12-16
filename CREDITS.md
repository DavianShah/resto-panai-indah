# Credits

- Semua sprite, latar, ikon, dan potret di `public/assets/` dibuat programatik
  (pixel art digenerate oleh `scripts/generate-assets.py`, satu palet bersama)
  khusus untuk proyek ini. Tidak ada aset pihak ketiga.
- Audio disintesis langsung di browser (WebAudio, `src/ui/audio.ts`):
  BGM pentatonik siang/malam dan SFX coin/plate/fry/click/fail/unlock.
  Tidak ada file audio pihak ketiga.
- Font judul "Pixelify Sans" dimuat dari Google Fonts (lisensi OFL) dengan
  fallback system-ui bila offline.
- Diorama isometrik digambar prosedural di Phaser (`src/scenes/iso.ts`,
  `src/scenes/warung-scene.ts`): bangunan cutaway, jalan, motor, orang kecil,
  label. Tidak ada aset pihak ketiga; gaya terinspirasi referensi UI tycoon
  isometrik dari Tanaka, semua bentuk digambar sendiri.
