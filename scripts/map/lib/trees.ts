/**
 * Árboles y arbustos del mapa. Dos fuentes, las dos reales:
 *  - la cobertura arbórea de Overture (ESA WorldCover, 10 m), que dice dónde hay copa de árbol;
 *  - las áreas verdes de OpenStreetMap (parques, jardines, camellones, golf), que en Zibatá están
 *    arboladas y la clasificación satelital no siempre alcanza a ver.
 *
 * La fuente dice DÓNDE hay arbolado, no dónde está cada tronco: las plantas se colocan en una retícula
 * con desplazamiento determinista dentro de esas áreas, nunca sobre una vía ni encima de un edificio.
 *
 * La especie es una **composición orientativa**, no un inventario: sale de la lista de flora de Zibatá y se
 * reparte de forma determinista según el sitio (mezcla en parques y baldíos, una sola por avenida, camellón o
 * conjunto). No se afirma que cada planta del mapa sea de esa especie. Las tallas están en `flora.ts`.
 *
 * La densidad no es la misma en todas partes: el golf va ralo, los parques y las glorietas más
 * tupidos, y los camellones de las avenidas de doble calzada se generan aparte con `medianAreas`.
 * El despeje de vías y edificios se aplica a todas las pasadas.
 *
 * Cada árbol son tres volúmenes (tronco, copa baja y copa alta); cada mata, uno bajo y ancho, que solo
 * entra en z16, que es cuando se distingue. La capa 3D propia los convierte en una fila por planta.
 */
import * as turf from '@turf/turf'
import type { Feature, LineString, MultiLineString, MultiPolygon, Polygon, Position } from 'geojson'
import { type Especie, entre, FLORA, tallaDe } from '../../../src/features/map/realismo/flora.ts'
import { stableUnit } from './classify.ts'
import { roundPositions } from './geo.ts'

export type { Especie }

export type Mezcla = Partial<Record<Especie, number>>

/** Mezcla de la cobertura arbórea: lo que ya estaba en el matorral y se rescató. */
export const MEZCLA_NATIVA: Mezcla = { mezquite: 0.44, huizache: 0.38, cazahuate: 0.18 }

/** Mezcla de las áreas verdes urbanas. El fresno, que llega a tres pisos, es el que menos sale. */
export const MEZCLA_URBANA: Mezcla = {
  jacaranda: 0.16,
  mezquite: 0.16,
  huizache: 0.14,
  cazahuate: 0.14,
  pirul: 0.14,
  tabachin: 0.1,
  'lluvia-de-oro': 0.09,
  fresno: 0.07,
}

/** Lotes baldíos: cactáceas, agaves y algún huizache. */
export const MEZCLA_BALDIO: Mezcla = {
  nopal: 0.34,
  organo: 0.24,
  garambullo: 0.14,
  maguey: 0.12,
  yuca: 0.08,
  huizache: 0.08,
}

/** Lo bajo de un baldío. */
export const MEZCLA_MATORRAL: Mezcla = {
  biznaga: 0.3,
  maguey: 0.2,
  nopal: 0.2,
  dalea: 0.2,
  ocotillo: 0.1,
}

/** Las matas detrás de las banquetas. */
export const MEZCLA_JARDINERA: Mezcla = { tronadora: 0.45, maguey: 0.35, nopal: 0.2 }

/** Estrato bajo de jardines y parques: lo que tapa el suelo entre los árboles sin competir con ellos. */
/** El jardín de grava: casi todo magueyes, con algún órgano. */
export const MEZCLA_GRAVA: Mezcla = { maguey: 0.82, organo: 0.18 }
export const MEZCLA_ARBUSTO: Mezcla = { tronadora: 0.35, salvia: 0.25, dalea: 0.4 }

/** Las especies entre las que se elige la única de una avenida, de un camellón o de un conjunto. */
export const DE_AVENIDA = ['jacaranda', 'mezquite', 'huizache', 'cazahuate'] as const
export const DE_CAMELLON = ['huizache', 'cazahuate', 'lluvia-de-oro'] as const
/** Sin especies altas: no tapan fachadas ni pines. */
export const DE_CONJUNTO = ['cazahuate', 'lluvia-de-oro', 'huizache', 'tabachin'] as const

/** La especie que le toca a una vialidad o a un conjunto: la misma en todos sus sitios. */
export const especieDe = (nombre: string, lista: readonly Especie[]): Especie =>
  lista[Math.floor(stableUnit(`${nombre}:especie`) * lista.length) % lista.length] as Especie

/** Junta las piezas de la misma especie, para plantar cada grupo en una pasada. */
export function porEspecie<T>(
  piezas: readonly T[],
  nombre: (pieza: T) => string,
  lista: readonly Especie[],
): [Especie, T[]][] {
  const grupos = new Map<Especie, T[]>()
  for (const pieza of piezas) {
    const especie = especieDe(nombre(pieza), lista)
    grupos.set(especie, [...(grupos.get(especie) ?? []), pieza])
  }
  return [...grupos]
}

