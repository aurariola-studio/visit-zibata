/**
 * El campo de golf (data/geographic/conjuntos.json, `tipo: "campogolf"`): calles de juego, greens, trampas de arena,
 * lagos y baldíos. Los trazos (data/geographic/campo-golf*.json) salen de aéreas que aportó el propietario,
 * georreferenciadas a ojo; van en longitud y latitud.
 *
 * Para que el campo cuadre con los caminos de OpenStreetMap, el trazo se corre entero lo que haga falta para que sus
 * orillas caigan sobre las veredas (búsqueda de la traslación que más vértices arrima a una vereda) y luego cada
 * vértice que queda a unos metros de una vereda se pega a ella. Las orillas se redondean y las trampas de arena
 * salen lobuladas, no octagonales. Todo lo trazado es zona despejada: la cobertura arbórea de satélite no siembra
 * dentro, así que los árboles quedan alrededor. La envolvente del campo (lo que se ve desde lejos) la arma build-map.ts.
 * Funciones puras: sin azar (las trampas usan una fase fija por su posición).
 */
import * as turf from '@turf/turf'
import type { Feature, LineString, MultiPolygon, Polygon } from 'geojson'
import type { Punto } from './casas.ts'
import type { Conjunto } from './conjuntos.ts'
import { aLngLat } from './zonasCasas.ts'

type Anillo = [number, number][]

export interface TrazosCampoGolf {
  bbox: [number, number, number, number]
  /** Calles de juego trazadas. */
  cesped: Anillo[]
  /** Polígonos de OpenStreetMap, exactos: no se corren ni se pegan a nada. */
  cespedExacto?: Anillo[]
  /** Greens: más claros y lisos que la calle. */
  green?: Anillo[]
  /** Cajas de salida: pasto corto como el green, en rectángulos. */
  salida?: Anillo[]
  arena: Anillo[]
  tierra: Anillo[]
  /** Lagos trazados a mano; el que ya trae OpenStreetMap llega aparte, en `agua`. */
  agua?: Anillo[]
}

const cerrar = (p: readonly Punto[]): Punto[] => [...p, p[0] as Punto]
const abrir = (p: readonly Punto[]): Punto[] =>
  p.length > 1 && p[0]?.join() === p.at(-1)?.join() ? p.slice(0, -1) : [...p]

/** Corta cada esquina de un anillo abierto, `n` veces (Chaikin). */
function redondear(anillo: readonly Punto[], n: number): Punto[] {
  let q = [...anillo]
  for (let k = 0; k < n; k++) {
    const r: Punto[] = []
    for (let i = 0; i < q.length; i++) {
      const [a, b] = [q[i] as Punto, q[(i + 1) % q.length] as Punto]
      r.push(
        [0.75 * a[0] + 0.25 * b[0], 0.75 * a[1] + 0.25 * b[1]],
        [0.25 * a[0] + 0.75 * b[0], 0.25 * a[1] + 0.75 * b[1]],
      )
    }
    q = r
  }
  return q
}

/** Un anillo abierto con un vértice como mucho cada `max` metros. */
function densificar(anillo: readonly Punto[], max: number): Punto[] {
  const r: Punto[] = []
  for (let i = 0; i < anillo.length; i++) {
    const [a, b] = [anillo[i] as Punto, anillo[(i + 1) % anillo.length] as Punto]
    const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / max))
    for (let k = 0; k < n; k++)
      r.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n])
  }
  return r
}

type Segmento = readonly [Punto, Punto]
const segmentosDe = (lineas: readonly (readonly Punto[])[]): Segmento[] =>
  lineas.flatMap((l) => l.slice(1).map((p, i): Segmento => [l[i] as Punto, p]))

