/**
 * El acabado de un condominio que lo pide (`"acabado": true` en conjuntos.json o casas.json): losas en la banqueta, su
 * guarnición, y faroles, jardineras y bancas en el jardín que la bordea. Todo en metros locales; los anillos van
 * cerrados.
 */
import * as turf from '@turf/turf'
import type { Feature, MultiPolygon, Polygon } from 'geojson'
import { GIROS_DE_LOSAS } from '../../../src/features/map/realismo/losas.ts'
import type { Punto } from './casas.ts'
import { distancia } from './conjuntos.ts'
import { mueble, type Pieza } from './muebles.ts'

/** La retícula del campus Anáhuac. */
export const GIRO_DEL_CAMPUS = 55
/** Cada cuánto va un mueble a lo largo de la guarnición, y cuánto se mete en el jardín. */
const CADA = 12
const FUERA = 0.7
/** Farol, jardinera, farol, banca. */
const TURNOS = [2, 0, 2, 1] as const
/** Media franja de una calle: un poco más que su banqueta. */
const FRANJA = 3.8
/** Otra retícula solo se abre con esta diferencia de giro y esta longitud de calle. */
const OTRO_GIRO = 20
const OTRA_CALLE = 30

type Area = Feature<Polygon | MultiPolygon>

/** Grados entre dos giros, módulo 90. */
const entre = (a: number, b: number): number => {
  const d = Math.abs(a - b) % 90
  return Math.min(d, 90 - d)
}
const giroDe = ([ax, ay]: Punto, [bx, by]: Punto): number =>
  ((Math.atan2(by - ay, bx - ax) * 180) / Math.PI + 360) % 90
const mas = (areas: Area[]): Area | null =>
  areas.length > 1 ? turf.union(turf.featureCollection(areas)) : (areas[0] ?? null)
const menos = (area: Area, quitar: Area[]): Area | null =>
  quitar.length ? turf.difference(turf.featureCollection([area, ...quitar])) : area
const anillosDe = (area: Area | null): Punto[][][] =>
  !area
    ? []
    : ((area.geometry.type === 'Polygon'
        ? [area.geometry.coordinates]
        : area.geometry.coordinates) as Punto[][][])

/** El rectángulo de una calle entre dos de sus puntos. */
const franja = (p: Punto, q: Punto): Area => {
  const largo = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1
  const [tx, ty] = [((q[0] - p[0]) / largo) * FRANJA, ((q[1] - p[1]) / largo) * FRANJA]
  const a: Punto = [p[0] - tx - ty, p[1] - ty + tx]
  const b: Punto = [q[0] + tx - ty, q[1] + ty + tx]
  const c: Punto = [q[0] + tx + ty, q[1] + ty - tx]
  const d: Punto = [p[0] - tx + ty, p[1] - ty - tx]
  return turf.polygon([[a, b, c, d, a]])
}

/** Reparte la banqueta por giro de calle: el que más calle tiene se queda con todo lo que nadie reclama. */
function porGiro(
  banqueta: Area,
  calles: readonly (readonly Punto[])[],
  lote: readonly Punto[],
): { giro: number; area: Area | null }[] {
  const dentro = lote.length > 3 ? turf.polygon([[...lote]]) : null
  const tramos = new Map<number, { largo: number; franjas: Area[] }>(
    GIROS_DE_LOSAS.map((giro) => [giro, { largo: 0, franjas: [] }]),
  )
  for (const calle of calles) {
    for (let i = 1; i < calle.length; i++) {
      const [p, q] = [calle[i - 1] as Punto, calle[i] as Punto]
      const medio: Punto = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]
      if (dentro && !turf.booleanPointInPolygon(medio, dentro)) continue
      const giro = giroDe(p, q)
      const cerca = GIROS_DE_LOSAS.reduce((m, g) => (entre(g, giro) < entre(m, giro) ? g : m))
      const grupo = tramos.get(cerca) as { largo: number; franjas: Area[] }
      grupo.largo += Math.hypot(q[0] - p[0], q[1] - p[1])
      grupo.franjas.push(franja(p, q))
    }
  }
  const [principal, ...resto] = [...tramos].sort((a, b) => b[1].largo - a[1].largo)
  const piezas: { giro: number; area: Area | null }[] = []
  let queda: Area | null = banqueta
  for (const [giro, grupo] of resto) {
    if (!queda || grupo.largo < OTRA_CALLE || entre(giro, principal?.[0] ?? giro) < OTRO_GIRO)
      continue
    const zona = mas(grupo.franjas) as Area
    piezas.push({ giro, area: turf.intersect(turf.featureCollection([queda, zona])) })
    queda = menos(queda, [zona])
  }
  return [{ giro: principal?.[0] ?? GIRO_DEL_CAMPUS, area: queda }, ...piezas]
}

interface Casa {
  frente: Punto
  /** Hacia dónde mira la fachada, de largo uno. */
  mira: Punto
  largo: number
}