export interface TreeOptions {
  /** Separación media entre plantas (m). */
  spacingM: number
  /** Distancia mínima entre la copa y el eje de una vía, por clase (m). */
  roadClearanceM: Record<string, number>
  /** Pesos de la mezcla; se normalizan. Por omisión, la nativa. */
  especies?: Mezcla
  /** Lado (m) de las manchas de una misma especie. Sin él, cada planta elige la suya. */
  grupoM?: number
  /** Áreas donde no se planta nada, aunque estén dentro de la cobertura o del verde. */
  excluir?: Feature<Polygon | MultiPolygon>[]
  /** Sitios donde plantar en vez de la retícula (los andadores de un parque). Pasan las mismas guardas. */
  candidatos?: Position[]
  /** Probabilidad (0 a 1) de plantar en cada punto, para repartir en grupos y claros en vez de parejo. */
  densidad?: (punto: Position) => number
}

export interface TreePart {
  /** `trunk` es el tronco; `crown`, la copa baja; `top`, la alta; `shrub`, el arbusto. */
  part: 'crown' | 'trunk' | 'top' | 'shrub'
  height: number
  base: number
  /** Solo en lo que lleva color por especie; el tronco usa el color fijo de la madera. */
  species?: Especie
}

const M_PER_DEG_LAT = 111_320
const CROWN_SIDES = 5
const TRUNK_SIDES = 3
/** El arbusto se dibuja con ocho lados: con tres eran triángulos, no matas. */
const SHRUB_SIDES = 8

/** Polígono regular (copa o tronco) de `radiusM`, con un giro estable para que no parezcan de molde. */
function disc(center: Position, radiusM: number, sides: number, seed: string, wobble = 0): Polygon {
  const [lng = 0, lat = 0] = center
  const mPerDegLng = M_PER_DEG_LAT * Math.cos((lat * Math.PI) / 180)
  const turn = stableUnit(`${seed}:giro`) * Math.PI * 2
  const ring: Position[] = []
  for (let k = 0; k < sides; k++) {
    const angle = turn + (k / sides) * Math.PI * 2
    const r = radiusM * (1 - wobble / 2 + wobble * stableUnit(`${seed}:${k}`))
    ring.push([
      lng + (Math.cos(angle) * r) / mPerDegLng,
      lat + (Math.sin(angle) * r) / M_PER_DEG_LAT,
    ])
  }
  ring.push(ring[0] as Position)
  // 5 decimales (~1 m) bastan para un árbol y hacen la tesela más ligera.
  return { type: 'Polygon', coordinates: [roundPositions(ring, 5)] }
}

/** Elige una especie de la mezcla con un peso determinista: el mismo dato da el mismo mapa. */
function elegirEspecie(seed: string, mezcla: Mezcla): Especie {
  const entradas = (Object.entries(mezcla) as [Especie, number][]).filter(([, peso]) => peso > 0)
  if (entradas.length === 0) return 'mezquite'
  const total = entradas.reduce((suma, [, peso]) => suma + peso, 0)
  let punto = stableUnit(`${seed}:especie`) * total
  for (const [especie, peso] of entradas) {
    punto -= peso
    if (punto <= 0) return especie
  }
  return entradas[entradas.length - 1]?.[0] ?? 'mezquite'
}

/** Índice espacial mínimo (celdas de ~60 m) para no comparar cada planta con todas las vías y casas. */
class Buckets<T> {
  private readonly cells = new Map<string, T[]>()
  private readonly sizeDeg: number
  constructor(sizeDeg: number) {
    this.sizeDeg = sizeDeg
  }
  add(bbox: number[], item: T) {
    const [w = 0, s = 0, e = 0, n = 0] = bbox
    for (let x = Math.floor(w / this.sizeDeg); x <= Math.floor(e / this.sizeDeg); x++)
      for (let y = Math.floor(s / this.sizeDeg); y <= Math.floor(n / this.sizeDeg); y++) {
        const key = `${x},${y}`
        const list = this.cells.get(key) ?? []
        list.push(item)
        this.cells.set(key, list)
      }
  }
  near([x = 0, y = 0]: Position): T[] {
    return this.cells.get(`${Math.floor(x / this.sizeDeg)},${Math.floor(y / this.sizeDeg)}`) ?? []
  }
}

export interface TreeObstacles {
  roads: Feature[]
  buildings: Feature<Polygon>[]
}

