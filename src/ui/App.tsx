import { useEffect, useRef, useState } from 'react'
import { TYCOON, type AdId, type ExpansionId, type FacilityId, type GoodId, type StaffId } from '../data/balance'
import { DISH_IDS, MISSIONS, SIDE_PLOT_IDS, capacity, cookBatchesLeft, menuMetrics, monthlyBills, nextGoal, stockAlerts, stockAlertText, wealth } from '../core/tycoon'
import { useGameStore, type Panel } from '../store/game-store'
import { GameCanvas } from '../scenes/GameCanvas'
import { Icon } from './icons'
import { FoodArt, type FoodArtName } from './food-art'
import { useModal } from './use-modal'
import { CookGame } from './CookGames'
import { COOK_GAMES } from '../core/cook-games'
import { nextSpeed } from '../core/time-scale'

export const rp = (n: number) => 'Rp' + Math.round(n).toLocaleString('id-ID')
export const rpShort = (n: number) => n >= 1e9 ? `Rp${(n/1e9).toFixed(2).replace('.',',')}M` : n >= 1e6 ? `Rp${(n/1e6).toFixed(1).replace('.',',')}jt` : n >= 1e3 ? `Rp${Math.round(n/1e3)}rb` : rp(n)
const SORT_SET: FoodArtName[] = ['onion','chili','fish','tomato','egg','cabbage','meat','garlic']
const clock = (m: number) => `${String(Math.floor(m/60)).padStart(2,'0')}.${String(Math.floor(m%60)).padStart(2,'0')}`
// Phase names match warung-scene phaseOf: belanja 06.00-10.00, masak
// 10.00-17.00, jualan 17.00-21.00, malam 21.00-06.00.
const dayPart = (m: number) => m < 360 ? 'malam' : m < 600 ? 'pagi' : m < 1020 ? 'siang' : m < 1260 ? 'sore' : 'malam'

function Title() {
  const [name, setName] = useState('')
  const { newGame, continueGame, hasSave, refreshHasSave, importSave } = useGameStore()
  // If the lazy Phaser chunk cannot load (flaky network, stale cache after a
  // deploy), the backdrop stays empty; say so instead of showing a bare sky.
  const [loadFailed, setLoadFailed] = useState(false)
  useEffect(() => { refreshHasSave() }, [refreshHasSave])
  useEffect(() => {
    const onErr = () => setLoadFailed(true)
    window.addEventListener('resto-load-error', onErr)
    return () => window.removeEventListener('resto-load-error', onErr)
  }, [])
  return (
    <div className="title-screen">
      <div className="backdrop-canvas"><GameCanvas /></div>
      {loadFailed && (
        <div className="load-error" role="alert">
          Kota gagal dimuat. <button onClick={() => location.reload()}>Muat ulang</button>
        </div>
      )}
      <div className="title-card">
        <svg className="gonjong" viewBox="0 0 120 46" aria-hidden="true"><path d="M2 46 Q5 28 10 13 Q15 28 21 29 Q27 28 32 20 Q38 29 46 29 Q54 26 60 2 Q66 26 74 29 Q82 29 88 20 Q93 28 99 29 Q105 28 110 13 Q115 28 118 46 Z" fill="#33241c"/><path d="M2 46 Q5 28 10 13 Q15 28 21 29 Q27 28 32 20 Q38 29 46 29 Q54 26 60 2 Q66 26 74 29 Q82 29 88 20 Q93 28 99 29 Q105 28 110 13 Q115 28 118 46" fill="none" stroke="#e5a823" strokeWidth="2"/><rect x="8" y="40" width="104" height="3" fill="#a8261d"/></svg>
        <h1>Resto<br/>Panai Indah</h1>
        <p>Besarkan resto Padang keluarga jadi juragan kota. Rekrut pelanggan tetap, ambil kas, bangun ekspansi!</p>
        <label>Nama juragan <input value={name} onChange={(e)=>setName(e.target.value)} placeholder="Buyung" maxLength={16}/></label>
        <button className="primary big" onClick={()=>newGame(name)}>Mulai Usaha</button>
        {hasSave && <button className="primary" onClick={continueGame}>Lanjut Usaha</button>}
        <label className="chip file-chip">Impor save<input type="file" accept=".json" onChange={(e)=>{const f=e.target.files?.[0]; if(f) void f.text().then(importSave)}}/></label>
      </div>
    </div>
  )
}

