/**
 * Street traffic simulation (presentation only).
 *
 * Spatial rule, in grid tiles (see city.ts / actors.ts):
 * - Roads doubled: main asphalt gy 6.9-12.4 (5.5 tiles), centreline gy 9.65;
 *   cross asphalt gx 14.8-20.2 (5.4), centreline gx 17.5. Indonesia drives
 *   on the left, so eastbound uses the north lane, westbound the south.
 * - Car footprint 2.08 long x 0.98 wide (compact hatchback), bike
 *   1.48 x 0.44 (compact matic, clearly smaller than the car).
 * - One moving lane per direction plus parking bays on both kerbs, never
 *   two vehicles abreast in a lane: main parked gy 7.4 / 11.9, eastbound
 *   gy 8.7, westbound gy 10.6 (rows clear each other by 0.3+ tiles);
 *   cross parked gx 15.3 / 19.7, southbound gx 16.25, northbound gx 18.75.
 * - Same-lane vehicles keep a follow gap (brake for the leader), and
 *   junctions are single-route at a time (per-junction claim): a vehicle
 *   approaching any junction reserves the network for its route,
 *   conflicting traffic stops at its stop line until the holder's last
 *   vehicle has cleared. Waiting vehicles sit 0.35 tiles clear of the
 *   crossing lane's footprint. Routes: main, cross, west cross street,
 *   north + south ring roads — each lane crosses 2-3 junctions.
 */

export type Route = 'main' | 'cross' | 'west' | 'north' | 'south' | 'riverside'
export type VehicleKind = 'bike' | 'car'

export interface Lane {
  id: string
  route: Route
  axis: 'x' | 'y'
  dir: 1 | -1
  /** Fixed gy for main-road lanes, fixed gx for cross-road lanes. */
  fixed: number
  /** Route length in tiles; positions wrap around it. */
  length: number
  /** Grid coordinate along the axis at s = 0. */
  origin: number
  /** Every junction this lane crosses, in travel order. */
  junctions: { id: string; stopS: number; entryS: number; exitS: number }[]
}

export interface Vehicle {
  lane: Lane
  kind: VehicleKind
  color: number
  /** Distance along the lane, tiles, in [0, lane.length). */
  s: number
  /** Current speed, tiles per second. */
  v: number
  cruise: number
}

export interface TrafficState {
  vehicles: Vehicle[]
  /** Route holding each junction, keyed by junction id (route pair). */
  claims: Record<string, Route>
}

/** Half-length of the ground footprint (shadow) per kind, tiles. */
export const HALF_LEN: Record<VehicleKind, number> = { bike: 0.74, car: 1.04 }

const BRAKE = 3.2 // tiles/s^2
const ACCEL = 1.6 // tiles/s^2
const MIN_GAP = 0.8 // bumper-to-bumper follow gap, tiles
/** Centre distance before the stop line at which a vehicle requests the junction. */
const APPROACH = 3.1

/**
 * Lane factory. `junctions` are asphalt ranges [a, b] on the travel axis
 * (gx for x lanes, gy for y lanes); stop/entry/exit centre positions are
 * derived from the vehicle half-length so the front bumper stops 0.35
 * tiles clear of the crossing asphalt.
 */
function makeLane(id: string, route: Route, axis: 'x' | 'y', dir: 1 | -1, fixed: number,
  origin: number, length: number, junctions: [number, number, Route][]): Lane {
  const half = 1.04
  const js = junctions.map(([a, b, other]) => {
    const entryS = dir === 1 ? a - half - origin : origin - b - half
    const exitS = dir === 1 ? b + half - origin : origin - a + half
    return { id: [route, other].sort().join(':'), stopS: entryS - 0.35, entryS, exitS }
  }).sort((p, q) => p.stopS - q.stopS)
  return { id, route, axis, dir, fixed, length, origin, junctions: js }
}

