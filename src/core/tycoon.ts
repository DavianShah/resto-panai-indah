import type { Noti } from './notifications'
import { TYCOON, type AdId, type BranchId, type DishId, type ExpansionId, type FacilityId, type GoodId, type SidePlotId, type StaffId } from '../data/balance'
import { clamp, nextRandom } from './rng'

export interface Candidate { id: number; name: string; persona: string; budget: number; traits: string[]; hidden: string; patienceDays: number; revealed: boolean }
export interface Regular extends Candidate { happiness: number; daysWithUs: number }
export interface Construction { id: ExpansionId; daysLeft: number }
export interface BranchState { id: BranchId; status: 'broken' | 'building' | 'open'; daysLeft: number }
export type SidePlotStatus = 'neighbour' | 'building' | 'open'
export interface SidePlotState { status: SidePlotStatus; daysLeft: number }
export const SIDE_PLOT_IDS = Object.keys(TYCOON.sidePlots) as SidePlotId[]
export const defaultSidePlots = (): Record<SidePlotId, SidePlotState> => ({
  rumahUni: { status: 'neighbour', daysLeft: 0 },
  kosPutra: { status: 'neighbour', daysLeft: 0 },
})
export const branchDef = (id: BranchId) => TYCOON.branches.find((b) => b.id === id)!
export const defaultBranches = (): BranchState[] => TYCOON.branches.map((b) => ({ id: b.id, status: 'broken' as const, daysLeft: 0 }))
export interface DishState { unlocked: boolean; price: number; quality: number; bahan: number; sajian: number }
export const DISH_IDS = Object.keys(TYCOON.menu.dishes) as DishId[]
export function defaultMenu(priceScale = 1): Record<DishId, DishState> {
  const menu = {} as Record<DishId, DishState>
  for (const id of DISH_IDS) {
    const d = TYCOON.menu.dishes[id]
    const start = id === 'telur_dadar' || id === 'ayam_pop'
    menu[id] = {
      unlocked: start,
      price: Math.round(d.price * priceScale / 500) * 500,
      quality: start ? 65 : 50,
      bahan: id === 'telur_dadar' ? 60 : id === 'ayam_pop' ? 40 : 0,
      sajian: id === 'telur_dadar' ? 30 : id === 'ayam_pop' ? 20 : 0,
    }
  }
  return menu
}
export interface MenuMetrics {
  avgQuality: number; variety: number; priceIndex: number; demandFactor: number
  availablePortions: number; bahanPortions: number; stockout: boolean
}
export function menuMetrics(s: TycoonState): MenuMetrics {
  const unlocked = DISH_IDS.filter((id) => s.menu[id]?.unlocked)
  const wsum = unlocked.reduce((a, id) => a + TYCOON.menu.dishes[id].popularity, 0) || 1
  const avgQuality = unlocked.reduce((a, id) => a + (s.menu[id]?.quality ?? 0) * TYCOON.menu.dishes[id].popularity, 0) / wsum
  const priceIndex = unlocked.reduce((a, id) => a + ((s.menu[id]?.price ?? TYCOON.menu.dishes[id].price) / TYCOON.menu.dishes[id].price) * TYCOON.menu.dishes[id].popularity, 0) / wsum
  const availablePortions = unlocked.reduce((a, id) => a + (s.menu[id]?.sajian ?? 0), 0)
  const bahanPortions = unlocked.reduce((a, id) => a + (s.menu[id]?.bahan ?? 0), 0)
  return {
    avgQuality, variety: unlocked.length, priceIndex,
    demandFactor: Math.pow(1 / Math.max(0.3, priceIndex), priceIndex < 1 ? TYCOON.menu.elasticity * 1.35 : TYCOON.menu.elasticity),
    availablePortions, bahanPortions, stockout: availablePortions < 1,
  }
}
export function qualityFloor(s: TycoonState): number {
  return TYCOON.menu.qualityFloor
    + (s.staff.includes('juruMasak') ? TYCOON.menu.juruMasakFloorBonus : 0)
    + (s.facilities.includes('dapur') ? TYCOON.menu.dapurFloorBonus : 0)
}
export interface Closing { month: number; income: number; bills: { label: string; amount: number }[]; profit: number; reputation: number; wealth: number; seized: boolean }
export interface ChatEvent { id: string; from: string; text: string; a: string; b: string; cashA: number; repA: number; cashB: number; repB: number }
export interface TycoonState {
  schemaVersion: 4; savedAt: string; rng: number; name: string
  month: number; day: number; minute: number; totalDays: number
  cash: number; bintang: number; reputation: number; xp: number; level: number; energy: number
  priceLevel: number; collectable: number; soldTotal: number
  candidates: Candidate[]; regulars: Regular[]; nextId: number
  ads: Partial<Record<AdId, number>>; built: ExpansionId[]; constructions: Construction[]; workers: number
  /** Notification inbox, newest first. Optional so old saves still load. */
  noti?: Noti[]
  branches: BranchState[]
  sidePlots: Record<SidePlotId, SidePlotState>
  menu: Record<DishId, DishState>
  facilities: FacilityId[]; staff: StaffId[]
  shop: Record<GoodId, number>; shopKeeper: boolean
  loans: { bank: number; rentenir: number }; investments: { deposito: number; emas: number }
  happiness: number; cleanliness: number; security: number; condition: number
  monthIncome: number; lastClosing: Closing | null; closingPending: boolean; negativeStreak: number
  missionsClaimed: string[]; achievements: string[]; daily: { accepted: number; collected: number; jobs: number; ads: number; cooked: number; demandPortions: number; soldPortions: number }
  weeklyAccepted: number; event: ChatEvent | null; loginDays: string[]; loginClaimed: number
  stats: { accepted: number; collectedTotal: number; monthsClosed: number; jobsDone: number; portionsSold: number; dishesUnlocked: number }
}
export type TResult = { state: TycoonState; events: string[]; error?: string }