/** El punto más cercano a `p` entre los segmentos y su distancia; más lejos que `tope` no se busca (devuelve `p` y `tope`). */
function masCercano(
  p: Punto,
  segmentos: readonly Segmento[],
  tope: number,
): { punto: Punto; d: number } {
  let mejor = { punto: p, d: tope }
  for (const [a, b] of segmentos) {
    if (
      p[0] < Math.min(a[0], b[0]) - mejor.d ||
      p[0] > Math.max(a[0], b[0]) + mejor.d ||
      p[1] < Math.min(a[1], b[1]) - mejor.d ||
      p[1] > Math.max(a[1], b[1]) + mejor.d
    )
      continue
    const [dx, dy] = [b[0] - a[0], b[1] - a[1]]
    const l2 = dx * dx + dy * dy
    const t =
      l2 === 0 ? 0 : Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2))
    const q: Punto = [a[0] + t * dx, a[1] + t * dy]
    const d = Math.hypot(p[0] - q[0], p[1] - q[1])
    if (d < mejor.d) mejor = { punto: q, d }
  }
  return mejor
}

/** Los segmentos que quedan a menos de margen metros del cuadro que encierra los puntos. */
function cercanos(
  segmentos: readonly Segmento[],
  puntos: readonly Punto[],
  margen: number,
): Segmento[] {
  const xs = puntos.map((p) => p[0])
  const ys = puntos.map((p) => p[1])
  const [x0, x1] = [Math.min(...xs) - margen, Math.max(...xs) + margen]
  const [y0, y1] = [Math.min(...ys) - margen, Math.max(...ys) + margen]
  return segmentos.filter(
    ([a, b]) =>
      Math.max(a[0], b[0]) >= x0 &&
      Math.min(a[0], b[0]) <= x1 &&
      Math.max(a[1], b[1]) >= y0 &&
      Math.min(a[1], b[1]) <= y1,
  )
}

const TOPE_M = 12
/**
 * Cuánto hay que correr el trazo para que sus orillas caigan sobre las veredas (metros, este y norte). Busca
 * alrededor de `centro`: primero con paso grueso hasta `alcance` y luego fino.
 */
export function traslacionAVeredas(
  anillos: readonly (readonly Punto[])[],
  veredas: readonly (readonly Punto[])[],
  centro: Punto = [0, 0],
  alcance = 24,
): Punto {
  const vertices = anillos.flatMap((a) => densificar(abrir(a), 20))
  const segmentos = cercanos(
    segmentosDe(veredas),
    vertices,
    Math.hypot(centro[0], centro[1]) + alcance * 1.5 + TOPE_M,
  )
  if (segmentos.length === 0 || vertices.length === 0) return centro
  const costo = (dx: number, dy: number): number =>
    vertices.reduce((s, p) => {
      const d = masCercano([p[0] + dx, p[1] + dy], segmentos, TOPE_M).d
      return s + d ** 2
    }, 0)
  let mejor: Punto = centro
  let menor = costo(centro[0], centro[1])
  for (const [paso, alcanceDelPaso] of [
    [Math.max(2, alcance / 3), alcance],
    [Math.max(1, alcance / 12), alcance / 4],
  ] as const) {
    const [cx, cy] = mejor
    for (let dx = cx - alcanceDelPaso; dx <= cx + alcanceDelPaso; dx += paso)
      for (let dy = cy - alcanceDelPaso; dy <= cy + alcanceDelPaso; dy += paso) {
        const c = costo(dx, dy)
        if (c < menor) {
          menor = c
          mejor = [dx, dy]
        }
      }
  }
  return mejor
}
/** Lo que se ensanchan las veredas para cerrar los huecos de hasta el doble de esto entre una y otra. */
const CIERRE_DE_VEREDAS_M = 4
/** Una cara de veredas es campo si el rough ya cubre al menos esta fracción de ella. */
const FRACCION_DE_CARA = 0.45
/** El rough que queda fuera de toda cara de campo se conserva si es de al menos esto (si no, es un resto que cruza una vereda). */
const RESTO_MINIMO_M2 = 4000

/** Las caras que encierran las veredas (con sus huecos cerrados), crecidas hasta el eje de la vereda. */
function carasDeVeredas(
  veredas: readonly (readonly Punto[])[],
  caja: [number, number, number, number],
): Feature<Polygon>[] {
  const anchas = veredas
    .filter((v) => v.length >= 2)
    .map(
      (v) =>
        turf.buffer(turf.lineString(aLngLat(v)), CIERRE_DE_VEREDAS_M, {
          units: 'meters',
        }) as Feature<Polygon>,
    )
  if (anchas.length === 0) return []
  const unidas = (
    anchas.length === 1 ? anchas[0] : turf.union(turf.featureCollection(anchas))
  ) as Feature<Polygon | MultiPolygon> | null
  if (!unidas) return []
  const libre = turf.difference(
    turf.featureCollection<Polygon | MultiPolygon>([turf.bboxPolygon(caja), unidas]),
  )
  if (!libre) return []
  const g = libre.geometry
  return (g.type === 'Polygon' ? [g.coordinates] : g.coordinates).map(
    (c) =>
      turf.buffer(turf.polygon(c), CIERRE_DE_VEREDAS_M - 0.5, {
        units: 'meters',
      }) as Feature<Polygon>,
  )
}

