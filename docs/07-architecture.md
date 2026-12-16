# 07. Stack dan arsitektur

## Stack
TypeScript strict, Vite, React, Zustand, Phaser 4 (pin `phaser@4.2.1`), Zod, Vitest, Playwright, ESLint, Prettier.
Pin versi persis di package.json dan commit lockfile. Pakai dokumentasi Phaser 4; banyak contoh di internet masih Phaser 3.

## Aliran data
```
input → action (store) → fungsi murni core(state, input) → {state baru, events}
                                                             ↓
                                   React (selector) dan Phaser (subscribe) menggambar
```
`events` (contoh `moneyChanged`, `customerLeft`) dipakai untuk toast, animasi, suara.

## Kontrak core
```ts
type Result = { state: GameState; events: GameEvent[]; error?: string };
startNewGame(name: string, seed: number): GameState
confirmShopping(s, batches: Record<MenuId, number>): Result
cookBatch(s, menu: MenuId, score: 4|12|20): Result
tickSelling(s): Result            // 1 tick
serveCustomer(s, id: string): Result
closeDay(s): Result
doActivity(s, id: ActivityId, target?: NpcId): Result
buyUpgrade(s, id: UpgradeId): Result
chooseOption(s, eventId: string, choice: number): Result
sleep(s): Result
```
Action tidak valid → state tidak berubah + `error`. Core tidak pernah throw untuk input pemain.

## Pembagian
- Phaser: adegan, sprite, minigame. React: HUD, menu, dialog.
- Komunikasi React↔Phaser hanya lewat store.
- Scene melepas semua subscription saat shutdown.