const NAMES = ['Rina','Budi','Sari','Andi','Dewi','Rudi','Maya','Fajar','Intan','Yusuf','Laras','Dodi','Nina','Rizki','Putri','Agus','Tia','Bagus','Wulan','Hendra']
const PERSONAS = ['Karyawan kantoran','Mahasiswa','Rombongan keluarga','Sopir travel','Pedagang pasar','Guru sekolah','Perawat','Anak kos','Pensiunan','Sales keliling']
const TRAITS = ['Suka pedas','Langganan rendang','Bawa rombongan','Bayar tepat waktu','Suka nongkrong','Pecinta teh talua','Minta porsi besar']
const HIDDEN = ['Sering traktir teman','Sensitif harga','Setia banget','Suka komplain','Bawa pelanggan baru','Jarang datang']
const EVENTS: ChatEvent[] = [
  { id:'bon', from:'Pelanggan tetap', text:'Boleh bon dulu sampai gajian, Uni?', a:'Boleh, santai', b:'Maaf, harus tunai', cashA:-100000, repA:3, cashB:0, repB:-2 },
  { id:'promo', from:'Komunitas motor', text:'Kami mau kopdar 30 orang, ada diskon?', a:'Diskon 10%', b:'Harga normal saja', cashA:-200000, repA:4, cashB:150000, repB:-1 },
  { id:'kritik', from:'Food vlogger', text:'Rendangnya enak, tapi antre lama.', a:'Minta maaf + gratis es teh', b:'Jelaskan dapur lagi penuh', cashA:-50000, repA:3, cashB:0, repB:-3 },
  { id:'sumbang', from:'Pak RT', text:'Ada iuran kebersihan lingkungan.', a:'Ikut iuran', b:'Bulan depan saja', cashA:-150000, repA:3, cashB:0, repB:-2 },
  { id:'katering', from:'Kantor sebelah', text:'Butuh katering 50 kotak besok!', a:'Ambil orderan', b:'Tolak, dapur penuh', cashA:600000, repA:2, cashB:0, repB:-1 },
  { id:'parkir', from:'Tetangga', text:'Motor pelanggan nutup jalan kami.', a:'Atur parkir + minta maaf', b:'Bukan urusan kami', cashA:-80000, repA:3, cashB:0, repB:-4 },
]

export function openBranches(s: TycoonState): BranchState[] {
  return (s.branches ?? []).filter((b) => b.status === 'open')
}
export function openSidePlots(s: TycoonState): SidePlotId[] {
  return SIDE_PLOT_IDS.filter((id) => s.sidePlots?.[id]?.status === 'open')
}
function busyWorkers(s: TycoonState): number {
  return s.constructions.length + s.branches.filter((b) => b.status === 'building').length
    + SIDE_PLOT_IDS.filter((id) => s.sidePlots?.[id]?.status === 'building').length
}
export function capacity(s: TycoonState): number {
  return TYCOON.baseCapacity + s.built.reduce((a, id) => a + TYCOON.expansions[id].capacity, 0)
    + openBranches(s).reduce((a, b) => a + branchDef(b.id).capacity, 0)
    + openSidePlots(s).reduce((a, id) => a + TYCOON.sidePlots[id].capacity, 0)
}
export function wealth(s: TycoonState): number {
  const assets = s.built.reduce((a, id) => a + TYCOON.expansions[id].value, 0)
    + openBranches(s).reduce((a, b) => a + branchDef(b.id).value, 0)
    + openSidePlots(s).reduce((a, id) => a + TYCOON.sidePlots[id].value, 0)
    + s.facilities.reduce((a, id) => a + TYCOON.facilities[id].cost, 0)
  return Math.round(s.cash + s.collectable + assets + s.investments.deposito + s.investments.emas - s.loans.bank - s.loans.rentenir)
}
export function monthlyBills(s: TycoonState): { label: string; amount: number }[] {
  const bills = [
    { label: 'Sewa tempat', amount: TYCOON.bills.rent },
    { label: 'Listrik, air, gas', amount: TYCOON.bills.utilitiesBase + capacity(s) * TYCOON.bills.utilitiesPerSeat },
  ]
  for (const id of s.staff) bills.push({ label: `Gaji ${TYCOON.staff[id].name}`, amount: TYCOON.staff[id].salary })
  const branchUpkeep = openBranches(s).reduce((a, b) => a + branchDef(b.id).upkeep, 0)
  if (branchUpkeep) bills.push({ label: 'Operasional cabang', amount: branchUpkeep })
  const sideUpkeep = openSidePlots(s).reduce((a, id) => a + TYCOON.sidePlots[id].upkeep, 0)
  if (sideUpkeep) bills.push({ label: 'Operasional teras sebelah', amount: sideUpkeep })
  const upkeep = s.facilities.reduce((a, id) => a + TYCOON.facilities[id].upkeep, 0)
  if (upkeep) bills.push({ label: 'Perawatan fasilitas', amount: upkeep })
  const interest = Math.round(s.loans.bank * TYCOON.loans.bank.monthlyRate + s.loans.rentenir * TYCOON.loans.rentenir.monthlyRate)
  if (interest) bills.push({ label: 'Bunga pinjaman', amount: interest })
  bills.push({ label: 'Pajak', amount: Math.round(s.monthIncome * TYCOON.bills.taxRate) })
  return bills
}
function rand(s: TycoonState): number { const r = nextRandom(s.rng); s.rng = r.state; return r.value }
function gainXp(s: TycoonState, xp: number, events: string[]): void {
  s.xp += xp
  while (s.xp >= TYCOON.xpForLevel(s.level)) {
    s.xp -= TYCOON.xpForLevel(s.level); s.level += 1; s.cash += TYCOON.levelRewardCash; s.bintang += 5
    events.push(`Naik level ${s.level}! Bonus Rp${TYCOON.levelRewardCash.toLocaleString('id-ID')} + 5 Bintang`)
  }
}
function makeCandidate(s: TycoonState, quality: number): Candidate {
  const mm = menuMetrics(s)
  const budget = Math.round((180_000 + rand(s) * 470_000) * quality * (0.7 + s.reputation / 100)
    * (0.82 + mm.avgQuality / 300 + mm.variety * 0.015) * Math.pow(mm.priceIndex, 0.35) / 1000) * 1000
  return {
    id: s.nextId++, name: NAMES[Math.floor(rand(s) * NAMES.length)] ?? 'Tamu',
    persona: PERSONAS[Math.floor(rand(s) * PERSONAS.length)] ?? 'Pelanggan',
    budget, traits: [TRAITS[Math.floor(rand(s) * TRAITS.length)] ?? 'Suka pedas'],
    hidden: HIDDEN[Math.floor(rand(s) * HIDDEN.length)] ?? 'Setia banget',
    patienceDays: 2 + Math.floor(rand(s) * 4), revealed: false,
  }
}
export function newTycoon(name: string, seed: number): TycoonState {
  const s: TycoonState = {
    schemaVersion: 4, savedAt: '', rng: seed >>> 0, name: name.trim() || 'Buyung',
    month: 1, day: 1, minute: 600, totalDays: 0, cash: TYCOON.startCash, bintang: 10,
    reputation: TYCOON.startReputation, xp: 0, level: 1, energy: TYCOON.sideJobs.energyMax,
    priceLevel: 1, collectable: 0, soldTotal: 0, candidates: [], regulars: [], nextId: 1,
    ads: {}, built: [], constructions: [], workers: 2, branches: defaultBranches(), sidePlots: defaultSidePlots(), menu: defaultMenu(), facilities: [], staff: [],
    shop: { kerupuk: 20, teh: 20, sambal: 5, kopi: 20 }, shopKeeper: false,
    loans: { bank: 0, rentenir: 0 }, investments: { deposito: 0, emas: 0 },
    happiness: 70, cleanliness: 80, security: 70, condition: 85,
    monthIncome: 0, lastClosing: null, closingPending: false, negativeStreak: 0,
    missionsClaimed: [], achievements: [], daily: { accepted: 0, collected: 0, jobs: 0, ads: 0, cooked: 0, demandPortions: 0, soldPortions: 0 },
    weeklyAccepted: 0, event: null, loginDays: [], loginClaimed: 0,
    stats: { accepted: 0, collectedTotal: 0, monthsClosed: 0, jobsDone: 0, portionsSold: 0, dishesUnlocked: 2 },
  }
  s.candidates = [makeCandidate(s, 1), makeCandidate(s, 1)]
  return s
}
const clone = (s: TycoonState): TycoonState => {
  const c = JSON.parse(JSON.stringify(s)) as TycoonState
  if (!Array.isArray(c.branches) || c.branches.length === 0) c.branches = defaultBranches()
  if (!c.sidePlots) c.sidePlots = defaultSidePlots()
  for (const id of SIDE_PLOT_IDS) if (!c.sidePlots[id]) c.sidePlots[id] = { status: 'neighbour', daysLeft: 0 }
  if (!c.menu) c.menu = defaultMenu(c.priceLevel || 1)
  for (const id of DISH_IDS) if (!c.menu[id]) c.menu[id] = defaultMenu()[id]
  if (c.daily.cooked === undefined) { c.daily.cooked = 0; c.daily.demandPortions = 0; c.daily.soldPortions = 0 }
  if (c.stats.portionsSold === undefined) { c.stats.portionsSold = 0; c.stats.dishesUnlocked = DISH_IDS.filter((id) => c.menu[id].unlocked).length }
  c.schemaVersion = 4
  return c
}
const ok = (state: TycoonState, events: string[] = []): TResult => ({ state, events })
const err = (state: TycoonState, error: string): TResult => ({ state, events: [], error })