export function placeTrees(
  areas: Feature<Polygon | MultiPolygon>[],
  obstacles: TreeObstacles,
  options: TreeOptions,
): Feature<Polygon, TreePart>[] {
  const trees: Feature<Polygon, TreePart>[] = []
  if (areas.length === 0) return trees

  const cell = 60 / M_PER_DEG_LAT
  const widest = Math.max(...Object.values(options.roadClearanceM))
  const roadIndex = new Buckets<{ line: Feature<LineString>; clearance: number }>(cell)
  for (const road of obstacles.roads) {
    const roadClass = (road.properties as { class?: string }).class ?? 'street'
    const clearance = options.roadClearanceM[roadClass] ?? options.roadClearanceM.street ?? 6
    const margin = widest / M_PER_DEG_LAT
    for (const line of turf.flatten(road as Feature<LineString | MultiLineString>).features) {
      const [w = 0, s = 0, e = 0, n = 0] = turf.bbox(line)
      roadIndex.add([w - margin, s - margin, e + margin, n + margin], { line, clearance })
    }
  }
  const buildingIndex = new Buckets<Feature<Polygon>>(cell)
  for (const building of obstacles.buildings) {
    const [w = 0, s = 0, e = 0, n = 0] = turf.bbox(building)
    const margin = 6 / M_PER_DEG_LAT
    buildingIndex.add([w - margin, s - margin, e + margin, n + margin], building)
  }

  // Una sola retícula para todas las áreas, anclada al origen de coordenadas: el mismo árbol sale
  // igual en cada build y dos áreas vecinas no ponen dos árboles en el mismo sitio.
  const [, south0 = 0, , north0 = 0] = turf.bbox(turf.featureCollection(areas))
  const stepLat = options.spacingM / M_PER_DEG_LAT
  const stepLng =
    options.spacingM / (M_PER_DEG_LAT * Math.cos((((south0 + north0) / 2) * Math.PI) / 180))
  const planted = new Set<string>()
  const mezcla = options.especies ?? MEZCLA_NATIVA

  function* reticula(area: Feature<Polygon | MultiPolygon>): Generator<[string, Position]> {
    const [west = 0, south = 0, east = 0, north = 0] = turf.bbox(area)
    for (let i = Math.floor(west / stepLng); i * stepLng <= east; i++) {
      for (let j = Math.floor(south / stepLat); j * stepLat <= north; j++) {
        const id = `${i},${j}`
        const jitter = (axis: string) => (stableUnit(`${id}:${axis}`) - 0.5) * 0.7
        yield [id, [(i + jitter('x')) * stepLng, (j + jitter('y')) * stepLat]]
      }
    }
  }
  const dados = options.candidatos?.map((p): [string, Position] => [p.join(','), p])

  for (const area of areas) {
    for (const [id, point] of dados ?? reticula(area)) {
      if (planted.has(id)) continue
      if (!turf.booleanPointInPolygon(point, area)) continue
      if (options.densidad && stableUnit(`${id}:densidad`) > options.densidad(point)) continue
      if (options.excluir?.some((excluida) => turf.booleanPointInPolygon(point, excluida))) {
        continue
      }

      const grupo = options.grupoM
        ? `${Math.floor(((point[0] ?? 0) * M_PER_DEG_LAT) / options.grupoM)},${Math.floor(((point[1] ?? 0) * M_PER_DEG_LAT) / options.grupoM)}`
        : id
      const especie = elegirEspecie(grupo, mezcla)
      const planta = FLORA[especie]
      const talla = tallaDe(stableUnit(`${id}:tamaño`))
      const radius = entre(planta.radio, talla)
      const onRoad = roadIndex
        .near(point)
        .some(
          ({ line, clearance }) =>
            turf.pointToLineDistance(point, line, { units: 'meters' }) < clearance + radius,
        )
      if (onRoad) continue
      const onBuilding = buildingIndex
        .near(point)
        .some(
          (building) =>
            turf.pointToPolygonDistance(point, building, { units: 'meters' }) < radius + 1,
        )
      if (onBuilding) continue

      planted.add(id)

      const height = Math.round(entre(planta.altura, talla) * 2) / 2

      // Lo que no pasa de 2,5 m es una mata: un solo volumen.
      if (planta.altura[1] <= 2.5) {
        trees.push({
          type: 'Feature',
          properties: { part: 'shrub', height, base: 0, species: especie },
          geometry: disc(point, radius, SHRUB_SIDES, id, 0.4),
        })
        continue
      }

      const tronco = planta.clase === 'arbol' ? 0.35 : 0.2
      const trunkTop = Math.round(height * tronco * 2) / 2
      // Copa en dos pisos: ancha abajo y estrecha arriba. Con un solo prisma parecía un pilar.
      const waist = Math.round(((trunkTop + height) / 2) * 2) / 2
      const trunkRadius = Math.max(0.12, radius * 0.1)
      trees.push({
        type: 'Feature',
        properties: { part: 'trunk', height: trunkTop, base: 0 },
        geometry: disc(point, trunkRadius, TRUNK_SIDES, `${id}:tronco`),
      })
      trees.push({
        type: 'Feature',
        properties: { part: 'crown', height: waist, base: trunkTop, species: especie },
        geometry: disc(point, radius, CROWN_SIDES + 1, id, 0.25),
      })
      trees.push({
        type: 'Feature',
        properties: { part: 'top', height, base: waist, species: especie },
        geometry: disc(point, radius * 0.6, CROWN_SIDES, `${id}:copa`, 0.25),
      })
    }
  }
  return trees
}