// Road network (city.ts): main gy 6.9-12.4, cross gx 14.8-20.2,
// west cross street gx -24.8..-19.4, north ring gy -23..-17.6,
// south ring gy 40..45.4. One moving lane per direction + parking bays.
const MAIN_J: [number, number, Route][] = [[-24.8, -19.4, 'west'], [14.8, 20.2, 'cross']]
const CROSS_J: [number, number, Route][] = [[-23, -17.6, 'north'], [6.9, 12.4, 'main'], [19.8, 22.6, 'riverside'], [40, 45.4, 'south']]
const WEST_J: [number, number, Route][] = [[-23, -17.6, 'north'], [6.9, 12.4, 'main'], [19.8, 22.6, 'riverside'], [40, 45.4, 'south']]
const RIVERSIDE_J: [number, number, Route][] = [[-24.8, -19.4, 'west'], [14.8, 20.2, 'cross']]
const RING_J: [number, number, Route][] = [[-24.8, -19.4, 'west'], [14.8, 20.2, 'cross']]
const LANES: Record<string, Lane> = {
  east: makeLane('east', 'main', 'x', 1, 8.7, -36, 94, MAIN_J),
  west: makeLane('west', 'main', 'x', -1, 10.6, 58, 94, MAIN_J),
  south: makeLane('south', 'cross', 'y', 1, 16.25, -32, 86, CROSS_J),
  north: makeLane('north', 'cross', 'y', -1, 18.75, 54, 86, CROSS_J),
  westSouth: makeLane('westSouth', 'west', 'y', 1, -23.35, -32, 86, WEST_J),
  westNorth: makeLane('westNorth', 'west', 'y', -1, -20.85, 54, 86, WEST_J),
  northEast: makeLane('northEast', 'north', 'x', 1, -21.25, -36, 94, RING_J),
  northWest: makeLane('northWest', 'north', 'x', -1, -19.35, 58, 94, RING_J),
  southEast: makeLane('southEast', 'south', 'x', 1, 41.75, -36, 94, RING_J),
  southWest: makeLane('southWest', 'south', 'x', -1, 43.65, 58, 94, RING_J),
  // Riverside road gy 19.8-22.6 along the north bank: eastbound on the
  // building side (left-hand traffic), westbound by the railing.
  riverEast: makeLane('riverEast', 'riverside', 'x', 1, 20.55, -36, 94, RIVERSIDE_J),
  riverWest: makeLane('riverWest', 'riverside', 'x', -1, 21.85, 58, 94, RIVERSIDE_J),
}

function vehicle(lane: string, kind: VehicleKind, color: number, s: number, cruise: number): Vehicle {
  const l = LANES[lane]
  if (!l) throw new Error(`unknown lane ${lane}`)
  return { lane: l, kind, color, s, v: cruise, cruise }
}

export function createTraffic(): TrafficState {
  return {
    claims: {},
    // At most two per lane. Each vehicle is a baked sprite plus one
    // per-frame depth sort, and the lanes are long: three or four bunched
    // up on one road (3 bikes + a car) cost real frame time and read as
    // congestion, not life. Two keeps every road occupied and the street
    // calm.
    vehicles: [
      // Main road eastbound / westbound.
      vehicle('east', 'car', 0x94586a, 2, 2.5),
      vehicle('east', 'bike', 0x9e4a3a, 28, 3.1),
      vehicle('west', 'car', 0xc9ced4, 4, 2.4),
      vehicle('west', 'bike', 0x4a6a82, 30, 3.0),
      // Cross road.
      vehicle('south', 'car', 0x4a7a72, 6, 2.6),
      vehicle('south', 'bike', 0xb89a4a, 40, 3.0),
      vehicle('north', 'car', 0xb0704a, 32, 2.5),
      vehicle('north', 'bike', 0x2e6a62, 8, 2.9),
      // West cross street + ring roads.
      vehicle('westSouth', 'bike', 0x4a7a72, 14, 3.0),
      vehicle('westSouth', 'car', 0xc9ced4, 52, 2.5),
      vehicle('westNorth', 'car', 0x94586a, 24, 2.4),
      vehicle('westNorth', 'bike', 0xb89a4a, 64, 2.9),
      vehicle('northEast', 'car', 0x6a7a4a, 30, 2.5),
      vehicle('northEast', 'bike', 0x9e4a3a, 70, 3.0),
      vehicle('northWest', 'bike', 0x4a6a82, 18, 2.9),
      vehicle('northWest', 'car', 0xb0704a, 58, 2.4),
      vehicle('southEast', 'car', 0x4a6a82, 44, 2.5),
      vehicle('southEast', 'bike', 0x2e6a62, 82, 3.0),
      vehicle('southWest', 'bike', 0x94586a, 36, 2.8),
      vehicle('southWest', 'car', 0xc9ced4, 74, 2.4),
      // Riverside road along the north bank.
      vehicle('riverEast', 'bike', 0x2e6a62, 21, 2.9),
      vehicle('riverEast', 'car', 0xc9ced4, 60, 2.3),
      vehicle('riverWest', 'car', 0x6a7a4a, 26, 2.3),
      vehicle('riverWest', 'bike', 0xb89a4a, 70, 2.9),
    ],
  }
}