const aAnillos = (g: Polygon | MultiPolygon): [number, number][][] =>
  (g.type === 'Polygon' ? [g.coordinates] : g.coordinates).map((c) => c[0] as [number, number][])

/**
 * Las veredas son el perímetro del campo: el rough ocupa entera cada cara que ya cubre en su mayor parte (llega hasta la
 * vereda) y no pasa de ellas. Devuelve la región resultante o `undefined` si no hay veredas que lo encierren.
 */
function ajustarALasVeredas(
  rough: readonly (readonly Punto[])[],
  veredas: readonly (readonly Punto[])[],
  caja: [number, number, number, number],
): Feature<Polygon | MultiPolygon> | undefined {
  const caras = carasDeVeredas(veredas, caja)
  const polis = rough.map((a) => turf.polygon([aLngLat(a)]))
  if (caras.length === 0 || polis.length === 0) return undefined
  const campo = (
    polis.length === 1 ? polis[0] : turf.union(turf.featureCollection(polis))
  ) as Feature<Polygon | MultiPolygon> | null
  if (!campo) return undefined
  const [c0, d0, c1, d1] = turf.bbox(campo)
  const piezas: Feature<Polygon | MultiPolygon>[] = []
  for (const cara of caras) {
    const [a0, b0, a1, b1] = turf.bbox(cara)
    if (a0 > c1 || a1 < c0 || b0 > d1 || b1 < d0) continue
    const cruce = turf.intersect(turf.featureCollection<Polygon | MultiPolygon>([campo, cara]))
    if (!cruce) continue
    const dentro = turf.area(cruce)
    if (dentro / turf.area(cara) >= FRACCION_DE_CARA) piezas.push(cara)
    else if (dentro >= RESTO_MINIMO_M2) piezas.push(cruce)
  }
  if (piezas.length === 0) return undefined
  const unida = (
    piezas.length === 1 ? piezas[0] : turf.union(turf.featureCollection(piezas))
  ) as Feature<Polygon | MultiPolygon>
  // Los bordes de los buffers traen un vértice cada pocos centímetros: se aligeran sin mover la orilla más de 1,8 m, que queda bajo el trazo de la vereda.
  return turf.simplify(unida, { tolerance: 0.000016, highQuality: true })
}

/** Una trampa de arena lobulada con el tamaño y la posición del trazo (la fase sale de su centro: repetible). */
function trampa(trazo: readonly Punto[]): Punto[] {
  const abierto = abrir(trazo)
  const cx = abierto.reduce((s, p) => s + p[0], 0) / abierto.length
  const cy = abierto.reduce((s, p) => s + p[1], 0) / abierto.length
  const fase = (Math.abs(Math.sin(cx * 12.9898 + cy * 78.233)) * 43758.5453) % 1
  const alcance = (g: number): number => {
    const [dx, dy] = [Math.cos(g), Math.sin(g)]
    let m = 0
    for (let i = 0; i < abierto.length; i++) {
      const [a, b] = [abierto[i] as Punto, abierto[(i + 1) % abierto.length] as Punto]
      const [ex, ey] = [b[0] - a[0], b[1] - a[1]]
      const den = dx * ey - dy * ex
      if (Math.abs(den) < 1e-9) continue
      const [wx, wy] = [a[0] - cx, a[1] - cy]
      const t = (wx * ey - wy * ex) / den
      const u = (wx * dy - wy * dx) / den
      if (t > 0 && u >= 0 && u <= 1) m = Math.max(m, t)
    }
    return m
  }
  return Array.from({ length: 18 }, (_, k): Punto => {
    const g = (2 * Math.PI * k) / 18
    const r =
      alcance(g) *
      (1 +
        0.22 * Math.sin(2 * g + fase * 6.28) +
        0.14 * Math.sin(3 * g + fase * 12.5) +
        0.07 * Math.sin(5 * g + fase * 3))
    return [cx + r * Math.cos(g), cy + r * Math.sin(g)]
  })
}

