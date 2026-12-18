import { z } from 'zod'
const stat = z.number().min(0).max(100)
const candidate = z.object({
  id: z.number().int(), name: z.string(), persona: z.string(), budget: z.number().min(0),
  traits: z.array(z.string()), hidden: z.string(), patienceDays: z.number(), revealed: z.boolean(),
})
export const tycoonSchema = z.object({
  schemaVersion: z.literal(4), savedAt: z.string(), rng: z.number().int().min(0).max(0xffffffff),
  name: z.string().min(1).max(24), month: z.number().int().min(1), day: z.number().int().min(1).max(31),
  minute: z.number().min(0).max(1440), totalDays: z.number().int().min(0),
  cash: z.number(), bintang: z.number().min(0), reputation: stat, xp: z.number().min(0),
  level: z.number().int().min(1), energy: z.number().min(0).max(10), priceLevel: z.number().min(0.5).max(2),
  collectable: z.number().min(0), soldTotal: z.number().min(0),
  candidates: z.array(candidate),
  regulars: z.array(candidate.extend({ happiness: stat, daysWithUs: z.number().int().min(0) })),
  nextId: z.number().int().min(1),
  ads: z.record(z.string(), z.number().optional()),
  noti: z.array(z.object({
    id: z.string(), key: z.string(), kind: z.string(), tone: z.string(), title: z.string(),
    body: z.string(), day: z.number(), read: z.boolean(),
  })).optional(),
  built: z.array(z.string()), constructions: z.array(z.object({ id: z.string(), daysLeft: z.number() })),
  workers: z.number().int().min(1),
  branches: z.array(z.object({ id: z.string(), status: z.enum(['broken', 'building', 'open']), daysLeft: z.number() })).optional(),
  sidePlots: z.record(z.string(), z.object({ status: z.enum(['neighbour', 'building', 'open']), daysLeft: z.number() })).optional(),
  menu: z.record(z.string(), z.object({
    unlocked: z.boolean(), price: z.number().min(0), quality: stat,
    bahan: z.number().min(0), sajian: z.number().min(0),
  })),
  facilities: z.array(z.string()), staff: z.array(z.string()),
  shop: z.object({ kerupuk: z.number().int().min(0), teh: z.number().int().min(0), sambal: z.number().int().min(0), kopi: z.number().int().min(0) }),
  shopKeeper: z.boolean(),
  loans: z.object({ bank: z.number().min(0), rentenir: z.number().min(0) }),
  investments: z.object({ deposito: z.number().min(0), emas: z.number().min(0) }),
  happiness: stat, cleanliness: stat, security: stat, condition: stat,
  monthIncome: z.number().min(0),
  lastClosing: z.object({
    month: z.number().int(), income: z.number(),
    bills: z.array(z.object({ label: z.string(), amount: z.number() })),
    profit: z.number(), reputation: z.number(), wealth: z.number(), seized: z.boolean(),
  }).nullable(),
  closingPending: z.boolean(), negativeStreak: z.number().int().min(0),
  missionsClaimed: z.array(z.string()), achievements: z.array(z.string()),
  daily: z.object({ accepted: z.number(), collected: z.number(), jobs: z.number(), ads: z.number(), cooked: z.number(), demandPortions: z.number(), soldPortions: z.number() }),
  weeklyAccepted: z.number(), event: z.object({
    id: z.string(), from: z.string(), text: z.string(), a: z.string(), b: z.string(),
    cashA: z.number(), repA: z.number(), cashB: z.number(), repB: z.number(),
  }).nullable(),
  loginDays: z.array(z.string()), loginClaimed: z.number().int().min(0),
  stats: z.object({ accepted: z.number(), collectedTotal: z.number(), monthsClosed: z.number(), jobsDone: z.number(), portionsSold: z.number(), dishesUnlocked: z.number() }),
})
export const settingsSchema = z.object({ music: z.boolean(), sfx: z.boolean(), reducedMotion: z.boolean() })
export type Settings = z.infer<typeof settingsSchema>
