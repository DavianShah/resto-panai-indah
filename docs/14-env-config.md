# 14. Konfigurasi

MVP tanpa `.env`, backend, login, atau analitik.

- Node versi LTS, dikunci di `.nvmrc`.
- Scripts: dev, test (vitest run), lint, typecheck (tsc --noEmit), build (tsc --noEmit && vite build), sim.
- `vite.config.ts`: `base: '/'` (GitHub Pages: `'/nama-repo/'`).
- `?debug=1` hanya di dev (`import.meta.env.DEV`): lompat hari, set uang, set seed.
- Kalau nanti ada layanan luar: variabel `VITE_*` terbaca publik, jangan taruh secret. Sertakan `.env.example`, `.env` masuk `.gitignore`.