function Hud() {
  const g = useGameStore((s)=>s.game); const panel = useGameStore((s)=>s.panel)
  const setPanel = useGameStore((s)=>s.setPanel); const collect = useGameStore((s)=>s.collect)
  const speed = useGameStore((s)=>s.speed); const setSpeed = useGameStore((s)=>s.setSpeed)
  const paused = useGameStore((s)=>s.paused); const setPaused = useGameStore((s)=>s.setPaused)
  const noti = useGameStore((s)=>s.noti)
  const unread = noti.reduce((a,n)=>a+(n.read?0:1),0)
  if (!g) return null
  const bills = monthlyBills(g).reduce((a,b)=>a+b.amount,0)
  const xpPct = Math.min(100, g.xp / TYCOON.xpForLevel(g.level) * 100)
  const nav = (p: Panel, icon: string, label: string, badge = 0) => (
    <button key={p} className={`nav-step ${panel===p?'active':''}`} onClick={()=>setPanel(panel===p?'none':p)}>
      <Icon name={icon}/><small>{label}</small>{badge>0 && <em className="badge">{badge}</em>}
    </button>
  )
  const rail = (p: Panel, icon: string, label: string, badge = 0) => (
    <button key={p} className={`rail-btn ${panel===p?'active':''}`} onClick={()=>setPanel(panel===p?'none':p)}>
      <Icon name={icon}/><small>{label}</small>{badge>0 && <em className="badge">{badge}</em>}
    </button>
  )
  return (<>
    <div className="top-pill">
      <div className="brand-pill"><b>RESTO PANAI INDAH</b><small>Lv {g.level} · {g.name}</small>
        <span className="xp-bar"><div style={{width:`${xpPct}%`}}/></span></div>
      <div className="pill-stats">
        <span className="clock"><small>Bulan {g.month} · Hari {g.totalDays + 1}</small><b>{clock(g.minute)}</b><i>{dayPart(g.minute)}</i></span>
        <span><small>Reputasi</small>{Math.round(g.reputation)}</span>
        <span className="gold"><small>Kas</small>{rpShort(g.cash)}</span>
        <span><small>Kekayaan</small>{rpShort(wealth(g))}</span>
        <span><small>Tagihan</small>{rpShort(bills)}</span>
        <span><small>Bintang</small>{g.bintang}</span>
        <span><small>Energi</small>{g.energy}/3</span>
        <button className="noti-btn" onClick={()=>setPanel(panel==='noti'?'none':'noti')}
          aria-label={unread?`Notifikasi, ${unread} belum dibaca`:'Notifikasi'}>
          <Icon name="bell"/>
          {unread>0 && <em className="badge">{unread>9?'9+':unread}</em>}
        </button>
      </div>
    </div>
    <div className="tips-pill">{nextGoal(g)}</div>
    <div className="rail rail-left">
      {rail('missions','flag','Misi')}
      {rail('map','map','Cabang')}
      {rail('menu','menu','Menu')}
    </div>
    <div className="rail rail-right">
      <button className="rail-btn collect-btn" onClick={collect}><Icon name="cash"/><small>Ambil Kas</small><small>{rpShort(g.collectable)}</small></button>
      {rail('jobs','briefcase','Kerja')}
      {rail('messages','chat','Pesan', g.event?1:0)}
      {rail('shop','cart','Stok')}
      {rail('loans','bank','Pinjam')}
      {rail('invest','chart','Invest')}
    </div>
    <div className="bottom-nav">
      {nav('none','home','Resto')}
      {nav('candidates','users','Calon', g.candidates.length)}
      {nav('dishes','bowl','Menu', stockAlerts(g).filter(a=>a.level==='empty').length)}
      {nav('assets','box','Aset')}
      {nav('finance','wallet','Keuangan')}
      <button className="nav-step" onClick={()=>setSpeed(nextSpeed(speed))} disabled={paused}
        aria-label={`Kecepatan waktu x${speed}`}><Icon name="fast"/><small>x{speed}</small></button>
      <button className="nav-step" onClick={()=>setPaused(!paused)}><Icon name={paused?'play':'pause'}/><small>{paused?'Jalan':'Jeda'}</small></button>
    </div>
  </>)
}

function Candidates() {
  const g = useGameStore((s)=>s.game); const accept = useGameStore((s)=>s.accept); const reject = useGameStore((s)=>s.reject); const buyAd = useGameStore((s)=>s.buyAd)
  if (!g) return null
  return <div className="panel"><h2>Calon Pelanggan Tetap</h2>
    <p>Meja terisi {g.regulars.length}/{capacity(g)}. Pelanggan tetap bayar langganan tiap hari.</p>
    <div className="card-grid">
      {g.candidates.map((c)=><div key={c.id} className="cand-card">
        <b>{c.name}</b> · {c.persona}<br/>
        <span className="tag gold">Budget {rpShort(c.budget)}/bln</span>
        {c.traits.map((t)=><span key={t} className="tag">{t}</span>)}
        <span className="tag">Sabar {c.patienceDays} hari</span>
        <div className="row wrap"><button className="primary small" onClick={()=>accept(c.id)}>Terima</button>
        <button className="chip" onClick={()=>reject(c.id)}>Tolak</button></div>
      </div>)}
      {g.candidates.length===0 && <p>Belum ada calon. Pasang iklan!</p>}
    </div>
    <h3>Iklan</h3>
    {(Object.entries(TYCOON.ads) as [AdId, typeof TYCOON.ads[AdId]][]).map(([id,ad])=>
      <div key={id} className={`row ${g.level<ad.minLevel?'locked':''}`}><span className="grow"><b>{ad.name}</b><br/><small>{rp(ad.cost)} · {ad.days} hari{g.ads[id]?` · aktif ${g.ads[id]} hari`:''}{g.level<ad.minLevel?` · Lv ${ad.minLevel}`:''}</small></span>
      <button className="primary small" disabled={g.level<ad.minLevel||g.cash<ad.cost} onClick={()=>buyAd(id)}>Pasang</button></div>)}
    <h3>Pelanggan tetap ({g.regulars.length})</h3>
    {g.regulars.slice(0,10).map((r)=><div key={r.id} className="row"><span className="grow"><b>{r.name}</b> · {rpShort(r.budget)}/bln{r.revealed?` · ${r.hidden}`:''}</span><span className="tag">Senang {Math.round(r.happiness)}</span></div>)}
  </div>
}


