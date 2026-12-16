/**
 * El lago de Town Center (data/geographic/conjuntos.json, `tipo: "lagotown"`): hoy solo un lago con muelles y los caminos
 * que lo rodean, en el terreno donde irá la plaza más ambiciosa de Zibatá. Los trazos salen de una aérea que aportó el
 * propietario, georreferenciada con las veredas de OpenStreetMap y el lago de Sentinel-2 (1,1 m por píxel, error de unos 4 m).
 */

import * as turf from '@turf/turf'
import type { Feature, MultiPolygon, Polygon } from 'geojson'
import type { Punto } from './casas.ts'
import type { Conjunto } from './conjuntos.ts'

type Anillo = [number, number][]

export interface TrazosLagoTown {
  bbox: [number, number, number, number]
  /** El lago, con su ensenada del poniente. */
  agua: Anillo[]
  /** Plataformas flotantes de concreto. */
  plataformas: Anillo[]
  /** Muelles de pasarela: cada uno son sus piezas (cuello, cabeza, remate) como anillos que se funden en una sola cubierta. */
  pasarelas: Anillo[][]
  /** Tiras blancas a lo largo de la orilla, como líneas. */
  orillas: Anillo[]
  /** Cable de boyas que parte el lago en dos, como línea. */
  cables: Anillo[]
  /** Caminos de tierra que faltan en OpenStreetMap (la orilla norte y la cortina), como líneas. */
  caminos: Anillo[]
}

const ANCHO_DE_ORILLA_M = 3.5
const ANCHO_DE_CABLE_M = 0.7
/** El flotador oscuro sobresale de la cubierta y deja ver el canto. */
const FLOTADOR_M = 0.35
const ALTURA_DEL_FLOTADOR_M = 0.4
const ALTURA_DE_LA_CUBIERTA_M = 0.65
/** Las plataformas son de madera blanca: una junta oscura y fina cada tanto, paralela a su lado más largo. */
const SEPARACION_DE_JUNTAS_M = 1.8
const ANCHO_DE_JUNTA_M = 0.14
const ALTURA_DE_JUNTA_M = 0.03

const cerrar = (p: readonly Punto[]): Punto[] =>
  p[0]?.join() === p.at(-1)?.join() ? [...p] : [...p, p[0] as Punto]

/**
 * El casco de lago y muelles, ensanchado 22 m: las huellas que el mapa trae ahí son los muelles vistos desde un satélite que
 * los corre, y van dibujados aparte.
 */
function orillaDelLago(agua: Punto[][], muelles: Punto[][]): Punto[] {
  const casco = turf.convex(turf.points([...agua, ...muelles].flat()))
  const anillo = ((casco?.geometry.coordinates[0] ?? []) as Punto[]).slice(0, -1)
  const cx = anillo.reduce((s, p) => s + p[0], 0) / (anillo.length || 1)
  const cy = anillo.reduce((s, p) => s + p[1], 0) / (anillo.length || 1)
  return anillo.map(([x, y]): Punto => {
    const d = Math.hypot(x - cx, y - cy) || 1
    return [x + ((x - cx) / d) * 22, y + ((y - cy) / d) * 22]
  })
}

