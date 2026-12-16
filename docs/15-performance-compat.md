# 15. Performa dan kompatibilitas

## Target
60 fps laptop, >= 30 fps HP kelas bawah, unduhan awal < 5 MB, interaktif < 3 detik di 4G.

## Aturan
- Jangan set state React tiap frame; pakai selector.
- Object pool untuk pelanggan dan teks melayang.
- Tanpa alokasi besar di `update()`.
- Texture atlas; audio diputar setelah interaksi pertama.
- Bersihkan timer, listener, tween saat ganti scene.

## Browser
Dua versi terakhir Chrome, Firefox, Edge; Safari iOS 16+; Chrome Android. Tanpa WebGL, Phaser jatuh ke Canvas (cek manual, tanpa efek khusus WebGL).

## Uji tahan
30 menit di 3x: heap tidak naik terus, jumlah listener stabil.