function Dishes() {
  const g = useGameStore((s)=>s.game)
  const unlockDish = useGameStore((s)=>s.unlockDish)
  const setDishPrice = useGameStore((s)=>s.setDishPrice)
  const buyBahan = useGameStore((s)=>s.buyBahan)
  const startCook = useGameStore((s)=>s.startCook)
  if (!g) return null
  const mm = menuMetrics(g)
  const batchesLeft = cookBatchesLeft(g)
  return <div className="panel"><h2>Menu Makanan & Dapur</h2>
    <p>{mm.variety} menu terbuka · kualitas rata-rata <b>{Math.round(mm.avgQuality)}/100</b> · indeks harga <b>x{mm.priceIndex.toFixed(2)}</b>
    · sajian di etalase <b>{Math.floor(mm.availablePortions)} porsi</b> · bahan <b>{Math.floor(mm.bahanPortions)} porsi</b></p>
    <p>Harga naik = margin naik tapi pembeli berkurang. Kualitas tinggi menaikkan reputasi & budget pelanggan.
    Dapur bisa masak <b>{batchesLeft} batch lagi</b> hari ini{g.staff.includes('juruMasak')?' · juru masak auto-masak tiap pagi':''}
    {g.facilities.includes('dapur')?' · dapur besar: batch 35 porsi':''}.</p>
    {mm.stockout && <p className="warn">Etalase kosong! Beli bahan lalu masak, pelanggan pulang kecewa.</p>}
    {stockAlerts(g).map((a)=><p key={`${a.dish}-${a.kind}`} className="warn"><Icon name="alert"/> {stockAlertText(a)}</p>)}
    <div className="dish-grid">
    {DISH_IDS.map((id)=>{
      const d = TYCOON.menu.dishes[id]; const m = g.menu[id]
      if (!m.unlocked) {
        const can = g.level>=d.unlockLevel && g.reputation>=d.unlockRep && g.cash>=d.unlockCost
        return <div key={id} className="cand-card dish-card locked">
          <div className="dish-head"><FoodArt name={id} className="dish-art" />
            <span className="grow"><b>{d.name}</b><br/><small>{d.desc}</small></span>
            <span className="tag">Terkunci</span></div>
          <div className="row wrap">
            <span className="tag">Lv {d.unlockLevel}</span>
            {d.unlockRep>0 && <span className="tag">Reputasi {d.unlockRep}</span>}
            <span className="tag gold">Buka {rpShort(d.unlockCost)}</span>
            <span className="tag">Harga dasar {rp(d.price)}</span>
          </div>
          <button className="primary small" disabled={!can} onClick={()=>unlockDish(id)}>
            {g.level<d.unlockLevel?`Butuh Lv ${d.unlockLevel}`:g.reputation<d.unlockRep?`Butuh reputasi ${d.unlockRep}`:g.cash<d.unlockCost?'Kas kurang':`Buka Menu ${rpShort(d.unlockCost)}`}
          </button>
        </div>
      }
      const margin = m.price - d.bahanCost
      const minP = Math.round(d.price*TYCOON.menu.priceMinFactor/500)*500
      const maxP = Math.round(d.price*TYCOON.menu.priceMaxFactor/500)*500
      return <div key={id} className="cand-card dish-card">
        <div className="dish-head"><FoodArt name={id} className="dish-art" />
          <span className="grow"><b>{d.name}</b><br/><small>{d.desc}</small></span>
          <span className="tag gold">{m.sajian>=1?`${Math.floor(m.sajian)} porsi`:'Habis'}</span></div>
        <div className="bar-row"><span>Kualitas</span>
          <span className="quality-bar"><span style={{width:`${Math.round(m.quality)}%`}}/></span>
          <b>{Math.round(m.quality)}</b></div>
        <div className="row wrap">
          <span className="tag">Bahan {Math.floor(m.bahan)} porsi</span>
          <span className="tag">Modal {rp(d.bahanCost)}/porsi</span>
          <span className="tag">Margin {rp(margin)}</span>
          <span className="tag">Populer {Math.max(1,Math.round(d.popularity*2))}/2</span>
        </div>
        <div className="price-row">
          <span>Harga</span>
          <button className="chip" aria-label={`Turunkan harga ${d.name}`} onClick={()=>setDishPrice(id, m.price-500)}>−</button>
          <input type="range" min={minP} max={maxP} step={500} value={m.price}
            aria-label={`Harga ${d.name}`} onChange={(e)=>setDishPrice(id, Number(e.target.value))}/>
          <button className="chip" aria-label={`Naikkan harga ${d.name}`} onClick={()=>setDishPrice(id, m.price+500)}>+</button>
          <b>{rp(m.price)}</b>
        </div>
        <div className="row wrap">
          <button className="chip" onClick={()=>buyBahan(id,20)}>Bahan +20 · {rpShort(d.bahanCost*20)}</button>
          <button className="chip" onClick={()=>buyBahan(id,50)}>+50 diskon 5%</button>
          <button className="chip" onClick={()=>buyBahan(id,100)}>+100 diskon 10%</button>
          <button className="primary small" disabled={m.bahan<5||batchesLeft<=0} onClick={()=>startCook(id)}>
            Masak {g.facilities.includes('dapur')?35:20} porsi · {COOK_GAMES[id].title}
          </button>
        </div>
      </div>
    })}
    </div>
  </div>
}

