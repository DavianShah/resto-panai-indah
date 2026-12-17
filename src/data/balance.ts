export const TYCOON = {
  startCash: 15_000_000,
  startReputation: 45,
  minutesPerDay: 1440,
  // Game minutes per real second at x1. One day therefore lasts
  // minutesPerDay / minutesPerSecond / 60 = 2 minutes of real time, and
  // the dusk ramp (120 game minutes) takes 10 seconds instead of 5.
  minutesPerSecond: 12,
  daysPerMonth: 30,
  baseCapacity: 8,
  xpForLevel: (level: number) => Math.round(60 * Math.pow(level, 1.5)),
  levelRewardCash: 250_000,
  walkInPerSeatDay: 4_500,
  collectAutoStaff: 'kasir',
  ads: {
    brosur: { name: 'Brosur pasar', cost: 150_000, days: 3, rate: 0.55, quality: 0.8, minLevel: 1 },
    spanduk: { name: 'Spanduk jalan', cost: 400_000, days: 5, rate: 0.8, quality: 1.0, minLevel: 1 },
    aplikasi: { name: 'Aplikasi pesan-antar', cost: 900_000, days: 7, rate: 1.15, quality: 1.25, minLevel: 3 },
    sosmed: { name: 'Konten sosmed', cost: 1_500_000, days: 7, rate: 1.5, quality: 1.5, minLevel: 5 },
  },
  expansions: {
    gudang: { name: 'Renovasi gudang jadi ruang makan', cost: 4_000_000, buildDays: 2, capacity: 6, minLevel: 2, value: 4_500_000 },
    lantai2: { name: 'Lantai dua lesehan', cost: 12_000_000, buildDays: 4, capacity: 12, minLevel: 5, value: 14_000_000 },
    kavling: { name: 'Beli kavling sebelah', cost: 20_000_000, buildDays: 5, capacity: 16, minLevel: 8, value: 26_000_000 },
    rooftop: { name: 'Rooftop gonjong', cost: 30_000_000, buildDays: 6, capacity: 14, minLevel: 11, value: 36_000_000 },
    cabang: { name: 'Cabang kedua', cost: 75_000_000, buildDays: 10, capacity: 40, minLevel: 15, value: 95_000_000 },
  },
  branches: [
    { id: 'blok-b', name: 'Bangunan rusak Blok B', area: 'Blok B', cost: 18_000_000, buildDays: 4, capacity: 10, incomePerDay: 220_000, upkeep: 500_000, minLevel: 4, value: 24_000_000 },
    { id: 'seberang', name: 'Bangunan rusak Kampung Seberang', area: 'Kampung Seberang', cost: 28_000_000, buildDays: 5, capacity: 12, incomePerDay: 320_000, upkeep: 650_000, minLevel: 6, value: 36_000_000 },
    { id: 'pasar', name: 'Bangunan rusak dekat Pasar Raya', area: 'Pasar Raya', cost: 42_000_000, buildDays: 6, capacity: 14, incomePerDay: 450_000, upkeep: 800_000, minLevel: 8, value: 54_000_000 },
    { id: 'tepi-sungai', name: 'Bangunan rusak Tepi Sungai', area: 'Tepi Sungai', cost: 60_000_000, buildDays: 8, capacity: 16, incomePerDay: 620_000, upkeep: 1_000_000, minLevel: 11, value: 78_000_000 },
    { id: 'blok-d', name: 'Bangunan rusak Blok D', area: 'Blok D', cost: 90_000_000, buildDays: 10, capacity: 20, incomePerDay: 900_000, upkeep: 1_400_000, minLevel: 14, value: 115_000_000 },
  ],
  // Bangunan persis di samping resto (barat RUMAH UNI, timur KOS
  // PUTRA): dibeli -> renovasi -> teras meja luar menyatu dgn resto.
  sidePlots: {
    rumahUni: { name: 'Rumah Uni (sebelah barat)', short: 'RUMAH UNI', cost: 10_000_000, buildDays: 3, capacity: 8, incomePerDay: 90_000, upkeep: 250_000, minLevel: 3, value: 11_000_000 },
    kosPutra: { name: 'Kos Putra (sebelah timur)', short: 'KOS PUTRA', cost: 17_000_000, buildDays: 4, capacity: 12, incomePerDay: 140_000, upkeep: 400_000, minLevel: 5, value: 19_000_000 },
  },
  stockAlert: { sajianLow: 10, bahanLow: 20, bahanEmpty: 5 },
  facilities: {
    etalase: { name: 'Etalase premium', cost: 2_500_000, upkeep: 60_000, rep: 4, happy: 3, minLevel: 1 },
    ac: { name: 'AC ruang makan', cost: 3_500_000, upkeep: 180_000, rep: 5, happy: 6, minLevel: 2 },
    wifi: { name: 'WiFi kencang', cost: 1_200_000, upkeep: 90_000, rep: 3, happy: 5, minLevel: 2 },
    musholla: { name: 'Musholla', cost: 2_000_000, upkeep: 40_000, rep: 4, happy: 4, minLevel: 3 },
    parkir: { name: 'Parkir luas', cost: 3_000_000, upkeep: 70_000, rep: 4, happy: 3, minLevel: 4 },
    dapur: { name: 'Dapur besar', cost: 6_000_000, upkeep: 150_000, rep: 6, happy: 4, minLevel: 6 },
    karaoke: { name: 'Ruang keluarga karaoke', cost: 8_000_000, upkeep: 200_000, rep: 6, happy: 8, minLevel: 8 },
    taman: { name: 'Taman & kolam', cost: 5_000_000, upkeep: 120_000, rep: 5, happy: 7, minLevel: 9 },
  },
  staff: {
    kasir: { name: 'Kasir (auto-ambil kas)', salary: 1_800_000, minLevel: 2 },
    juruMasak: { name: 'Juru masak', salary: 2_500_000, minLevel: 3 },
    pelayan: { name: 'Pelayan', salary: 1_600_000, minLevel: 2 },
    satpam: { name: 'Satpam', salary: 1_700_000, minLevel: 4 },
    manajer: { name: 'Manajer', salary: 4_000_000, minLevel: 8 },
  },
  shopGoods: {
    kerupuk: { name: 'Kerupuk kulit', buy: 4_000, sell: 7_000 },
    teh: { name: 'Es teh botol', buy: 3_500, sell: 6_000 },
    sambal: { name: 'Sambal botol', buy: 12_000, sell: 20_000 },
    kopi: { name: 'Kopi sachet', buy: 2_000, sell: 4_000 },
  },
  bills: { rent: 1_500_000, utilitiesBase: 350_000, utilitiesPerSeat: 12_000, taxRate: 0.02 },
  loans: {
    bank: { name: 'Bank', max: 25_000_000, monthlyRate: 0.02, minLevel: 3, minRep: 50 },
    rentenir: { name: 'Rentenir', max: 10_000_000, monthlyRate: 0.10, minLevel: 1, minRep: 0 },
  },
  investments: {
    deposito: { name: 'Deposito', monthlyRate: 0.006, min: 1_000_000 },
    emas: { name: 'Emas batangan', monthlyRate: 0.012, min: 500_000 },
  },
  sideJobs: { energyMax: 3, dailyCap: 6, basePayout: 120_000 },

  menu: {
    batchPortions: 20,
    dapurBatchPortions: 35,
    cookBatchesPerDay: 4,
    elasticity: 1.25,
    priceMinFactor: 0.6,
    priceMaxFactor: 1.8,
    portionsPerSeatDay: 0.85,
    qualityDecay: 0.07,
    qualityFloor: 42,
    juruMasakFloorBonus: 15,
    dapurFloorBonus: 8,
    bahanSpoilage: 0.03,
    sajianSpoilage: 0.18,
    bulkDiscount: { '20': 0, '50': 0.05, '100': 0.1 },
    dishes: {
      telur_dadar: { name: 'Telur Dadar', desc: 'Dadar tebal berbumbu, andalan sejak hari pertama.', emoji: '🍳', color: 0xf2c14e, bahanCost: 4_000, price: 10_000, popularity: 0.9, difficulty: 1, cookMinutes: 30, unlockLevel: 1, unlockRep: 0, unlockCost: 0 },
      ayam_pop: { name: 'Ayam Pop', desc: 'Ayam kampung pucat gurih dengan sambal tomat.', emoji: '🍗', color: 0xe8d9a8, bahanCost: 9_000, price: 18_000, popularity: 1.0, difficulty: 2, cookMinutes: 60, unlockLevel: 1, unlockRep: 0, unlockCost: 0 },
      es_teh: { name: 'Es Teh Manis', desc: 'Teh melati dingin, pelepas dahaga wajib.', emoji: '🧋', color: 0xb5762e, bahanCost: 2_000, price: 6_000, popularity: 1.1, difficulty: 1, cookMinutes: 10, unlockLevel: 2, unlockRep: 0, unlockCost: 500_000 },
      rendang: { name: 'Rendang Sapi', desc: 'Dimasak lama sampai hitam berminyak. Bintang etalase.', emoji: '🥩', color: 0x8a3b1e, bahanCost: 13_000, price: 25_000, popularity: 1.35, difficulty: 4, cookMinutes: 180, unlockLevel: 2, unlockRep: 50, unlockCost: 1_500_000 },
      gulai_ikan: { name: 'Gulai Ikan', desc: 'Kuah santan kuning, asam kandis segar.', emoji: '🐟', color: 0xe5a823, bahanCost: 10_000, price: 19_000, popularity: 0.95, difficulty: 3, cookMinutes: 60, unlockLevel: 3, unlockRep: 0, unlockCost: 1_000_000 },
      teh_talua: { name: 'Teh Talua', desc: 'Teh kocok telur berbusa, khas kedai Minang.', emoji: '🍵', color: 0xd9a441, bahanCost: 4_500, price: 12_000, popularity: 0.8, difficulty: 2, cookMinutes: 15, unlockLevel: 3, unlockRep: 55, unlockCost: 800_000 },
      dendeng: { name: 'Dendeng Balado', desc: 'Daging kering digeprek, sambal merah menyala.', emoji: '🌶️', color: 0xa8261d, bahanCost: 12_000, price: 21_000, popularity: 1.05, difficulty: 3, cookMinutes: 90, unlockLevel: 4, unlockRep: 0, unlockCost: 1_500_000 },
      ayam_bakar: { name: 'Ayam Bakar', desc: 'Dibakar di atas arang, olesan santan pedas.', emoji: '🍖', color: 0xb85c2e, bahanCost: 12_500, price: 24_000, popularity: 1.15, difficulty: 3, cookMinutes: 75, unlockLevel: 5, unlockRep: 60, unlockCost: 2_000_000 },
      soto_padang: { name: 'Soto Padang', desc: 'Kuah bening rempah, paru kering, perkedel.', emoji: '🍲', color: 0xc98a3a, bahanCost: 9_500, price: 20_000, popularity: 1.0, difficulty: 3, cookMinutes: 90, unlockLevel: 6, unlockRep: 0, unlockCost: 2_000_000 },
      gulai_tunjang: { name: 'Gulai Tunjang', desc: 'Kikil empuk kuah kental, menu sultan.', emoji: '🍛', color: 0x9a5a24, bahanCost: 18_000, price: 32_000, popularity: 1.2, difficulty: 5, cookMinutes: 150, unlockLevel: 8, unlockRep: 65, unlockCost: 4_000_000 },
    },
  },
  offlineCapHours: 8,
  offlineRate: 0.5,
} as const
export type AdId = keyof typeof TYCOON.ads
export type ExpansionId = keyof typeof TYCOON.expansions
export type FacilityId = keyof typeof TYCOON.facilities
export type StaffId = keyof typeof TYCOON.staff
export type GoodId = keyof typeof TYCOON.shopGoods
export type BranchId = (typeof TYCOON.branches)[number]['id']
export type SidePlotId = keyof typeof TYCOON.sidePlots
export type DishId = keyof typeof TYCOON.menu.dishes