export function vehiclePos(v: Vehicle): { gx: number; gy: number } {
  const along = v.lane.origin + v.lane.dir * v.s
  return v.lane.axis === 'x' ? { gx: along, gy: v.lane.fixed } : { gx: v.lane.fixed, gy: along }
}

/** Parked cars in the kerb parking bays (north gy 7.4, south gy 11.9),
 *  clear of the moving lanes and of the junction/crosswalks. South-bay
 *  cars face west (dir -1) like real kerb parking. */
export const PARKED_CARS: { gx: number; gy: number; color: number; dir: 1 | -1 }[] = [
  { gx: -11, gy: 7.4, color: 0x8a6a8e, dir: 1 },
  { gx: -5, gy: 7.4, color: 0x9e4a3a, dir: 1 },
  { gx: 10.5, gy: 7.4, color: 0x4a6a82, dir: 1 },
  { gx: 24, gy: 7.4, color: 0xb89a4a, dir: 1 },
  { gx: 29, gy: 7.4, color: 0x6a7a4a, dir: 1 },
  { gx: -8, gy: 11.9, color: 0xc9ced4, dir: -1 },
  { gx: 2, gy: 11.9, color: 0x4a7a72, dir: -1 },
  { gx: 26, gy: 11.9, color: 0x94586a, dir: -1 },
  { gx: -30, gy: 7.4, color: 0x4a7a72, dir: 1 },
  { gx: 38, gy: 7.4, color: 0xc9ced4, dir: 1 },
  { gx: 46, gy: 11.9, color: 0xb89a4a, dir: -1 },
  { gx: -14, gy: 11.9, color: 0x6a7a4a, dir: -1 },
]

/**
 * Customer motorbikes parked in front of the resto's east end, staggered
 * in two rows on the wide north sidewalk/forecourt. Footprints clear
 * each other, the nearest parked car (gx 10.5 bay) and the eastbound
 * lane (gy >= 8.2) by a wide margin — no more bike-on-car-roof.
 */
export const PARKED_BIKES: { gx: number; gy: number; color: number }[] = [
  { gx: 7.9, gy: 5.25, color: 0x3d4450 },
  { gx: 8.45, gy: 5.94, color: 0x2e6a62 },
]

/** Forward distance from s to target along a loop of the given length. */
function distAhead(s: number, target: number, length: number): number {
  return ((target - s) % length + length) % length
}

/** Front bumper inside the junction: too late to yield, must clear it. */
/** Next junction ahead (or the one being crossed), if any is near. */
function nextJunction(v: Vehicle): Lane['junctions'][number] | null {
  let best: Lane['junctions'][number] | null = null
  let bestDist = Infinity
  for (const j of v.lane.junctions) {
    if (v.s >= j.stopS && v.s <= j.exitS) return j
    const d = distAhead(v.s, j.stopS, v.lane.length)
    if (d < bestDist) { bestDist = d; best = j }
  }
  return bestDist < APPROACH + 3 ? best : null
}

function requestingJunction(v: Vehicle, id: string): boolean {
  return v.lane.junctions.some((j) => j.id === id &&
    ((v.s >= j.stopS && v.s <= j.exitS) || distAhead(v.s, j.stopS, v.lane.length) < APPROACH))
}

/**
 * Advance the simulation. Sub-stepped so a slow frame cannot tunnel a
 * vehicle through its leader or the stop line.
 */