function Assets() {
  const g = useGameStore((s)=>s.game); const build = useGameStore((s)=>s.build); const buySidePlot = useGameStore((s)=>s.buySidePlot); const buyFacility = useGameStore((s)=>s.buyFacility); const toggleStaff = useGameStore((s)=>s.toggleStaff); const maintain = useGameStore((s)=>s.maintain)
  if (!g) return null
  return <div className="panel"><h2>Aset & Fasilitas</h2>
    <p>Kapasitas {capacity(g)} meja · Tukang {g.constructions.length}/{g.workers} proyek</p>
    <h3>Ekspansi</h3>
    {(Object.entries(TYCOON.expansions) as [ExpansionId, typeof TYCOON.expansions[ExpansionId]][]).map(([id,ex])=>{
      const done = g.built.includes(id); const prog = g.constructions.find((c)=>c.id===id)
      return <div key={id} className={`row ${g.level<ex.minLevel&&!done?'locked':''}`}><span className="grow"><b>{ex.name}</b><br/><small>{rp(ex.cost)} · +{ex.capacity} meja · {ex.buildDays} hari{g.level<ex.minLevel?` · Lv ${ex.minLevel}`:''}</small></span>
      {done?<span className="tag gold">Selesai</span>:prog?<span className="tag">Dibangun · {prog.daysLeft} hari</span>:
      <button className="primary small" disabled={g.level<ex.minLevel||g.cash<ex.cost} onClick={()=>build(id)}>Bangun</button>}</div>})}
    <h3>Beli bangunan sebelah — teras meja luar</h3>
    <p>Bangunan persis di samping resto bisa dibeli: direnovasi jadi teras terbuka, pelanggan duduk makan di luar, resto makin besar.</p>
    {SIDE_PLOT_IDS.map((id)=>{
      const def = TYCOON.sidePlots[id]; const plot = g.sidePlots[id]
      return <div key={id} className={`row ${g.level<def.minLevel&&plot.status==='neighbour'?'locked':''}`}>
        <span className="grow"><b>{def.name}</b><br/>
        <small>{rp(def.cost)} · renovasi {def.buildDays} hari · +{def.capacity} meja luar · ±{rpShort(def.incomePerDay)}/hari · operasional {rpShort(def.upkeep)}/bln{g.level<def.minLevel?` · Lv ${def.minLevel}`:''}</small></span>
        {plot.status==='open'?<span className="tag gold">Teras buka</span>:plot.status==='building'?<span className="tag">Renovasi · {plot.daysLeft} hari</span>:
        <button className="primary small" disabled={g.level<def.minLevel||g.cash<def.cost} onClick={()=>buySidePlot(id)}>Beli & Renovasi</button>}
      </div>})}
    <h3>Fasilitas</h3>
    {(Object.entries(TYCOON.facilities) as [FacilityId, typeof TYCOON.facilities[FacilityId]][]).map(([id,f])=>
      <div key={id} className={`row ${g.level<f.minLevel?'locked':''}`}><span className="grow"><b>{f.name}</b><br/><small>{rp(f.cost)} · rawat {rpShort(f.upkeep)}/bln · rep +{f.rep}{g.level<f.minLevel?` · Lv ${f.minLevel}`:''}</small></span>
      {g.facilities.includes(id)?<span className="tag gold">Ada</span>:
      <button className="primary small" disabled={g.level<f.minLevel||g.cash<f.cost} onClick={()=>buyFacility(id)}>Beli</button>}</div>)}
    <h3>Karyawan</h3>
    {(Object.entries(TYCOON.staff) as [StaffId, typeof TYCOON.staff[StaffId]][]).map(([id,st])=>
      <div key={id} className={`row ${g.level<st.minLevel?'locked':''}`}><span className="grow"><b>{st.name}</b><br/><small>Gaji {rpShort(st.salary)}/bln{st.minLevel>g.level?` · Lv ${st.minLevel}`:''}</small></span>
      <button className="chip" disabled={g.level<st.minLevel} onClick={()=>toggleStaff(id)}>{g.staff.includes(id)?'Berhentikan':'Rekrut'}</button></div>)}
    <h3>Kondisi resto</h3>
    <p>Kepuasan {Math.round(g.happiness)} · Kebersihan {Math.round(g.cleanliness)} · Keamanan {Math.round(g.security)} · Kondisi {Math.round(g.condition)}</p>
    <div className="row wrap"><button className="chip" onClick={()=>maintain('clean')}>Bersih-bersih {rpShort(100000)}</button>
    <button className="chip" onClick={()=>maintain('repair')}>Perbaikan {rpShort(300000)}</button></div>
  </div>
}

