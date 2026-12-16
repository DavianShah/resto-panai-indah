# 06. Alur dan edge cases

## Alur
1. Judul: Main Baru / Lanjut (hanya jika ada save valid) / Import / Pengaturan.
2. Main Baru: nama 1–16 karakter (trim; kosong = "Buyung"). Jika ada save, konfirmasi.
3. Intro (bisa dilewati).
4. Pagi: cek kondisi (urutan di 08).
5. Belanja → Masak → Jualan → Tutup Kas → Malam → Tidur → pagi berikutnya.
6. Setelah malam hari 14: Ending → Judul.

## Edge cases
| Kasus | Perilaku wajib |
| --- | --- |
| Total belanja > money | Konfirmasi nonaktif |
| Belanja 0 batch | Boleh, dengan konfirmasi "Hari ini nggak jualan?" |
| Waktu masak > sisa fase | Batch tidak bisa dipilih |
| Stok kosong saat jualan | Tombol "Tutup lebih awal" |
| Klik ganda | Action idempotent: validasi ulang di store |
| Tab tersembunyi | Auto-pause, tidak ada catch-up |
| Reload saat jualan/minigame | Kembali ke awal fase dengan RNG yang sama |
| Pingsan saat dialog | Selesaikan efek dialog, baru pingsan |
| Save rusak | Coba backup; jika gagal, tawarkan Main Baru dan unduh file mentah |
| Save versi lebih baru | Tolak, jangan timpa |
| localStorage penuh/diblokir | Banner "Progres nggak tersimpan", game tetap jalan, tawarkan export |
| Dua tab | Tab yang menerima event `storage` di-pause dan minta reload |
| Minigame ditinggal | Otomatis skor 4 setelah 5 detik |