const ROUGH_M = 8
/** Cuánto se cierra el rough: rellena los huecos de monte entre un hoyo y otro (los de menos del doble de esto). */
const SUAVIZADO_M = 38
/** Lo que el pasto se aparta de un edificio y de cada lado del eje de una calzada. */
const HOLGURA_EDIFICIO_M = 1.5
const MEDIA_CALZADA_M = 4
/** Hasta dónde llega una bahía: un edificio más adentro que esto no se saca del pasto. */
const ALCANCE_DE_BAHIA_M = 22
/**
 * El rough: todo lo jugable unido y ensanchado, redondeado. Es lo que hace que el campo se lea como un solo campo
 * desde lejos (las calles, los greens y los lagos ya no quedan como manchas sueltas).
 */
function envolvente(
  piezas: readonly (readonly Punto[])[],
  aLocal: (lng: number, lat: number) => Punto,
): Punto[][] {
  const gordas = piezas.map((a) =>
    turf.buffer(turf.polygon([aLngLat(a)]), ROUGH_M, { units: 'meters' }),
  )
  const unida = (
    gordas.length === 1
      ? gordas[0]
      : turf.union(turf.featureCollection(gordas as Feature<Polygon>[]))
  ) as Feature<Polygon | MultiPolygon> | null | undefined
  if (!unida) return []
  const suave = turf.buffer(
    turf.buffer(unida, SUAVIZADO_M, { units: 'meters' }) as Feature<Polygon | MultiPolygon>,
    -SUAVIZADO_M,
    {
      units: 'meters',
    },
  ) as Feature<Polygon | MultiPolygon> | undefined
  const g = (suave ?? unida).geometry
  return (g.type === 'Polygon' ? [g.coordinates] : g.coordinates).map((poli) =>
    (poli[0] as [number, number][]).map(([lng, lat]) => aLocal(lng, lat)),
  )
}

const dentro = (p: Punto, poligono: readonly Punto[]): boolean => {
  let adentro = false
  for (let i = 0, j = poligono.length - 1; i < poligono.length; j = i++) {
    const [xi, yi] = poligono[i] as Punto
    const [xj, yj] = poligono[j] as Punto
    if (yi > p[1] !== yj > p[1] && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi)
      adentro = !adentro
  }
  return adentro
}

/**
 * Un suelo es un solo anillo, sin huecos. Un edificio que quedó entero dentro del pasto y cerca del borde (casas que el
 * trazo cubre por su error de captura) se saca con una bahía abierta hacia ese borde; el que está lejos de todo (una casa
 * club) se queda sobre el pasto, que ya no se ve debajo.
 */
function bahiasEnLugarDeHuecos(poligono: [number, number][][]): [number, number][][] {
  const afuera = poligono[0] as [number, number][]
  let pieza: Feature<Polygon | MultiPolygon> | null = turf.polygon([afuera])
  const borde = turf.polygonToLine(turf.polygon([afuera])) as Feature<LineString>
  for (const hueco of poligono.slice(1)) {
    if (!pieza) break
    const d = Math.min(...hueco.map((p) => turf.pointToLineDistance(p, borde, { units: 'meters' })))
    if (d > ALCANCE_DE_BAHIA_M) continue
    const bahia = turf.buffer(turf.polygon([hueco]), d + 3, { units: 'meters' })
    if (bahia) pieza = turf.difference(turf.featureCollection([pieza, bahia]))
  }
  if (!pieza) return []
  const g = pieza.geometry
  return (g.type === 'Polygon' ? [g.coordinates] : g.coordinates).map(
    (c) => c[0] as [number, number][],
  )
}