/**
 * Sitios cada `cadaM` metros a lo largo de unos andadores, a `aLadoM` del eje: alternando de lado, o en los dos
 * a la vez con `ambosLados`.
 */
export function juntoASenderos(
  senderos: Feature<LineString>[],
  cadaM: number,
  aLadoM: number,
  ambosLados = false,
): Position[] {
  const sitios: Position[] = []
  for (const sendero of senderos) {
    const largo = turf.length(sendero, { units: 'meters' })
    for (let k = 0; (k + 0.5) * cadaM < largo; k++) {
      const en = (m: number) => turf.along(sendero, m, { units: 'meters' })
      const d = (k + 0.5) * cadaM
      const rumbo = turf.bearing(en(Math.max(0, d - 1)), en(Math.min(largo, d + 1)))
      for (const giro of ambosLados ? [-90, 90] : [k % 2 ? 90 : -90]) {
        const lado = turf.destination(en(d), aLadoM, rumbo + giro, { units: 'meters' })
        sitios.push(roundPositions(lado.geometry.coordinates, 6))
      }
    }
  }
  return sitios
}

/**
 * Los camellones de las avenidas de doble calzada, a partir de las dos vías de un solo sentido.
 *
 * No se inventan ejes: se buscan dos tramos con el mismo nombre, ambos `oneway`, con extremos
 * opuestos y una separación de entre 10 y 40 m; el punto medio de cada par es el camellón. El
 * polígono se usa después como un área verde más, con el mismo despeje de vías y edificios.
 */
export function medianAreas(
  roads: Feature<LineString>[],
  anchoM = 3.5,
): Feature<Polygon, { name?: string }>[] {
  const porNombre = new Map<string, Feature<LineString>[]>()
  for (const road of roads) {
    const { name, oneway } = road.properties as { name?: string; oneway?: boolean }
    if (!name || !oneway) continue
    const lista = porNombre.get(name) ?? []
    lista.push(road)
    porNombre.set(name, lista)
  }

  const salida: Feature<Polygon, { name?: string }>[] = []
  for (const lista of porNombre.values()) {
    const usados = new Set<number>()
    for (let i = 0; i < lista.length; i++) {
      for (let j = i + 1; j < lista.length; j++) {
        if (usados.has(i) || usados.has(j)) continue
        const a = lista[i]
        const b = lista[j]
        if (!a || !b) continue
        const largoA = turf.length(a, { units: 'meters' })
        const largoB = turf.length(b, { units: 'meters' })
        if (Math.min(largoA, largoB) / Math.max(largoA, largoB) < 0.6) continue

        const ca = turf.coordAll(a)
        const cb = turf.coordAll(b)
        const iniA = turf.point(ca[0] ?? [0, 0])
        const finA = turf.point(ca[ca.length - 1] ?? [0, 0])
        const iniB = turf.point(cb[0] ?? [0, 0])
        const finB = turf.point(cb[cb.length - 1] ?? [0, 0])
        const opuesto =
          turf.distance(iniA, finB, { units: 'meters' }) < 60 &&
          turf.distance(finA, iniB, { units: 'meters' }) < 60
        if (!opuesto) continue

        const [largo, corto] = largoA >= largoB ? [a, b] : [b, a]
        const puntos: Position[] = []
        for (let d = 0; d <= Math.max(largoA, largoB); d += 12) {
          const punto = turf.along(largo, d, { units: 'meters' })
          const cercano = turf.nearestPointOnLine(corto, punto, { units: 'meters' })
          const separacion = turf.distance(punto, cercano, { units: 'meters' })
          if (separacion < 10 || separacion > 40) continue
          puntos.push(turf.midpoint(punto, cercano).geometry.coordinates)
        }
        if (puntos.length < 4) continue
        const eje = turf.lineString(puntos)
        if (turf.length(eje, { units: 'meters' }) < 60) continue
        const camellon = turf.buffer(eje, anchoM, { units: 'meters' })
        if (camellon) {
          salida.push({
            ...(camellon as Feature<Polygon>),
            properties: { name: (largo.properties as { name?: string }).name },
          })
        }
        usados.add(i)
        usados.add(j)
      }
    }
  }
  return salida
}