function Finance() {
  const g = useGameStore((s)=>s.game); if (!g) return null
  const bills = monthlyBills(g)
  return <div className="panel"><h2>Keuangan</h2>
    <div className="row"><span className="grow">Kas</span><b>{rp(g.cash)}</b></div>
    <div className="row"><span className="grow">Belum diambil</span><b>{rp(g.collectable)}</b></div>
    <div className="row"><span className="grow">Kekayaan bersih</span><b>{rp(wealth(g))}</b></div>
    <div className="row"><span className="grow">Pemasukan bulan ini</span><b>{rp(g.monthIncome)}</b></div>
    <div className="row"><span className="grow">Indeks harga menu</span><b>x{menuMetrics(g).priceIndex.toFixed(2)}</b></div>
    <div className="row"><span className="grow">Kualitas masakan rata-rata</span><b>{Math.round(menuMetrics(g).avgQuality)}/100</b></div>
    <div className="row"><span className="grow">Porsi terjual (total)</span><b>{Math.round(g.stats.portionsSold).toLocaleString('id-ID')}</b></div>
    <h3>Tagihan akhir bulan</h3>
    {bills.map((b)=><div key={b.label} className="row"><span className="grow">{b.label}</span><span>{rp(b.amount)}</span></div>)}
    <div className="row"><span className="grow"><b>Total</b></span><b>{rp(bills.reduce((a,b)=>a+b.amount,0))}</b></div>
  </div>
}

function Missions() {
  const g = useGameStore((s)=>s.game); const claim = useGameStore((s)=>s.claimMission); const claimLogin = useGameStore((s)=>s.claimLogin)
  if (!g) return null
  return <div className="panel"><h2>Misi & Target</h2>
    {MISSIONS.map((m)=>{ const key=`${m.id}-${m.scope==='Harian'?g.totalDays:Math.floor(g.totalDays/7)}`; const done=m.get(g)>=m.target; const claimed=g.missionsClaimed.includes(key)
      return <div key={m.id} className="row"><span className="grow"><span className="tag">{m.scope}</span> {m.text}<br/><small>{Math.min(m.get(g),m.target).toLocaleString('id-ID')}/{m.target.toLocaleString('id-ID')} · hadiah {rpShort(m.reward)}</small></span>
      <button className="primary small" disabled={!done||claimed} onClick={()=>claim(m.id)}>{claimed?'Sudah':'Klaim'}</button></div>})}
    <h3>Bonus login</h3>
    <p>Hari login tercatat: {g.loginDays.length} · sudah klaim: {g.loginClaimed}</p>
    <button className="primary small" onClick={claimLogin}>Klaim bonus login</button>
    <h3>Pencapaian</h3>
    <p>Pelanggan diterima {g.stats.accepted} · Kas terkumpul {rpShort(g.stats.collectedTotal)} · Bulan ditutup {g.stats.monthsClosed} · Kerja sampingan {g.stats.jobsDone}x</p>
  </div>
}

function Shop() {
  const g = useGameStore((s)=>s.game); const restock = useGameStore((s)=>s.restock); const toggleKeeper = useGameStore((s)=>s.toggleKeeper)
  if (!g) return null
  return <div className="panel"><h2>Warung Mini</h2><p>Stok terjual tiap hari, untung masuk kas terkumpul.</p>
    {(Object.entries(TYCOON.shopGoods) as [GoodId, typeof TYCOON.shopGoods[GoodId]][]).map(([id,good])=>
      <div key={id} className="row"><span className="grow"><b>{good.name}</b><br/><small>Stok {g.shop[id]} · beli {rp(good.buy)} jual {rp(good.sell)}</small></span>
      <button className="primary small" onClick={()=>restock(id)}>+20</button></div>)}
    <div className="row"><span className="grow">Penjaga auto-restock</span><button className="chip" onClick={toggleKeeper}>{g.shopKeeper?'Aktif':'Nonaktif'}</button></div>
  </div>
}