/** Juntas de la madera de una plataforma, en metros locales: franjas finas paralelas a su lado más largo, recortadas a su borde. */
function juntasDe(anillo: Punto[]): Punto[][] {
  const lados = anillo.slice(1).map((q, i) => [anillo[i] as Punto, q] as const)
  const [a, b] = lados.reduce((m, l) =>
    Math.hypot(l[1][0] - l[0][0], l[1][1] - l[0][1]) >
    Math.hypot(m[1][0] - m[0][0], m[1][1] - m[0][1])
      ? l
      : m,
  )
  const largo = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
  const d: Punto = [(b[0] - a[0]) / largo, (b[1] - a[1]) / largo]
  const n: Punto = [-d[1], d[0]]
  const proy = (p: Punto, e: Punto) => p[0] * e[0] + p[1] * e[1]
  const cs = anillo.map((p) => proy(p, d))
  const ns = anillo.map((p) => proy(p, n))
  const [d0, d1] = [Math.min(...cs) - 1, Math.max(...cs) + 1]
  const [n0, n1] = [Math.min(...ns), Math.max(...ns)]
  const cubierta = turf.polygon([anillo])
  const juntas: Punto[][] = []
  for (let k = n0 + SEPARACION_DE_JUNTAS_M; k < n1 - 0.5; k += SEPARACION_DE_JUNTAS_M) {
    const m = ANCHO_DE_JUNTA_M / 2
    const en = (c: number, h: number): Punto => [c * d[0] + h * n[0], c * d[1] + h * n[1]]
    const franja = turf.polygon([
      [en(d0, k - m), en(d1, k - m), en(d1, k + m), en(d0, k + m), en(d0, k - m)],
    ])
    const corte = turf.intersect(turf.featureCollection([cubierta, franja]))
    if (corte?.geometry.type === 'Polygon') juntas.push(corte.geometry.coordinates[0] as Punto[])
  }
  return juntas
}
export function disponerLagoTown(
  trazos: TrazosLagoTown,
  aLocal: (lng: number, lat: number) => Punto,
): Conjunto {
  const local = (a: Anillo): Punto[] => a.map(([lng, lat]) => aLocal(lng, lat))
  // Las operaciones con metros (ensanchar, fundir) se hacen en longitud y latitud, y el resultado pasa a metros locales.
  const anillosDe = (f: Feature<Polygon | MultiPolygon> | null | undefined): Punto[][] =>
    !f
      ? []
      : (f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates).map(
          (poligono) => local((poligono[0] ?? []) as Anillo),
        )
  const fundir = (anillos: Anillo[]): Feature<Polygon | MultiPolygon> | null => {
    const poligonos = anillos.map((a) => turf.polygon([a]))
    return poligonos.length > 1
      ? turf.union(turf.featureCollection(poligonos))
      : (poligonos[0] ?? null)
  }
  const ensanchar = (f: Feature<Polygon | MultiPolygon> | null, metros: number) =>
    f ? (turf.buffer(f, metros, { units: 'meters' }) as Feature<Polygon | MultiPolygon>) : null
  const franjas = (lineas: Anillo[], ancho: number): Punto[][] =>
    lineas.flatMap((linea) =>
      anillosDe(
        turf.buffer(turf.lineString(linea), ancho / 2, { units: 'meters' }) as Feature<Polygon>,
      ),
    )
  const agua = trazos.agua.map((a) => cerrar(local(a)))
  const orillas = franjas(trazos.orillas, ANCHO_DE_ORILLA_M)
  const cables = franjas(trazos.cables, ANCHO_DE_CABLE_M)
  // Cada muelle: una cubierta (pasarela fundida o plataforma), su flotador y, en las plataformas, las juntas de la madera.
  const muelles = [
    ...trazos.pasarelas.map((partes) => ({ cubierta: fundir(partes), plataforma: false })),
    ...trazos.plataformas.map((a) => ({ cubierta: fundir([a]), plataforma: true })),
  ]
  const cubiertas = muelles.flatMap((m) => anillosDe(m.cubierta))
  const pieza = (
    anillo: Punto[],
    tipo: 'farol' | 'reja' | 'rocagris',
    base: number,
    height: number,
  ) => ({
    anillo,
    tipo,
    base,
    height,
  })
  const elevadas = muelles.flatMap((m) => [
    ...anillosDe(ensanchar(m.cubierta, FLOTADOR_M)).map((a) =>
      pieza(a, 'farol', 0, ALTURA_DEL_FLOTADOR_M),
    ),
    ...anillosDe(m.cubierta).map((a) =>
      pieza(a, 'reja', ALTURA_DEL_FLOTADOR_M, ALTURA_DE_LA_CUBIERTA_M),
    ),
    ...(m.plataforma ? anillosDe(m.cubierta).flatMap(juntasDe) : []).map((a) =>
      pieza(a, 'rocagris', ALTURA_DE_LA_CUBIERTA_M, ALTURA_DE_LA_CUBIERTA_M + ALTURA_DE_JUNTA_M),
    ),
  ])
  return {
    edificios: [],
    suelos: [
      // Se llama Lago para que el mapa lo trate como agua en todos los zooms (build-map.ts).
      ...agua.map((anillo) => ({
        nombre: 'Lago',
        anillo,
        superficie: 'agua' as const,
        sinBorde: true as const,
      })),
      ...[...cubiertas, ...orillas, ...cables].map((anillo) => ({
        nombre: 'Muelle',
        anillo,
        superficie: 'concreto' as const,
        sinBorde: true as const,
      })),
    ],
    pergolas: [],
    andadores: trazos.caminos.map((c) => ({ nombre: 'Camino del lago', linea: local(c) })),
    arboles: [],
    elevadas,
    // Ni la retícula ni las demás pasadas siembran sobre el agua ni los muelles.
    despejado: [...agua, ...cubiertas],
    plantas: [],
    contorno: orillaDelLago(agua, cubiertas),
  }
}
