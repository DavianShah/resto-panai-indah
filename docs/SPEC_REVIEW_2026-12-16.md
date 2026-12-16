# Resto Panai Indah — spec review (petot, 2026-12-16)

Read all 17 docs + CLAUDE.md. Overall: unusually complete. Formulas have worked
examples, edge cases are enumerated, single-source-of-numbers rule is clear.
Phaser 4.2.1 exists on npm (latest 4.3.0); pinning 4.2.1 as specced is fine.

## A. Decisions needed from Tanaka (blockers by task)

1. **Minigame mechanic** (blocks task 6/12): only scores 4/12/20 are specced.
   Proposal: horizontal bar, marker sweeps left-right, stop in green centre =
   20, yellow = 12, else 4. Speed scales with menu cook time (rendang slower
   marker? or faster = harder). Space/click to stop (already in 04).
2. **Intro + event dialogue text** (blocks task 6/9): story scenes have lines;
   intro and 10 random events have only effects. Proposal: petot drafts all
   Indonesian text in `strings.ts`, Tanaka approves/edits. Voice: Minang-flavoured
   Indonesian like the existing scenes ("randang", "Uda", "Uni").
3. **Repo + deploy** (blocks task 1 push): new GitHub repo name? Proposal
   `warung-amak`, Vercel import like WARUNG 24. Tanaka creates/selects repo for
   Muse GitHub App write access.
4. **Assets** (task 13): generate pixel sprites/portraits with image tools, or
   CC0 packs (Kenney)? Proposal: generated, one palette, CREDITS.md notes AI
   generation. BGM: synthesized loop (WebAudio) vs licensed file.

## B. Ambiguities to resolve in docs before the task that hits them

5. **Multiple batches, same menu** (task 4/5): `stock` is an array; serving
   picks which batch's quality? Proposal: FIFO (oldest batch first).
6. **Customer menu choice when it sells out** (task 5): customer requests a
   stocked menu at arrival; if it sells out while queueing, do they switch menu
   or leave angry? Proposal: they accept any menu (click serves best-stocked),
   simpler and kinder; lost only on patience/stock-empty.
7. **Bon portion** (task 9): which menu/quality leaves stock? Proposal: FIFO
   first portion. Repayment 80% decided by RNG at due date or at grant?
   Proposal: at due date, seeded.
8. **Debt repayment timing** (task 5): "setiap pemasukan melunasi debt" — per
   portion sold during jualan, or lump at tutup kas? Proposal: per income event
   in core (serve/katering/kiriman), consistent everywhere.
9. **Activities in tutup kas phase** (task 8): 10 says activities allowed in all
   phases except belanja/jualan; tutup kas is a summary screen 17.00-18.00.
   Proposal: no activities in tutup; malam only (+ makan anywhere).
10. **Relation actions vs activity clock** (task 8): ngobrol/bantu/hadiah cost
    30 min each, malam is 240 min; can player stack 3 NPC x 3 actions = 270 min?
    Proposal: actions that would pass 22.00 are disabled with reason text.
11. **Reload mid-jualan** (task 7): "kembali ke awal fase dengan RNG yang sama"
    — today.sold/lost/income and stock must roll back to phase-start snapshot.
    Proposal: save at phase start is the snapshot; reload restores it exactly,
    queue regenerated from seed. Same for minigame reload (batch not yet cooked,
    ingredients already paid at belanja — no double charge).
12. **Event draw vs conditions** (task 9): drawn in morning; `demam` needs
    health<70, `bon` needs stock. If condition fails at trigger time, event
    cancels with no replacement (already specced for bon; apply to all).
13. **Upgrade purchase time** (task 10): malam only; does it consume minutes?
    Proposal: 0 minutes, confirm dialog only.
14. **Achievement `ludes`** (task 10): stock exactly 0 at tutup AND lost=0 AND
    sold>0 (avoid 0-batch day counting).
15. **Career check timing vs Da Jon leaving** (task 8): morning order already
    specced; Penerus needs amak>=60 — fine.
16. **Name input** (task 6): default "Buyung"; max 16 chars; used in dialogue
    via {name} placeholder in strings.

## C. Balance sanity (rough, task 11 sim will verify)

- Day 1: 27 customers. Cook window 240 min. Best margin/min: telur dadar
  (profit 60k/batch, 30 min) then ayam pop (90k, 60 min). Realistic day:
  ~30 portions cooked, ~25 sold, gross profit ~150-200k, minus fixed 120k
  = +30-80k/day early. Ending Jaya needs +1.2jt/14d = ~86k/day net plus
  relation average >=60 — challenging but plausible; upgrades/events swing it.
- Reputation spiral risk: lost customers -1 rep per 3; cooking too little
  punishes twice (lost sales + rep). Sim strategies must include under-cooking.
- Hunger: -3/hr over ~18h awake = -54/day; makan +35 x up to 3. Sleep -10.
  Player must eat ~2x/day (20k) — a real daily cost, good.
- Energy: masak+jualan 11h at -5 = -55, other phases -3; sleep +75 (+15 kasur).
  Tight but survivable; uni>=60 relief matters.

## D. Risks

- Phaser 4 docs/examples are thin vs Phaser 3; keep Phaser surface minimal
  (sprites, tweens, input) as planned, all logic in core.
- 200-line file cap + strict core purity = more files; fine.
- Playwright e2e from task 1 may slow early tasks; proposal: unit tests from
  task 2, e2e smoke only from task 6 (playable loop).