function Loans() {
  const g = useGameStore((s)=>s.game); const take = useGameStore((s)=>s.takeLoan); const repay = useGameStore((s)=>s.repayLoan)
  if (!g) return null
  return <div className="panel"><h2>Pinjaman</h2>
    {(['bank','rentenir'] as const).map((k)=>{ const d=TYCOON.loans[k]; return <div key={k} className="cand-card">
      <b>{d.name}</b> · bunga {d.monthlyRate*100}%/bln · maks {rpShort(d.max)}<br/>
      <span className="tag gold">Utang {rp(g.loans[k])}</span>
      {g.level<d.minLevel||g.reputation<d.minRep ? <span className="tag">Syarat Lv {d.minLevel} & rep {d.minRep}</span>:null}
      <div className="row wrap"><button className="primary small" onClick={()=>take(k, k==='bank'?5_000_000:2_000_000)}>Pinjam {k==='bank'?'5jt':'2jt'}</button>
      <button className="chip" onClick={()=>repay(k)}>Bayar 1jt</button></div></div>})}
    <p className="warn">Hati-hati: 3 bulan rugi beruntun + kas minus = aset disita!</p></div>
}

function Invest() {
  const g = useGameStore((s)=>s.game); const invest = useGameStore((s)=>s.invest); const withdraw = useGameStore((s)=>s.withdraw)
  if (!g) return null
  return <div className="panel"><h2>Investasi</h2>
    {(['deposito','emas'] as const).map((k)=>{ const d=TYCOON.investments[k]; return <div key={k} className="cand-card">
      <b>{d.name}</b> · ±{(d.monthlyRate*100).toFixed(1)}%/bln<br/><span className="tag gold">Saldo {rp(g.investments[k])}</span>
      <div className="row wrap"><button className="primary small" onClick={()=>invest(k,1_000_000)}>Taruh 1jt</button>
      <button className="chip" onClick={()=>withdraw(k)}>Cairkan semua</button></div></div>})}</div>
}

function Jobs() {
  const g = useGameStore((s)=>s.game); const startJob = useGameStore((s)=>s.startJob)
  if (!g) return null
  return <div className="panel"><h2>Kerja Sampingan</h2>
    <p>Energi {g.energy}/3 · hari ini {g.daily.jobs}/6. Bayaran dasar {rp(TYCOON.sideJobs.basePayout)}.</p>
    <div className="card-grid">
      <button className="primary" onClick={()=>startJob('marker')}>Masak Kilat (stop di hijau)</button>
      <button className="primary" onClick={()=>startJob('sort')}>Sortir Bahan (klik yang beda)</button>
    </div></div>
}

function Messages() {
  const g = useGameStore((s)=>s.game); const choose = useGameStore((s)=>s.chooseEvent)
  if (!g) return null
  return <div className="panel"><h2>Pesan Pelanggan</h2>
    {g.event ? <div className="cand-card"><b>{g.event.from}</b><p>“{g.event.text}”</p>
      <div className="card-grid"><button className="primary small" onClick={()=>choose('a')}>{g.event.a}</button>
      <button className="chip" onClick={()=>choose('b')}>{g.event.b}</button></div></div>
    : <p>Belum ada pesan. Pelanggan akan chat sesekali.</p>}</div>
}

function NotiPanel() {
  const noti = useGameStore((s)=>s.noti); const readNoti = useGameStore((s)=>s.readNoti)
  const unread = noti.reduce((a,n)=>a+(n.read?0:1),0)
  return <div className="panel"><h2>Notifikasi</h2>
    <div className="row"><span className="grow">{unread?`${unread} belum dibaca`:'Semua sudah dibaca'}</span>
      <button className="chip" disabled={!unread} onClick={()=>readNoti()}>Tandai semua dibaca</button></div>
    {noti.length===0 && <p>Belum ada notifikasi. Stok habis, pelanggan datang, dan kejadian usaha akan muncul di sini.</p>}
    <div className="noti-list">
      {noti.map((n)=><button key={n.id} className={`noti-item ${n.read?'read':'unread'} tone-${n.tone}`}
        onClick={()=>readNoti(n.id)} aria-label={`${n.title}${n.read?' (sudah dibaca)':' (belum dibaca)'}`}>
        <span className="noti-dot" aria-hidden="true"/>
        <span className="noti-text"><b>{n.title}</b>{n.body && <small>{n.body}</small>}</span>
        <small className="noti-day">Hari {n.day+1}</small>
      </button>)}
    </div>
  </div>
}