export function acabadoDeCondominio(c: {
  lote: readonly Punto[]
  /** Polígonos de la banqueta, cada uno con sus anillos. */
  banqueta: readonly Punto[][][]
  jardin: readonly Punto[][]
  calles: readonly (readonly Punto[])[]
  casas: readonly Casa[]
  /** Los suelos propios del conjunto: las losas no los pisan, y los de concreto también las llevan. */
  suelos: readonly { nombre?: string; anillo: Punto[]; superficie: string }[]
}): {
  guarniciones: Punto[][]
  elevadas: Pieza[]
  losas: { giro: number; anillos: Punto[][] }[]
} {
  // Las losas son una capa encima de todo el suelo: fuera canchas, cajones y albercas.
  const peatonal = c.banqueta.length
    ? menos(
        turf.multiPolygon(c.banqueta as Punto[][][]),
        c.suelos.map((s) => turf.polygon([s.anillo])),
      )
    : null
  const orillas = anillosDe(peatonal).flat()
  // Dentro de una zona con huecos: un número impar de sus anillos rodea el punto.
  const dentroDe = (anillos: readonly Punto[][]) => {
    const formas = anillos.map((a) => turf.polygon([a]))
    return (p: Punto) => formas.filter((f) => turf.booleanPointInPolygon(p, f)).length % 2 === 1
  }
  const enBanqueta = dentroDe(orillas)
  const enJardin = dentroDe(c.jardin)
  // Ni la entrada ni la puerta de una casa: hasta 6 m delante de su fachada.
  const frenteACasa = ([x, y]: Punto) =>
    c.casas.some(({ frente, mira, largo }) => {
      const [dx, dy] = [x - frente[0], y - frente[1]]
      const delante = dx * mira[0] + dy * mira[1]
      return delante > -1 && delante < 6 && Math.abs(dx * mira[1] - dy * mira[0]) < largo / 2 + 1.3
    })

  // La orilla de la banqueta, sin los cortes que le hace el borde del lote (ahí entra la calle) ni los de un
  // pavimento de coches que llega hasta ella (Sabbia): ahí no hay guarnición. El patio de calles sí la lleva.
  const sinGuarnicion = [
    c.lote,
    ...c.suelos
      .filter((s) => s.superficie === 'asfalto' && s.nombre !== 'Calles')
      .map((s) => s.anillo),
  ]
  const guarniciones: Punto[][] = []
  for (const anillo of orillas) {
    let linea: Punto[] = []
    for (let i = 1; i < anillo.length; i++) {
      const [p, q] = [anillo[i - 1] as Punto, anillo[i] as Punto]
      const medio: Punto = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]
      if (sinGuarnicion.some((borde) => distancia(medio, borde) < 0.3)) {
        if (linea.length > 1) guarniciones.push(linea)
        linea = []
        continue
      }
      if (!linea.length) linea.push(p)
      linea.push(q)
    }
    if (linea.length > 1) guarniciones.push(linea)
  }

  const sitios: Punto[] = []
  const elevadas: Pieza[] = []
  for (const linea of guarniciones) {
    // Por longitud acumulada: las orillas redondeadas traen muchos tramos cortos.
    let falta = CADA / 2
    for (let i = 1; i < linea.length; i++) {
      const [p, q] = [linea[i - 1] as Punto, linea[i] as Punto]
      const largo = Math.hypot(q[0] - p[0], q[1] - p[1])
      for (; falta < largo; falta += CADA) {
        const t: Punto = [(q[0] - p[0]) / largo, (q[1] - p[1]) / largo]
        const borde: Punto = [p[0] + t[0] * falta, p[1] + t[1] * falta]
        let n: Punto = [-t[1], t[0]]
        if (!enBanqueta([borde[0] + n[0] * 0.5, borde[1] + n[1] * 0.5])) n = [t[1], -t[0]]
        const o: Punto = [borde[0] - n[0] * FUERA, borde[1] - n[1] * FUERA]
        const puntas = [-1.3, 0, 1.3].map((k): Punto => [o[0] + t[0] * k, o[1] + t[1] * k])
        if (!puntas.every(enJardin) || frenteACasa(o)) continue
        if (sitios.some((v) => Math.hypot(v[0] - o[0], v[1] - o[1]) < 8)) continue
        elevadas.push(...mueble(o, t, n, TURNOS[sitios.length % TURNOS.length] as number))
        sitios.push(o)
      }
      falta -= largo
    }
  }
  const piezas = peatonal ? porGiro(peatonal, c.calles, c.lote) : []
  const losas = piezas.flatMap(({ giro, area }) =>
    anillosDe(area).map((anillos) => ({ giro, anillos })),
  )
  // Las terrazas, sin lo que tienen dentro.
  const otros = c.suelos
    .filter((s) => s.superficie !== 'concreto')
    .map((s) => turf.polygon([s.anillo]))
  const giroDeTerraza = piezas[0]?.giro
  for (const { anillo, superficie } of c.suelos) {
    if (superficie !== 'concreto') continue
    const giro =
      giroDeTerraza ??
      GIROS_DE_LOSAS.reduce((m, g) => {
        const lado = giroDe(anillo[0] as Punto, anillo[1] as Punto)
        return entre(g, lado) < entre(m, lado) ? g : m
      })
    for (const anillos of anillosDe(menos(turf.polygon([anillo]), otros)))
      losas.push({ giro, anillos })
    guarniciones.push([...anillo])
  }
  return { guarniciones, elevadas, losas }
}