function dailyIncome(s: TycoonState): number {
  const mm = menuMetrics(s)
  const satisfaction = clamp(0.55 + mm.avgQuality / 160 + mm.variety * 0.02 - Math.max(0, mm.priceIndex - 1) * 0.5, 0.35, 1.35)
  const regular = s.regulars.reduce((a, r) => a + r.budget / 30, 0) * satisfaction
  const manager = s.staff.includes('manajer') ? 1.1 : 1
  const branchIncome = openBranches(s).reduce((a, b) => a + branchDef(b.id).incomePerDay, 0)
    * mm.priceIndex * (0.55 + s.reputation / 200 + mm.avgQuality / 400)
  const terraceIncome = openSidePlots(s).reduce((a, id) => a + TYCOON.sidePlots[id].incomePerDay, 0)
    * mm.priceIndex * (0.55 + s.reputation / 200 + mm.avgQuality / 400)
  return regular * manager + branchIncome + terraceIncome
}
/** Walk-in dish demand (porsi/hari) before stock limits. */
export function dishDemandPerDay(s: TycoonState): number {
  const mm = menuMetrics(s)
  const fill = clamp(s.regulars.length / Math.max(1, capacity(s)), 0, 1)
  const raw = capacity(s) * TYCOON.menu.portionsPerSeatDay
    * (0.45 + s.reputation / 90) * (0.65 + fill * 0.6)
    * mm.demandFactor * (0.7 + mm.avgQuality / 160) * (0.85 + mm.variety * 0.045)
  const dapurCap = 36 + capacity(s) * 0.45 + (s.facilities.includes('dapur') ? 30 : 0)
  return Math.min(raw, dapurCap)
}
/** Sell dish portions for a fraction of a day; mutates clone `s`. Returns revenue. */
function sellDishes(s: TycoonState, dayFraction: number): number {
  const demand = dishDemandPerDay(s) * dayFraction
  s.daily.demandPortions += demand
  const unlocked = DISH_IDS.filter((id) => s.menu[id].unlocked && s.menu[id].sajian > 0)
  if (demand <= 0 || unlocked.length === 0) return 0
  const weights = unlocked.map((id) => {
    const d = TYCOON.menu.dishes[id]
    return d.popularity * Math.pow(d.price / Math.max(1000, s.menu[id].price), TYCOON.menu.elasticity)
      * (0.6 + s.menu[id].quality / 120)
  })
  const wsum = weights.reduce((a, b) => a + b, 0) || 1
  let revenue = 0; let soldTotal = 0
  unlocked.forEach((id, i) => {
    const want = demand * ((weights[i] ?? 0) / wsum)
    const sold = Math.min(s.menu[id].sajian, want)
    s.menu[id].sajian -= sold
    revenue += sold * s.menu[id].price
    soldTotal += sold
  })
  s.daily.soldPortions += soldTotal
  s.stats.portionsSold += soldTotal
  s.soldTotal += soldTotal
  return revenue
}
function closeMonth(s: TycoonState, events: string[]): void {
  const bills = monthlyBills(s)
  const total = bills.reduce((a, b) => a + b.amount, 0)
  s.cash -= total
  const profit = Math.round(s.monthIncome - total)
  s.negativeStreak = profit < 0 ? s.negativeStreak + 1 : 0
  let seized = false
  if (s.cash < 0 && s.negativeStreak >= 3) { seized = true; s.cash = 1_000_000; s.regulars = s.regulars.slice(0, Math.ceil(s.regulars.length / 2)); s.reputation = clamp(s.reputation - 15, 0, 100); s.negativeStreak = 0 }
  // churn unhappy regulars, reveal hidden traits
  s.regulars = s.regulars.filter((r) => r.happiness > 25 || rand(s) > 0.5)
  s.investments.deposito = Math.round(s.investments.deposito * (1 + TYCOON.investments.deposito.monthlyRate))
  s.investments.emas = Math.round(s.investments.emas * (1 + TYCOON.investments.emas.monthlyRate * (0.5 + rand(s))))
  s.lastClosing = { month: s.month, income: Math.round(s.monthIncome), bills, profit, reputation: Math.round(s.reputation), wealth: wealth(s), seized }
  s.closingPending = true; s.stats.monthsClosed += 1; s.monthIncome = 0; s.month += 1; s.day = 1
  gainXp(s, 40, events)
  events.push(`Tutup buku bulan ${s.lastClosing.month}: untung Rp${profit.toLocaleString('id-ID')}`)
}
function newDay(s: TycoonState, events: string[]): void {
  // Menu: kualitas -> reputasi, stok basi, juru masak auto-masak.
  const mm = menuMetrics(s)
  const stockoutRatio = s.daily.demandPortions > 1
    ? clamp(1 - s.daily.soldPortions / s.daily.demandPortions, 0, 1) : 0
  const repTarget = clamp(24 + mm.avgQuality * 0.45 + mm.variety * 1.2
    - Math.max(0, mm.priceIndex - 1) * 25 - stockoutRatio * 18, 5, 97)
  s.reputation = clamp(s.reputation + (repTarget - s.reputation) * 0.05, 0, 100)
  if (stockoutRatio > 0.6 && s.totalDays > 0) events.push('Etalase kosong! Pelanggan pulang kecewa. Masak / beli bahan di Menu.')
  const floor = qualityFloor(s)
  for (const id of DISH_IDS) {
    const d = s.menu[id]
    d.bahan *= 1 - TYCOON.menu.bahanSpoilage
    d.sajian *= 1 - TYCOON.menu.sajianSpoilage
    if (d.unlocked) d.quality = clamp(d.quality - Math.max(0, d.quality - floor) * TYCOON.menu.qualityDecay, 10, 100)
  }
  if (s.staff.includes('juruMasak')) {
    let batches = s.facilities.includes('dapur') ? 3 : 2
    const sorted = DISH_IDS.filter((id) => s.menu[id].unlocked && s.menu[id].bahan >= 5)
      .sort((a, b) => s.menu[a].sajian - s.menu[b].sajian)
    for (const id of sorted) {
      if (batches <= 0) break
      const portions = Math.min(s.facilities.includes('dapur') ? TYCOON.menu.dapurBatchPortions : TYCOON.menu.batchPortions, s.menu[id].bahan)
      if (portions < 5) continue
      const q = clamp(floor + 18 - TYCOON.menu.dishes[id].difficulty * 2, 20, 95)
      const old = s.menu[id].sajian
      s.menu[id].quality = old + portions > 0 ? (s.menu[id].quality * old + q * portions) / (old + portions) : q
      s.menu[id].bahan -= portions; s.menu[id].sajian += portions; batches -= 1
    }
  }
  s.totalDays += 1; s.daily = { accepted: 0, collected: 0, jobs: 0, ads: 0, cooked: 0, demandPortions: 0, soldPortions: 0 }
  if (s.totalDays % 7 === 0) s.weeklyAccepted = 0
  s.energy = TYCOON.sideJobs.energyMax
  // ads expire, arrivals
  let rate = (0.35 + s.reputation / 200) * clamp(Math.sqrt(mm.demandFactor), 0.55, 1.35) * (0.8 + mm.avgQuality / 250); let quality = 1
  for (const [id, days] of Object.entries(s.ads)) {
    if (!days) continue
    const ad = TYCOON.ads[id as AdId]; rate += ad.rate; quality = Math.max(quality, ad.quality)
    if (days <= 1) delete s.ads[id as AdId]; else s.ads[id as AdId] = days - 1
  }
  let arrivals = Math.floor(rate) + (rand(s) < rate % 1 ? 1 : 0)
  while (arrivals-- > 0 && s.candidates.length < 8) s.candidates.push(makeCandidate(s, quality))
  s.candidates = s.candidates.filter((c) => --c.patienceDays > 0)
  // construction
  for (const c of s.constructions) c.daysLeft -= 1
  const done = s.constructions.filter((c) => c.daysLeft <= 0)
  s.constructions = s.constructions.filter((c) => c.daysLeft > 0)
  for (const c of done) { s.built.push(c.id); events.push(`${TYCOON.expansions[c.id].name} selesai! Kapasitas +${TYCOON.expansions[c.id].capacity}`); gainXp(s, 60, events) }
  // branch renovation
  for (const b of s.branches) {
    if (b.status !== 'building') continue
    b.daysLeft -= 1
    if (b.daysLeft <= 0) {
      b.status = 'open'; b.daysLeft = 0
      const n = openBranches(s).length
      events.push(`Cabang ${n} di ${branchDef(b.id).area} buka! Kapasitas +${branchDef(b.id).capacity}`)
      s.reputation = clamp(s.reputation + 3, 0, 100); gainXp(s, 80, events)
    }
  }
  // side-plot renovation -> outdoor terrace joins the resto
  for (const id of SIDE_PLOT_IDS) {
    const plot = s.sidePlots[id]
    if (plot.status !== 'building') continue
    plot.daysLeft -= 1
    if (plot.daysLeft <= 0) {
      plot.status = 'open'; plot.daysLeft = 0
      events.push(`Teras ${TYCOON.sidePlots[id].short} buka! Meja luar +${TYCOON.sidePlots[id].capacity}, pelanggan bisa duduk di luar.`)
      s.reputation = clamp(s.reputation + 2, 0, 100); gainXp(s, 60, events)
    }
  }
  // shop depletion + keeper restock
  for (const id of Object.keys(s.shop) as GoodId[]) {
    const sold = Math.min(s.shop[id], Math.floor(rand(s) * 3) + (s.regulars.length > 4 ? 1 : 0))
    s.shop[id] -= sold; const gain = sold * TYCOON.shopGoods[id].sell
    s.collectable += gain; s.monthIncome += gain
    if (s.shopKeeper && s.shop[id] < 10 && s.cash > 200_000) { const buy = 20; s.cash -= buy * TYCOON.shopGoods[id].buy; s.shop[id] += buy }
  }
  // decay + staff effects
  s.cleanliness = clamp(s.cleanliness - 4 + (s.staff.includes('pelayan') ? 5 : 0), 0, 100)
  s.security = clamp(s.security - 2 + (s.staff.includes('satpam') ? 6 : 0), 0, 100)
  s.condition = clamp(s.condition - 1.5, 0, 100)
  const happyTarget = clamp(38 + s.facilities.reduce((a, id) => a + TYCOON.facilities[id].happy, 0) + (s.cleanliness - 60) / 4 + (mm.avgQuality - 60) / 3 + mm.variety * 1.5 - Math.max(0, mm.priceIndex - 1) * 40, 5, 100)
  s.happiness += (happyTarget - s.happiness) * 0.2
  for (const r of s.regulars) { r.daysWithUs += 1; r.happiness = clamp(r.happiness + (s.happiness - r.happiness) * 0.15, 0, 100); if (r.daysWithUs >= 5) r.revealed = true }
  if (s.security < 30 && rand(s) < 0.25) { const loss = Math.min(s.collectable, 150_000); s.collectable -= loss; events.push(`Kecurian! Kas hilang Rp${loss.toLocaleString('id-ID')}`) }
  if (!s.event && s.totalDays > 1 && rand(s) < 0.45) s.event = EVENTS[Math.floor(rand(s) * EVENTS.length)] ?? null
  s.day += 1
  if (s.day > TYCOON.daysPerMonth) closeMonth(s, events)
}
/** Advance game time. 1440 minutes = 1 day (~60s at x1 in UI). */
export function tick(input: TycoonState, minutes: number): TResult {
  const s = clone(input); const events: string[] = []
  let left = minutes
  while (left > 0) {
    const step = Math.min(left, TYCOON.minutesPerDay - s.minute)
    const income = dailyIncome(s) * (step / TYCOON.minutesPerDay) + sellDishes(s, step / TYCOON.minutesPerDay)
    s.collectable += income; s.monthIncome += income
    s.minute += step; left -= step
    if (s.staff.includes('kasir') && s.collectable > 500_000) { s.cash += s.collectable; s.stats.collectedTotal += s.collectable; s.collectable = 0 }
    if (s.minute >= TYCOON.minutesPerDay) { s.minute = 0; newDay(s, events) }
  }
  return ok(s, events)
}
export function acceptCandidate(input: TycoonState, id: number): TResult {
  const s = clone(input); const idx = s.candidates.findIndex((c) => c.id === id)
  if (idx < 0) return err(input, 'Calon tidak ditemukan.')
  if (s.regulars.length >= capacity(s)) return err(input, 'Meja penuh! Bangun ekspansi dulu.')
  const [c] = s.candidates.splice(idx, 1); if (!c) return err(input, 'Calon tidak ditemukan.')
  s.regulars.push({ ...c, happiness: 65, daysWithUs: 0 })
  s.daily.accepted += 1; s.weeklyAccepted += 1; s.stats.accepted += 1
  const events = [`${c.name} jadi pelanggan tetap!`]; gainXp(s, 12, events)
  return ok(s, events)
}
export function rejectCandidate(input: TycoonState, id: number): TResult {
  const s = clone(input); s.candidates = s.candidates.filter((c) => c.id !== id); return ok(s)
}
export function collectCash(input: TycoonState): TResult {
  const s = clone(input); if (s.collectable < 1000) return err(input, 'Kas belum terkumpul.')
  const amount = Math.floor(s.collectable); s.cash += amount; s.collectable = 0
  s.daily.collected += amount; s.stats.collectedTotal += amount
  const events = [`Ambil kas Rp${amount.toLocaleString('id-ID')}`]; gainXp(s, 4, events)
  return ok(s, events)
}
export function buyAd(input: TycoonState, id: AdId): TResult {
  const s = clone(input); const ad = TYCOON.ads[id]
  if (s.level < ad.minLevel) return err(input, `Butuh level ${ad.minLevel}.`)
  if (s.cash < ad.cost) return err(input, 'Kas kurang.')
  s.cash -= ad.cost; s.ads[id] = ad.days; s.daily.ads += 1
  const events = [`Iklan ${ad.name} jalan ${ad.days} hari`]; gainXp(s, 8, events); return ok(s, events)
}
export function buildExpansion(input: TycoonState, id: ExpansionId): TResult {
  const s = clone(input); const ex = TYCOON.expansions[id]
  if (s.built.includes(id) || s.constructions.some((c) => c.id === id)) return err(input, 'Sudah dibangun.')
  if (s.level < ex.minLevel) return err(input, `Butuh level ${ex.minLevel}.`)
  if (busyWorkers(s) >= s.workers) return err(input, 'Tukang penuh, tunggu proyek selesai.')
  if (s.cash < ex.cost) return err(input, 'Kas kurang.')
  s.cash -= ex.cost; s.constructions.push({ id, daysLeft: ex.buildDays })
  return ok(s, [`Mulai ${ex.name} (${ex.buildDays} hari)`])
}
export function buyBranch(input: TycoonState, id: BranchId): TResult {
  const s = clone(input); const def = branchDef(id)
  const b = s.branches.find((x) => x.id === id)
  if (!b || b.status !== 'broken') return err(input, 'Bangunan itu sudah dibeli.')
  if (s.level < def.minLevel) return err(input, `Butuh level ${def.minLevel}.`)
  if (busyWorkers(s) >= s.workers) return err(input, 'Tukang penuh, tunggu proyek selesai.')
  if (s.cash < def.cost) return err(input, 'Kas kurang.')
  s.cash -= def.cost; b.status = 'building'; b.daysLeft = def.buildDays
  const events = [`Beli ${def.name}! Renovasi ${def.buildDays} hari.`]; gainXp(s, 30, events)
  return ok(s, events)
}
export function buySidePlot(input: TycoonState, id: SidePlotId): TResult {
  const s = clone(input); const def = TYCOON.sidePlots[id]
  if (s.sidePlots[id].status !== 'neighbour') return err(input, 'Bangunan sebelah itu sudah dibeli.')
  if (s.level < def.minLevel) return err(input, `Butuh level ${def.minLevel}.`)
  if (busyWorkers(s) >= s.workers) return err(input, 'Tukang penuh, tunggu proyek selesai.')
  if (s.cash < def.cost) return err(input, 'Kas kurang.')
  s.cash -= def.cost; s.sidePlots[id] = { status: 'building', daysLeft: def.buildDays }
  const events = [`Beli ${def.name}! Renovasi jadi teras meja luar ${def.buildDays} hari.`]
  gainXp(s, 30, events)
  return ok(s, events)
}
export function buyFacility(input: TycoonState, id: FacilityId): TResult {
  const s = clone(input); const f = TYCOON.facilities[id]
  if (s.facilities.includes(id)) return err(input, 'Sudah ada.')
  if (s.level < f.minLevel) return err(input, `Butuh level ${f.minLevel}.`)
  if (s.cash < f.cost) return err(input, 'Kas kurang.')
  s.cash -= f.cost; s.facilities.push(id); s.reputation = clamp(s.reputation + f.rep, 0, 100)
  const events = [`${f.name} terpasang! Reputasi +${f.rep}`]; gainXp(s, 20, events); return ok(s, events)
}
export function toggleStaff(input: TycoonState, id: StaffId): TResult {
  const s = clone(input); const st = TYCOON.staff[id]
  if (s.staff.includes(id)) { s.staff = s.staff.filter((x) => x !== id); return ok(s, [`${st.name} berhenti.`]) }
  if (s.level < st.minLevel) return err(input, `Butuh level ${st.minLevel}.`)
  s.staff.push(id); return ok(s, [`${st.name} mulai kerja. Gaji Rp${st.salary.toLocaleString('id-ID')}/bulan`])
}
export function restock(input: TycoonState, id: GoodId, qty: number): TResult {
  const s = clone(input); const cost = TYCOON.shopGoods[id].buy * qty
  if (s.cash < cost) return err(input, 'Kas kurang.')
  s.cash -= cost; s.shop[id] += qty; return ok(s, [`Stok ${TYCOON.shopGoods[id].name} +${qty}`])
}
export function toggleShopKeeper(input: TycoonState): TResult {
  const s = clone(input); s.shopKeeper = !s.shopKeeper
  return ok(s, [s.shopKeeper ? 'Penjaga warung mini aktif (auto-restock).' : 'Penjaga warung mini nonaktif.'])
}
export function sideJobReward(input: TycoonState, score: number): TResult {
  const s = clone(input)
  if (s.energy <= 0) return err(input, 'Energi habis, tunggu besok.')
  if (s.daily.jobs >= TYCOON.sideJobs.dailyCap) return err(input, 'Batas kerja sampingan hari ini tercapai.')
  s.energy -= 1; s.daily.jobs += 1; s.stats.jobsDone += 1
  const payout = Math.round(TYCOON.sideJobs.basePayout * (0.6 + score / 25) * (1 + s.level * 0.05))
  s.cash += payout; const events = [`Kerja sampingan selesai: +Rp${payout.toLocaleString('id-ID')}`]; gainXp(s, 10, events)
  return ok(s, events)
}
export const MISSIONS = [
  { id: 'd-accept', scope: 'Harian', text: 'Terima 1 pelanggan tetap', target: 1, reward: 100_000, get: (s: TycoonState) => s.daily.accepted },
  { id: 'd-collect', scope: 'Harian', text: 'Ambil kas Rp300rb', target: 300_000, reward: 80_000, get: (s: TycoonState) => s.daily.collected },
  { id: 'd-ads', scope: 'Harian', text: 'Pasang 1 iklan', target: 1, reward: 60_000, get: (s: TycoonState) => s.daily.ads },
  { id: 'w-accept', scope: 'Mingguan', text: 'Terima 5 pelanggan tetap', target: 5, reward: 500_000, get: (s: TycoonState) => s.weeklyAccepted },
  { id: 'd-cook', scope: 'Harian', text: 'Masak 1 batch di dapur', target: 1, reward: 70_000, get: (s: TycoonState) => s.daily.cooked },
  { id: 'w-jobs', scope: 'Mingguan', text: 'Kerja sampingan 3x (total)', target: 3, reward: 300_000, get: (s: TycoonState) => s.stats.jobsDone },
]
export function claimMission(input: TycoonState, id: string): TResult {
  const s = clone(input); const m = MISSIONS.find((x) => x.id === id)
  if (!m) return err(input, 'Misi tidak ditemukan.')
  const key = `${id}-${m.scope === 'Harian' ? s.totalDays : Math.floor(s.totalDays / 7)}`
  if (s.missionsClaimed.includes(key)) return err(input, 'Sudah diklaim.')
  if (m.get(s) < m.target) return err(input, 'Belum selesai.')
  s.missionsClaimed.push(key); s.cash += m.reward; s.bintang += 2
  const events = [`Misi selesai: +Rp${m.reward.toLocaleString('id-ID')}`]; gainXp(s, 15, events); return ok(s, events)
}
export function chooseEvent(input: TycoonState, choice: 'a' | 'b'): TResult {
  const s = clone(input); if (!s.event) return err(input, 'Tidak ada pesan.')
  const cash = choice === 'a' ? s.event.cashA : s.event.cashB
  const rep = choice === 'a' ? s.event.repA : s.event.repB
  s.cash += cash; s.reputation = clamp(s.reputation + rep, 0, 100); s.event = null
  return ok(s, [`Keputusan diambil. Reputasi ${rep >= 0 ? '+' : ''}${rep}`])
}
export function takeLoan(input: TycoonState, kind: 'bank' | 'rentenir', amount: number): TResult {
  const s = clone(input); const def = TYCOON.loans[kind]
  if (s.level < def.minLevel || s.reputation < def.minRep) return err(input, 'Belum memenuhi syarat.')
  if (amount <= 0 || s.loans[kind] + amount > def.max) return err(input, `Maksimal Rp${def.max.toLocaleString('id-ID')}.`)
  s.loans[kind] += amount; s.cash += amount
  return ok(s, [`Pinjaman ${def.name} cair Rp${amount.toLocaleString('id-ID')}`])
}
export function repayLoan(input: TycoonState, kind: 'bank' | 'rentenir', amount: number): TResult {
  const s = clone(input); const pay = Math.min(amount, s.loans[kind], s.cash)
  if (pay <= 0) return err(input, 'Tidak ada yang bisa dibayar.')
  s.loans[kind] -= pay; s.cash -= pay; return ok(s, [`Bayar pinjaman Rp${pay.toLocaleString('id-ID')}`])
}
export function invest(input: TycoonState, kind: 'deposito' | 'emas', amount: number): TResult {
  const s = clone(input)
  if (amount < TYCOON.investments[kind].min || s.cash < amount) return err(input, 'Kas kurang / di bawah minimum.')
  s.cash -= amount; s.investments[kind] += amount; return ok(s, [`Investasi ${TYCOON.investments[kind].name} Rp${amount.toLocaleString('id-ID')}`])
}
export function withdraw(input: TycoonState, kind: 'deposito' | 'emas'): TResult {
  const s = clone(input); if (s.investments[kind] <= 0) return err(input, 'Kosong.')
  s.cash += s.investments[kind]; const amt = s.investments[kind]; s.investments[kind] = 0
  return ok(s, [`Cairkan Rp${amt.toLocaleString('id-ID')}`])
}
export function maintain(input: TycoonState, kind: 'clean' | 'repair'): TResult {
  const s = clone(input); const cost = kind === 'clean' ? 100_000 : 300_000
  if (s.cash < cost) return err(input, 'Kas kurang.')
  s.cash -= cost
  if (kind === 'clean') s.cleanliness = clamp(s.cleanliness + 35, 0, 100); else s.condition = clamp(s.condition + 35, 0, 100)
  return ok(s, [kind === 'clean' ? 'Resto dibersihkan.' : 'Perbaikan selesai.'])
}
export function dismissClosing(input: TycoonState, priceDelta: number): TResult {
  const s = clone(input); s.closingPending = false
  if (priceDelta) {
    for (const id of DISH_IDS) {
      const d = TYCOON.menu.dishes[id]
      s.menu[id].price = clamp(Math.round(s.menu[id].price * (1 + priceDelta) / 500) * 500,
        d.price * TYCOON.menu.priceMinFactor, d.price * TYCOON.menu.priceMaxFactor)
    }
  }
  s.priceLevel = menuMetrics(s).priceIndex
  return ok(s, priceDelta ? [`Semua harga menu ${priceDelta > 0 ? 'naik' : 'turun'} ${Math.abs(priceDelta * 100)}%`] : [])
}