export function disponerCampoGolf(
  trazos: TrazosCampoGolf,
  agua: readonly Punto[],
  aLocal: (lng: number, lat: number) => Punto,
  veredas: readonly (readonly Punto[])[] = [],
  edificios: readonly (readonly Punto[])[] = [],
  calzadas: readonly (readonly Punto[])[] = [],
): Conjunto {
  const local = (anillo: readonly [number, number][]): Punto[] =>
    anillo.map(([lng, lat]) => aLocal(lng, lat))
  const calles = trazos.cesped.map(local)
  const greens = [...(trazos.green ?? []), ...(trazos.salida ?? [])].map(local)
  const zona = traslacionAVeredas([...calles, ...greens], veredas)
  const mover = (a: readonly Punto[], [dx, dy]: Punto): Punto[] =>
    a.map((p): Punto => [p[0] + dx, p[1] + dy])
  // Cada pieza se acomoda además por su cuenta: el error de la captura no es el mismo en todos los hoyos.
  const propio = (a: readonly Punto[]): Punto => traslacionAVeredas([a], veredas, zona, 14)
  const corrimientos = new Map<readonly Punto[], Punto>()
  for (const a of calles) corrimientos.set(a, propio(a))
  /** Greens, salidas y trampas se corren con la calle de juego que los contiene; fuera de todas, con la zona. */
  const corrimientoDe = (a: readonly Punto[]): Punto => {
    const c = a.reduce<Punto>((s, p) => [s[0] + p[0] / a.length, s[1] + p[1] / a.length], [0, 0])
    const dueña = [...corrimientos.keys()].find((r) => dentro(c, r))
    return dueña ? (corrimientos.get(dueña) as Punto) : zona
  }

  // Lo que el pasto no pisa: cada edificio con un palmo de holgura y cada calzada con su media anchura.
  const estorbos = [
    ...edificios.map(
      (e) =>
        turf.buffer(turf.polygon([aLngLat(cerrar(abrir(e)))]), HOLGURA_EDIFICIO_M, {
          units: 'meters',
        }) as Feature<Polygon>,
    ),
    ...calzadas
      .filter((c) => c.length >= 2)
      .map(
        (c) =>
          turf.buffer(turf.lineString(aLngLat(c)), MEDIA_CALZADA_M, {
            units: 'meters',
          }) as Feature<Polygon>,
      ),
  ].filter((e) => e !== undefined)
  /** El anillo sin lo que pisa un edificio: las partes que sobreviven (sin huecos). */
  const sinEdificios = (anillo: readonly Punto[]): Punto[][] => {
    const poli = turf.polygon([aLngLat(anillo)])
    const [x0, y0, x1, y1] = turf.bbox(poli)
    const cerca = estorbos.filter((e) => {
      const [a0, b0, a1, b1] = turf.bbox(e)
      return a0 <= x1 && a1 >= x0 && b0 <= y1 && b1 >= y0
    })
    if (cerca.length === 0) return [[...anillo]]
    const resto = turf.difference(
      turf.featureCollection<Polygon | MultiPolygon>([poli, ...cerca]),
    ) as Feature<Polygon | MultiPolygon> | null
    if (!resto) return []
    const g = resto.geometry
    return (g.type === 'Polygon' ? [g.coordinates] : g.coordinates)
      .flatMap((c) => bahiasEnLugarDeHuecos(c as [number, number][][]))
      .map((c) => c.map(([lng, lat]) => aLocal(lng, lat)))
      .filter((c) => c.length >= 4)
  }
  const orilla = (a: readonly Punto[], desde: readonly Punto[]): Punto[][] =>
    sinEdificios(cerrar(redondear(mover(a, corrimientos.get(desde) ?? zona), 1)))
  const pastoBruto = [
    ...(trazos.cespedExacto ?? []).map((a) => cerrar(local(a))),
    ...calles.flatMap((a) => orilla(a, a)),
  ]
  const [oeste, sur, este, norte] = trazos.bbox
  const lago = abrir(agua)
  const lagos = [
    ...(lago.length > 2 ? [cerrar(lago)] : []),
    ...(trazos.agua ?? []).map((a) => cerrar(redondear(mover(local(a), zona), 2))),
  ]
  const centro = aLocal((oeste + este) / 2, (sur + norte) / 2)

  const suelo = (
    nombre: string,
    superficie: 'rough' | 'calle' | 'green' | 'tierra' | 'agua' | 'arena',
    anillo: Punto[],
  ): Conjunto['suelos'][number] => ({ nombre, anillo, superficie, sinBorde: true })
  const tierra = trazos.tierra.flatMap((a) =>
    sinEdificios(cerrar(redondear(mover(local(a), zona), 2))),
  )
  const verdesBruto = greens.flatMap((a) =>
    sinEdificios(cerrar(redondear(mover(a, corrimientoDe(a)), 1))),
  )
  const roughBruto = envolvente([...pastoBruto, ...lagos, ...verdesBruto], aLocal)
  // Las veredas son el perímetro: el rough llega hasta ellas y ni él ni las calles pasan de ellas.
  const margenDeCaja = 0.0008
  const region = ajustarALasVeredas(roughBruto, veredas, [
    oeste - margenDeCaja,
    sur - margenDeCaja,
    este + margenDeCaja,
    norte + margenDeCaja,
  ])
  const alLocal = (anillos: [number, number][][]): Punto[][] =>
    anillos.map((c) => c.map(([lng, lat]) => aLocal(lng, lat)))
  /** Lo que cae dentro de la región (sin restos menores a `minimoM2`), con el borde aligerado a `tolerancia` grados. */
  const recortar = (anillos: Punto[][], minimoM2: number, tolerancia: number): Punto[][] =>
    !region
      ? anillos
      : anillos.flatMap((a) => {
          const i = turf.intersect(
            turf.featureCollection<Polygon | MultiPolygon>([turf.polygon([aLngLat(a)]), region]),
          )
          return i
            ? alLocal(
                aAnillos(
                  turf.simplify(i, { tolerance: tolerancia, highQuality: true }).geometry,
                ).filter((c) => turf.area(turf.polygon([c])) >= minimoM2),
              )
            : []
        })
  const pasto = recortar(pastoBruto, 300, 0.00001)
  const verdes = recortar(verdesBruto, 30, 0.000004)
  // Los recortes chicos del rough son caras de veredas casi vacías: no valen un suelo.
  const rough = (
    region
      ? alLocal(aAnillos(region.geometry).filter((c) => turf.area(turf.polygon([c])) >= 1500))
      : roughBruto
  ).flatMap((a) => sinEdificios(cerrar(abrir(a))))
  const arenas = trazos.arena.flatMap((a) => {
    const original = local(a)
    const c = original.reduce<Punto>(
      (s, p) => [s[0] + p[0] / original.length, s[1] + p[1] / original.length],
      [0, 0],
    )
    const dueña = [...corrimientos.keys()].find((r) => dentro(c, r))
    const trampaPuesta = cerrar(
      trampa(mover(original, dueña ? (corrimientos.get(dueña) as Punto) : zona)),
    )
    // Una trampa que cae sobre un edificio o una calzada no se dibuja.
    const medio = trampaPuesta.reduce<Punto>(
      (s, p) => [s[0] + p[0] / trampaPuesta.length, s[1] + p[1] / trampaPuesta.length],
      [0, 0],
    )
    const [punto] = aLngLat([medio])
    const pisada = estorbos.some((e) => turf.booleanPointInPolygon(punto as [number, number], e))
    return pisada ? [] : [trampaPuesta]
  })

  return {
    edificios: [],
    suelos: [
      ...rough.map((a) => suelo('Rough del campo', 'rough', a)),
      ...pasto.map((a) => suelo('Calle de juego', 'calle', a)),
      ...tierra.map((a) => suelo('Baldío del campo', 'tierra', a)),
      ...lagos.map((a) => suelo('Lago del campo', 'agua', a)),
      ...verdes.map((a) => suelo('Green', 'green', a)),
      ...arenas.map((a) => suelo('Trampa de arena', 'arena', a)),
    ],
    pergolas: [],
    andadores: [],
    arboles: [],
    elevadas: [],
    // Todo el pasto: ni la retícula ni las demás pasadas siembran aquí.
    despejado: [...pasto, ...tierra, ...verdes],
    plantas: [],
    contorno: Array.from(
      { length: 8 },
      (_, k): Punto => [
        centro[0] + 2 * Math.cos((2 * Math.PI * k) / 8),
        centro[1] + 2 * Math.sin((2 * Math.PI * k) / 8),
      ],
    ),
  }
}
