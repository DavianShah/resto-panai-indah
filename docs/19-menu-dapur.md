# 19. Menu & Dapur (tycoon mode)

10 menu Padang. Mulai: Telur Dadar + Ayam Pop. Buka menu lain dengan
level + reputasi + biaya resep (lihat `TYCOON.menu.dishes` di
`src/data/balance.ts` — satu-satunya sumber angka).

Loop: beli bahan (paket 20/50/100, diskon grosir 0/5/10%) -> masak batch
20 porsi (35 dengan Dapur Besar) lewat minigame marker -> sajian di etalase
terjual ke walk-in tiap tick -> kas terkumpul. Sajian basi 18%/hari, bahan
3%/hari. Maks 4 batch/hari (+2 Dapur Besar, +2 Juru Masak); juru masak juga
auto-masak tiap pagi dan menaikkan lantai kualitas.

Harga per menu diatur pemain (0,6x–1,8x harga dasar, langkah Rp500).
Elastisitas permintaan asimetris: harga naik menekan pembeli, calon
pelanggan, kepuasan, dan reputasi; harga turun menarik volume tapi margin
tipis. Indeks harga menu menggantikan priceLevel abstrak lama (tutup buku
tetap bisa naik/turun semua harga 5%).

Kualitas per menu dari skor minigame, kesulitan menu, juru masak, dan
dapur; meluruh ke lantai kualitas tiap hari. Kualitas rata-rata +
variasi menu + stok kosong menggerakkan target reputasi harian, budget
calon pelanggan, kepuasan pelanggan tetap, dan pemasukan cabang.

Save schema v3: field `menu` per dish {unlocked, price, quality, bahan,
sajian}. Save v2 dimigrasi otomatis (harga dish diskalakan priceLevel lama),
save v1 tetap jadi tycoon baru + bonus.

Sim (`npm run sim`, 12 bulan x 30 run, bot masak maks 3 batch manual/hari):
murah x0,8 -> Lv8, kekayaan Rp118jt, 16.122 porsi; wajar x1 -> Lv7,
Rp207jt, 14.597 porsi; premium x1,35 -> Lv6, Rp98jt, 7.858 porsi.
Harga wajar paling kaya, murah menang level/volume, premium tetap hidup —
tidak ada strategi ekstrem yang dominan mutlak.

## Minigame masak per menu

Tiap menu punya minigame sendiri (skor 4–20 masuk rumus kualitas yang
sama): Telur Dadar balik timing, Ayam Pop katup uap, Es Teh tuang tahan-lepas,
Rendang aduk melingkar, Gulai Ikan seimbang bumbu (slider), Teh Talua kocok
bergantian, Dendeng geprek ritme, Ayam Bakar angkat dari arang, Soto Padang
hafalan urutan bahan, Gulai Tunjang tahan-rebus zona empuk. Mouse, sentuh,
dan keyboard; Esc/Batal tidak memakai bahan. Kesulitan menu menaikkan
kecepatan dan menyempitkan zona; reduced-motion melambatkan dan melebarkan.