// ---- Menu & dapur actions ----
export function unlockDish(input: TycoonState, id: DishId): TResult {
  const s = clone(input); const d = TYCOON.menu.dishes[id]
  if (s.menu[id].unlocked) return err(input, 'Menu sudah terbuka.')
  if (s.level < d.unlockLevel) return err(input, `Butuh level ${d.unlockLevel}.`)
  if (s.reputation < d.unlockRep) return err(input, `Butuh reputasi ${d.unlockRep}.`)
  if (s.cash < d.unlockCost) return err(input, 'Kas kurang untuk resep & peralatan.')
  s.cash -= d.unlockCost
  s.menu[id] = { ...s.menu[id], unlocked: true, quality: 55, bahan: 20, sajian: 10 }
  s.stats.dishesUnlocked += 1
  s.reputation = clamp(s.reputation + 2, 0, 100)
  const events = [`Menu baru: ${d.name}! Pelanggan penasaran.`]; gainXp(s, 25, events)
  return ok(s, events)
}
export function setDishPrice(input: TycoonState, id: DishId, price: number): TResult {
  const s = clone(input); const d = TYCOON.menu.dishes[id]
  if (!s.menu[id].unlocked) return err(input, 'Menu belum terbuka.')
  s.menu[id].price = clamp(Math.round(price / 500) * 500, d.price * TYCOON.menu.priceMinFactor, d.price * TYCOON.menu.priceMaxFactor)
  s.priceLevel = menuMetrics(s).priceIndex
  return ok(s)
}
export function buyBahan(input: TycoonState, id: DishId, pack: 20 | 50 | 100): TResult {
  const s = clone(input); const d = TYCOON.menu.dishes[id]
  if (!s.menu[id].unlocked) return err(input, 'Menu belum terbuka.')
  const discount = TYCOON.menu.bulkDiscount[String(pack) as '20' | '50' | '100']
  const cost = Math.round(d.bahanCost * pack * (1 - discount))
  if (s.cash < cost) return err(input, 'Kas kurang untuk beli bahan.')
  s.cash -= cost; s.menu[id].bahan += pack
  return ok(s, [`Bahan ${d.name} +${pack} porsi (${discount ? `diskon ${discount * 100}%` : 'harga pasar'})`])
}
export function cookBatchesLeft(s: TycoonState): number {
  return TYCOON.menu.cookBatchesPerDay + (s.facilities.includes('dapur') ? 2 : 0)
    + (s.staff.includes('juruMasak') ? 2 : 0) - s.daily.cooked
}
export function cookDish(input: TycoonState, id: DishId, score: number): TResult {
  const s = clone(input); const d = TYCOON.menu.dishes[id]
  if (!s.menu[id].unlocked) return err(input, 'Menu belum terbuka.')
  if (cookBatchesLeft(s) <= 0) return err(input, 'Dapur sudah masak maksimal hari ini.')
  if (s.menu[id].bahan < 5) return err(input, `Bahan ${d.name} habis. Beli bahan dulu.`)
  const batch = s.facilities.includes('dapur') ? TYCOON.menu.dapurBatchPortions : TYCOON.menu.batchPortions
  const portions = Math.min(batch, Math.floor(s.menu[id].bahan))
  const q = clamp(42 + score * 1.7 - d.difficulty * 3.5
    + (s.staff.includes('juruMasak') ? 10 : 0) + (s.facilities.includes('dapur') ? 6 : 0), 15, 98)
  const old = s.menu[id].sajian
  s.menu[id].quality = old + portions > 0 ? (s.menu[id].quality * old + q * portions) / (old + portions) : q
  s.menu[id].bahan -= portions; s.menu[id].sajian += portions; s.daily.cooked += 1
  const label = q >= 80 ? 'Mantap!' : q >= 60 ? 'Enak.' : 'Biasa saja…'
  const events = [`Masak ${d.name} ${portions} porsi, kualitas ${Math.round(q)}. ${label}`]
  gainXp(s, 6, events)
  return ok(s, events)
}
export function applyOffline(input: TycoonState, elapsedSeconds: number): TResult {
  const capped = Math.min(elapsedSeconds, TYCOON.offlineCapHours * 3600)
  if (capped < 120) return ok(clone(input))
  // Same clock as live play (minutesPerSecond), at the offline rate;
  // construction progresses via days.
  const gameMinutes = capped * TYCOON.minutesPerSecond * TYCOON.offlineRate
  const r = tick(input, gameMinutes)
  const earned = Math.max(0, Math.round(r.state.collectable - input.collectable))
  return ok(r.state, [`Selama kamu pergi, kas terkumpul ±Rp${earned.toLocaleString('id-ID')}`, ...r.events])
}
export interface StockAlert { dish: DishId; kind: 'sajian' | 'bahan'; level: 'low' | 'empty'; portions: number }
/** Low-stock warnings for unlocked dishes (sajian = ready portions on
 * the etalase, bahan = raw portions in storage). Pure; the store
 * toasts only on crossing into an alert so it never spams. */