function MenuPanel() {
  const { exportSave, importSave, settings, setSettings, newGame } = useGameStore()
  const download = () => { const t=exportSave(); if(!t) return; const a=document.createElement('a'); a.href=URL.createObjectURL(new Blob([t],{type:'application/json'})); a.download='resto-panai-indah-save.json'; a.click() }
  return <div className="panel"><h2>Menu</h2>
    <div className="card-grid">
      <button className="chip" onClick={download}>Ekspor save</button>
      <label className="chip file-chip">Impor save<input type="file" accept=".json" onChange={(e)=>{const f=e.target.files?.[0]; if(f) void f.text().then(importSave)}}/></label>
      <button className="chip" onClick={()=>setSettings({...settings, music:!settings.music})}>Musik: {settings.music?'Nyala':'Mati'}</button>
      <button className="chip" onClick={()=>setSettings({...settings, sfx:!settings.sfx})}>Suara: {settings.sfx?'Nyala':'Mati'}</button>
      <button className="chip" onClick={()=>{ if(window.confirm('Mulai usaha baru? Progres hilang.')) newGame('') }}>Mulai baru</button>
    </div></div>
}

function MapPanel() {
  const g = useGameStore((s)=>s.game); const buyBranch = useGameStore((s)=>s.buyBranch); if (!g) return null
  const open = g.branches.filter((b)=>b.status==='open').length
  return <div className="panel"><h2>Peta & Cabang</h2>
    <p>Resto utama — kapasitas {capacity(g)} meja · Cabang buka {open}/{g.branches.length}</p>
    {g.built.map((id)=><p key={id}>{TYCOON.expansions[id].name} — selesai</p>)}
    {g.constructions.map((c)=><p key={c.id}>{TYCOON.expansions[c.id].name} — {c.daysLeft} hari lagi</p>)}
    <h3>Bangunan rusak calon cabang</h3>
    <p>Beli bangunan rusak di kota, renovasi, lalu buka jadi cabang: tambah meja + pemasukan harian.</p>
    {TYCOON.branches.map((def)=>{
      const b = g.branches.find((x)=>x.id===def.id)
      const n = g.branches.filter((x)=>x.status==='open').findIndex((x)=>x.id===def.id)+1
      return <div key={def.id} className={`row ${g.level<def.minLevel&&b?.status==='broken'?'locked':''}`}>
        <span className="grow"><b>{b?.status==='open'?`Cabang ${n} · ${def.area}`:def.name}</b><br/>
        <small>{rp(def.cost)} · renovasi {def.buildDays} hari · +{def.capacity} meja · ±{rpShort(def.incomePerDay)}/hari · operasional {rpShort(def.upkeep)}/bln{g.level<def.minLevel?` · Lv ${def.minLevel}`:''}</small></span>
        {b?.status==='open'?<span className="tag gold">Buka</span>:b?.status==='building'?<span className="tag">Renovasi · {b.daysLeft} hari</span>:
        <button className="primary small" disabled={g.level<def.minLevel||g.cash<def.cost} onClick={()=>buyBranch(def.id)}>Beli & Renovasi</button>}
      </div>})}
  </div>
}

function SortGame() {
  const finish = useGameStore((s)=>s.finishJob)
  const [round, setRound] = useState(0); const [score, setScore] = useState(0); const [left, setLeft] = useState(35)
  // 8 of the 9 slots show the same ingredient; one shows a different
  // one. The odd slot moves each round, so "click the different one" is
  // actually solvable instead of being a guess between nine unique icons.
  const base = SORT_SET[round % SORT_SET.length] ?? 'onion'
  const oddItem = SORT_SET[(round + 3) % SORT_SET.length] ?? 'chili'
  const odd = (round*3+1)%9
  // score used to be a dependency, so every pick restarted the 35s timer.
  // Read it through a ref and finish only once (the timer and the last
  // round could both call finish).
  const scoreRef = useRef(0); scoreRef.current = score
  const finished = useRef(false)
  const end = (s:number) => { if (finished.current) return; finished.current = true; finish(s) }
  useEffect(()=>{ const t=setInterval(()=>setLeft((l)=>{ if(l<=1){ clearInterval(t); end(scoreRef.current); return 0 } return l-1 }),1000); return ()=>clearInterval(t) },[finish])
  const pick = (i:number)=>{ if(finished.current) return; const s=score+(i===odd?4:0); setScore(s); if(round>=4) end(s); else setRound(round+1) }
  const { ref, dialogProps } = useModal<HTMLDivElement>(() => finish(score))
  return <div className="modal-backdrop"><div className="modal" {...dialogProps} aria-labelledby="sort-title" ref={ref}><h2 id="sort-title">Sortir Bahan</h2>
    <p>Klik bahan yang berbeda! Sisa {left} detik · skor {score}</p>
    <div className="sort-grid">{[0,1,2,3,4,5,6,7,8].map((i)=>
      <button key={i} onClick={()=>pick(i)} aria-label={i===odd?`Bahan berbeda: ${oddItem}`:`Bahan sama: ${base}`}>
        <FoodArt name={i===odd?oddItem:base} />
      </button>)}</div>
  </div></div>
}

