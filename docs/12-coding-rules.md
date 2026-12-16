# 12. Gaya kode

- File kebab-case; komponen dan tipe PascalCase; variabel camelCase; id konten snake_case.
- Named export, tanpa default export (kecuali config).
- Fungsi core tidak memutasi input.
- Satu file maksimal sekitar 200 baris.
- Teks UI di `src/data/strings.ts`, tidak ditulis di komponen.
- Format uang hanya lewat `formatRupiah()`.
- Commit: `feat|fix|test|docs(scope): ringkasan`, satu task satu commit.
- Setiap fungsi core punya test normal, batas, dan input tidak valid.