export function stockAlerts(s: TycoonState): StockAlert[] {
  const out: StockAlert[] = []
  for (const id of DISH_IDS) {
    const m = s.menu[id]
    if (!m?.unlocked) continue
    if (m.sajian < 1) out.push({ dish: id, kind: 'sajian', level: 'empty', portions: 0 })
    else if (m.sajian < TYCOON.stockAlert.sajianLow) out.push({ dish: id, kind: 'sajian', level: 'low', portions: Math.floor(m.sajian) })
    if (m.bahan < TYCOON.stockAlert.bahanEmpty) out.push({ dish: id, kind: 'bahan', level: 'empty', portions: Math.floor(m.bahan) })
    else if (m.bahan < TYCOON.stockAlert.bahanLow) out.push({ dish: id, kind: 'bahan', level: 'low', portions: Math.floor(m.bahan) })
  }
  return out
}
export function stockAlertText(a: StockAlert): string {
  const name = TYCOON.menu.dishes[a.dish].name
  if (a.kind === 'sajian') return a.level === 'empty'
    ? `Stok habis: sajian ${name} kosong di etalase! Masak lagi di Menu.`
    : `Stok menipis: sajian ${name} tinggal ${a.portions} porsi. Masak batch baru!`
  return a.level === 'empty'
    ? `Bahan ${name} hampir habis (${a.portions} porsi). Beli bahan di Menu!`
    : `Bahan ${name} menipis (${a.portions} porsi). Beli bahan di Menu.`
}
export function nextGoal(s: TycoonState): string {
  const mm = menuMetrics(s)
  if (mm.stockout) return 'Tips: etalase kosong! Beli bahan & masak di Menu Makanan'
  const alert = stockAlerts(s)[0]
  if (alert) return `Tips: ${stockAlertText(alert)}`
  const unlockable = DISH_IDS.find((id) => !s.menu[id].unlocked
    && s.level >= TYCOON.menu.dishes[id].unlockLevel && s.reputation >= TYCOON.menu.dishes[id].unlockRep
    && s.cash >= TYCOON.menu.dishes[id].unlockCost)
  if (unlockable) return `Tips: menu ${TYCOON.menu.dishes[unlockable].name} bisa dibuka di Menu Makanan`
  if (s.regulars.length === 0) return 'Tips: terima pelanggan tetap pertama dari Calon Pelanggan'
  if (s.collectable > 200_000) return 'Tips: ambil kas yang sudah terkumpul'
  if (Object.keys(s.ads).length === 0) return 'Tips: pasang iklan biar calon pelanggan datang'
  if (s.regulars.length >= capacity(s)) return 'Tips: meja penuh — bangun ekspansi di Aset & Fasilitas'
  if (s.facilities.length === 0) return 'Tips: beli fasilitas pertama untuk naikkan reputasi'
  if (s.event) return 'Tips: ada pesan pelanggan menunggu keputusan'
  return `Tips: capai level ${s.level + 1} untuk membuka konten baru`
}