function Closing() {
  const g = useGameStore((s)=>s.game); const dismiss = useGameStore((s)=>s.dismissClosing)
  if (!g?.closingPending || !g.lastClosing) return null
  const c = g.lastClosing
  const { ref, dialogProps } = useModal<HTMLDivElement>(() => dismiss(0))
  return <div className="modal-backdrop"><div className="modal" {...dialogProps} aria-labelledby="closing-title" ref={ref}><h2 id="closing-title">Tutup Buku Bulan {c.month}</h2>
    <div className="row"><span className="grow">Pemasukan</span><b>{rp(c.income)}</b></div>
    {c.bills.map((b)=><div key={b.label} className="row"><span className="grow">{b.label}</span><span>-{rp(b.amount)}</span></div>)}
    <div className="row"><span className="grow"><b>Untung bersih</b></span><b className={c.profit<0?'warn':''}>{rp(c.profit)}</b></div>
    <p>Reputasi {c.reputation} · Kekayaan {rp(c.wealth)}{c.seized?' · Aset disita karena rugi terus!':''}</p>
    <p>Atur semua harga menu bulan depan? (detail per menu di Menu Makanan)</p>
    <div className="row wrap" style={{justifyContent:'center'}}>
      <button className="chip" onClick={()=>dismiss(-0.05)}>Turun 5%</button>
      <button className="primary small" onClick={()=>dismiss(0)}>Tetap</button>
      <button className="chip" onClick={()=>dismiss(0.05)}>Naik 5%</button>
    </div></div></div>
}

export function App() {
  const screen = useGameStore((s)=>s.screen); const panel = useGameStore((s)=>s.panel)
  const setPanel = useGameStore((s)=>s.setPanel)
  const autoContinue = useGameStore((s)=>s.autoContinue)
  // Returning player with a save: straight into the game, no name ask.
  useEffect(()=>{ autoContinue() },[autoContinue])
  const toasts = useGameStore((s)=>s.toasts); const minigame = useGameStore((s)=>s.minigame)
  const tickReal = useGameStore((s)=>s.tickReal); const saveWarning = useGameStore((s)=>s.saveWarning); const savedAt = useGameStore((s)=>s.savedAt)
  const last = useRef(performance.now())
  useEffect(()=>{
    // No 5s cap: a background tab's timer fires rarely, and dropping
    // the rest would stop progress exactly when the game is closed or
    // minimised. tickReal slices long gaps internally. While the page
    // is hidden the shop earns at the offline rate, so leaving it open
    // in the background is possible but pays half.
    const step = () => {
      const now = performance.now()
      const dt = Math.max(0, (now - last.current) / 1000)
      last.current = now
      tickReal(Math.min(dt, 8 * 3600))
    }
    const t = setInterval(step, 500)
    const onVis = () => { if (document.visibilityState === 'visible') step() }
    const onHide = () => { step(); useGameStore.getState().flushSave?.() }
    document.addEventListener('visibilitychange', onVis)
    window.addEventListener('pagehide', onHide)
    window.addEventListener('beforeunload', onHide)
    return ()=>{ clearInterval(t); document.removeEventListener('visibilitychange', onVis); window.removeEventListener('pagehide', onHide); window.removeEventListener('beforeunload', onHide) }
  },[tickReal])
  if (screen==='title') return <><Title/><Toasts toasts={toasts}/></>
  return <div className="game-screen">
    <div className="canvas-slot"><GameCanvas/></div>
    <Hud/>
    {saveWarning && <div className="save-banner">Progres nggak tersimpan — ekspor save dari Menu.</div>}
    {!saveWarning && savedAt > 0 && <div className="save-note" aria-live="polite">Tersimpan otomatis</div>}
    {panel!=='none' && <div className="action-area">
      <button className="panel-close" aria-label="Tutup panel" onClick={()=>setPanel('none')}><Icon name="close"/></button>
      {panel==='dishes' && <Dishes/>}{panel==='candidates' && <Candidates/>}{panel==='assets' && <Assets/>}{panel==='finance' && <Finance/>}
      {panel==='missions' && <Missions/>}{panel==='shop' && <Shop/>}{panel==='loans' && <Loans/>}
      {panel==='invest' && <Invest/>}{panel==='jobs' && <Jobs/>}{panel==='messages' && <Messages/>}
      {panel==='menu' && <MenuPanel/>}{panel==='map' && <MapPanel/>}{panel==='noti' && <NotiPanel/>}
    </div>}
    {minigame==='sort' && <SortGame/>}
    {minigame==='cook' && <CookGame/>}
    <Closing/>
    <Toasts toasts={toasts}/>
  </div>
}
function Toasts({toasts}:{toasts:{id:number;text:string}[]}) {
  // Announce every toast to screen readers: events like stock alerts and
  // "Selamat datang" carry information with no other accessible cue.
  return <div className="toasts" role="status" aria-live="polite">{toasts.map((t)=><div key={t.id} className="toast">{t.text}</div>)}</div>
}