export function stepTraffic(state: TrafficState, dtSeconds: number): void {
  let remaining = Math.min(Math.max(dtSeconds, 0), 0.25)
  while (remaining > 0) {
    const dt = Math.min(remaining, 1 / 60)
    remaining -= dt
    stepOnce(state, dt)
  }
}

function stepOnce(state: TrafficState, dt: number): void {
  // Per-junction arbitration: release a junction when no holder-route
  // vehicle is approaching or committed; grant an unclaimed junction to
  // the requesting route whose vehicle is closest to entry (a vehicle
  // stopped at the line wins over one still approaching, so no route
  // starves). Waiting vehicles stop outside the asphalt, so the holder
  // can always enter and clear — no circular wait.
  const junctionIds = new Set<string>()
  for (const v of state.vehicles) for (const j of v.lane.junctions) junctionIds.add(j.id)
  for (const id of junctionIds) {
    const holder = state.claims[id]
    if (holder && !state.vehicles.some((v) => v.lane.route === holder && requestingJunction(v, id))) {
      delete state.claims[id]
    }
    if (!state.claims[id]) {
      const requesters = state.vehicles.filter((v) => requestingJunction(v, id))
      const urgency = (v: Vehicle): number => {
        const j = v.lane.junctions.find((jj) => jj.id === id)
        if (!j) return Infinity
        return v.s >= j.entryS && v.s <= j.exitS ? -1 : distAhead(v.s, j.stopS, v.lane.length)
      }
      requesters.sort((a, b) => urgency(a) - urgency(b))
      const first = requesters[0]
      if (first) state.claims[id] = first.lane.route
    }
  }

  // Target speeds from a snapshot, then integrate all vehicles together.
  const targets = state.vehicles.map((v) => {
    let target = v.cruise
    // Follow the leader in the same lane: cap speed so braking at BRAKE
    // always preserves MIN_GAP, even if the leader stops for the junction.
    let leader: Vehicle | null = null
    let leaderDist = Infinity
    for (const other of state.vehicles) {
      if (other === v || other.lane !== v.lane) continue
      const d = distAhead(v.s, other.s, v.lane.length)
      if (d > 0 && d < leaderDist) { leader = other; leaderDist = d }
    }
    if (leader) {
      const gap = leaderDist - HALF_LEN[v.kind] - HALF_LEN[leader.kind]
      const allowed = Math.sqrt(leader.v * leader.v + 2 * BRAKE * Math.max(0, gap - MIN_GAP))
      target = Math.min(target, allowed)
    }
    // Yield at the stop line while the other route holds the junction.
    // A vehicle that crept past the line but has not reached the crossing
    // asphalt yet still stops; only entered() vehicles must clear through.
    const j = nextJunction(v)
    if (j && state.claims[j.id] !== v.lane.route && !(v.s >= j.entryS && v.s <= j.exitS)) {
      {
        if (v.s >= j.stopS && v.s < j.entryS) {
          target = 0
        } else {
          const dist = distAhead(v.s, j.stopS, v.lane.length)
          if (dist < APPROACH + 3) {
            target = Math.min(target, Math.sqrt(2 * BRAKE * Math.max(0, dist - 0.02)))
          }
        }
      }
    }
    return target
  })

  state.vehicles.forEach((v, i) => {
    const target = targets[i] ?? v.cruise
    v.v += Math.max(-BRAKE * dt, Math.min(ACCEL * dt, target - v.v))
    if (v.v < 0) v.v = 0
    // Never roll across the stop line while yielding: clamp the step at
    // the line so asymptotic braking creep cannot enter the junction.
    const j = nextJunction(v)
    if (j && state.claims[j.id] !== v.lane.route && !(v.s >= j.entryS && v.s <= j.exitS)) {
      if (v.s < j.stopS) {
        const dist = distAhead(v.s, j.stopS, v.lane.length)
        if (dist < APPROACH + 3 && v.v * dt >= dist) {
          v.s = j.stopS
          v.v = 0
          return
        }
      }
    }
    v.s = (v.s + v.v * dt) % v.lane.length
  })
}
