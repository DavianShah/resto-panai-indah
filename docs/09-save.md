# 09. Data dan save

```ts
type MenuId = 'rendang'|'ayam_pop'|'gulai_ikan'|'dendeng'|'telur_dadar';
type NpcId = 'amak'|'uni'|'dajon';
type UpgradeId = 'etalase'|'kipas'|'kompor'|'kasur';
type SkillId = 'masak'|'dagang'|'ngobrol';

type GameState = {
  schemaVersion: 1;
  savedAt: string;                 // diisi lapisan save, bukan core
  rng: number;
  day: number; minute: number;     // minute sejak 00.00
  phase: 'belanja'|'masak'|'jualan'|'tutup'|'malam'|'ending';
  player: { name: string; hunger: number; energy: number; mood: number; health: number };
  money: number; debt: number; reputation: number;
  stock: { menu: MenuId; portions: number; quality: number }[];
  upgrades: UpgradeId[];
  skills: Record<SkillId, { level: number; xp: number }>;
  relations: Record<NpcId, number>;
  daJonLeft: boolean; wageBonus: number;
  career: 0|1|2|3;
  today: { sold: number; lost: number; qualitySum: number; income: number; spent: number; used: string[]; eventId: string|null; eventDone: boolean };
  soldTotal: number; bonCount: number; brokeStreak: number;
  receivables: { dueDay: number; amount: number }[];
  eventHistory: { id: string; day: number }[];
  flags: string[]; achievements: string[];
  ending: string | null;
};
```
Antrean pelanggan adalah state sementara, tidak disimpan.
Pengaturan (music, sfx, reducedMotion) disimpan terpisah di `warung.settings`.

## Penyimpanan
- Kunci: `warung.save` dan `warung.save.backup`.
- Simpan di awal tiap fase (bukan di tengah jualan).
- Sebelum menimpa, salin save valid lama ke backup.
- Export: unduh JSON. Import: maksimal 100 KB, parse, validasi Zod termasuk rentang, baru ganti.
- Migrasi: `migrations[n]` mengubah versi n → n+1, tiap migrasi punya fixture test.
