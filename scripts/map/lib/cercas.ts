/**
 * La malla que rodea las zonas en obra (superficie `obra` de los conjuntos), como la ciclónica de la foto del
 * propietario: postes galvanizados, malla translúcida, tubo de arriba y dos hilos de púas. Sale del contorno de cada
 * terreno, se mete hacia adentro donde pisaría una calle o el lote de un vecino, se interrumpe en las puertas y no
 * corre por dentro de dos obras pegadas. Viaja en las teselas con las demás piezas elevadas (capa `pergolas`).
 */
import type { Position } from 'geojson'
import type { PiezaDeCancha } from './canchas.ts'
import { roundPositions } from './geo.ts'

/** Metros por grado a la latitud de Zibatá: de sobra para medir unos metros. */
const POR_LNG = 104_146
const POR_LAT = 110_574
/** Lo que se aparta la malla del eje de una calle. */
const DESPEJE_M = 5
const PASO_M = 0.5
const POSTE_CADA_M = 3
/** Menos que esto se pierde en la rejilla de la tesela. */
const GROSOR_M = 0.25
const POSTE_M = 0.35

type Punto = [number, number]

const aMetros = (p: Position): Punto => [(p[0] as number) * POR_LNG, (p[1] as number) * POR_LAT]
const aGrados = ([x, y]: Punto): Position => [x / POR_LNG, y / POR_LAT]

const aLoLargo = ([x, y]: Punto, a: Punto, b: Punto): number => {
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]]
  const l = dx * dx + dy * dy
  const t = l ? Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / l)) : 0
  return Math.hypot(x - a[0] - t * dx, y - a[1] - t * dy)
}

const aLaLinea = (p: Punto, linea: readonly Punto[]): number =>
  linea.slice(1).reduce((d, b, i) => Math.min(d, aLoLargo(p, linea[i] as Punto, b)), Infinity)

const dentro = ([x, y]: Punto, anillo: readonly Punto[]): boolean => {
  let si = false
  for (let i = 0, j = anillo.length - 1; i < anillo.length; j = i++) {
    const [a, b] = [anillo[i] as Punto, anillo[j] as Punto]
    if (a[1] > y !== b[1] > y && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]) si = !si
  }
  return si
}

/** Douglas-Peucker: deja solo los quiebres que se apartan más de `tolerancia`. */
const simplifica = (linea: Punto[], tolerancia: number): Punto[] => {
  if (linea.length < 3) return linea
  const [a, b] = [linea[0] as Punto, linea[linea.length - 1] as Punto]
  let [peor, en] = [0, 0]
  for (let i = 1; i < linea.length - 1; i++) {
    const d = aLoLargo(linea[i] as Punto, a, b)
    if (d > peor) [peor, en] = [d, i]
  }
  if (peor <= tolerancia) return [a, b]
  return [
    ...simplifica(linea.slice(0, en + 1), tolerancia).slice(0, -1),
    ...simplifica(linea.slice(en), tolerancia),
  ]
}

/**
 * Los tramos de malla (en metros) alrededor de cada obra. `calles` son líneas, `vecinos` y `puertas` anillos cerrados.
 */
export function tramosDeCerca(
  obras: readonly (readonly Position[])[],
  calles: readonly (readonly Position[])[],
  vecinos: readonly (readonly Position[])[],
  puertas: readonly (readonly Position[])[],
): Punto[][] {
  const anillos = obras.map((o) => o.map(aMetros))
  const ejes = calles.map((c) => c.map(aMetros))
  const lotes = vecinos.map((v) => v.map(aMetros))
  const bocas = puertas.map((v) => v.map(aMetros))
  const ocupado = (p: Punto): boolean =>
    ejes.some((c) => aLaLinea(p, c) < DESPEJE_M) || lotes.some((l) => dentro(p, l))

  return anillos.flatMap((anillo, propio) => {
    const area = anillo
      .slice(1)
      .reduce((s, b, i) => s + (anillo[i] as Punto)[0] * b[1] - b[0] * (anillo[i] as Punto)[1], 0)
    const giro = Math.sign(area)
    const muestras: (Punto | null)[] = anillo.slice(1).flatMap((b, i) => {
      const a = anillo[i] as Punto
      const largo = Math.hypot(b[0] - a[0], b[1] - a[1])
      // Hacia adentro del terreno.
      const n: Punto = [(-(b[1] - a[1]) / largo) * giro, ((b[0] - a[0]) / largo) * giro]
      return Array.from({ length: Math.ceil(largo / PASO_M) }, (_, k): Punto | null => {
        const t = (k * PASO_M) / largo
        const p: Punto = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
        let pasos = 0
        while (pasos < 60 && ocupado(p)) {
          p[0] += n[0] * PASO_M
          p[1] += n[1] * PASO_M
          pasos++
        }
        const enOtraObra = anillos.some(
          (otra, j) => j !== propio && (dentro(p, otra) || aLaLinea(p, otra) < 1.5),
        )
        return pasos === 60 || enOtraObra || bocas.some((boca) => dentro(p, boca)) ? null : p
      })
    })
    // Se empieza a recorrer en un hueco para que ningún tramo quede partido en el arranque del anillo.
    const hueco = muestras.indexOf(null)
    const vuelta =
      hueco < 0
        ? [...muestras, muestras[0] ?? null]
        : [...muestras.slice(hueco), ...muestras.slice(0, hueco)]
    const tramos: Punto[][] = []
    let actual: Punto[] = []
    for (const p of [...vuelta, null]) {
      if (p) actual.push(p)
      else {
        if (actual.length > 6) tramos.push(simplifica(actual, 0.6))
        actual = []
      }
    }
    return tramos
  })
}

export function piezasDeCerca(tramos: readonly (readonly Punto[])[]): PiezaDeCancha[] {
  const salida: PiezaDeCancha[] = []
  const pieza = (
    tipo: PiezaDeCancha['properties']['tipo'],
    base: number,
    height: number,
    a: Punto,
    b: Punto,
    grosor: number,
  ): void => {
    const largo = Math.hypot(b[0] - a[0], b[1] - a[1])
    const n: Punto = [
      ((-(b[1] - a[1]) / largo) * grosor) / 2,
      (((b[0] - a[0]) / largo) * grosor) / 2,
    ]
    const anillo = [
      [a[0] - n[0], a[1] - n[1]],
      [b[0] - n[0], b[1] - n[1]],
      [b[0] + n[0], b[1] + n[1]],
      [a[0] + n[0], a[1] + n[1]],
      [a[0] - n[0], a[1] - n[1]],
    ] as Punto[]
    salida.push({
      type: 'Feature',
      properties: { tipo, base, height },
      geometry: { type: 'Polygon', coordinates: [roundPositions(anillo.map(aGrados))] },
    })
  }
  for (const tramo of tramos) {
    for (const [i, b] of tramo.slice(1).entries()) {
      const a = tramo[i] as Punto
      const largo = Math.hypot(b[0] - a[0], b[1] - a[1])
      if (largo < 0.5) continue
      pieza('malla', 0, 2.1, a, b, GROSOR_M)
      pieza('galvanizado', 2, 2.15, a, b, GROSOR_M)
      pieza('galvanizado', 2.4, 2.47, a, b, GROSOR_M)
      pieza('galvanizado', 2.68, 2.75, a, b, GROSOR_M)
      const n = Math.ceil(largo / POSTE_CADA_M)
      const u: Punto = [(b[0] - a[0]) / largo, (b[1] - a[1]) / largo]
      for (let k = 0; k <= n; k++) {
        const c: Punto = [a[0] + (u[0] * largo * k) / n, a[1] + (u[1] * largo * k) / n]
        pieza(
          'galvanizado',
          0,
          2.8,
          [c[0] - (u[0] * POSTE_M) / 2, c[1] - (u[1] * POSTE_M) / 2],
          [c[0] + (u[0] * POSTE_M) / 2, c[1] + (u[1] * POSTE_M) / 2],
          POSTE_M,
        )
      }
    }
  }
  return salida
}

/** Muro de 2,2 m por cada tramo de una polilínea en lng/lat. */
export function piezasDeMuro(lineas: readonly (readonly [number, number][])[]): PiezaDeCancha[] {
  return lineas.flatMap((linea) =>
    linea.slice(1).map((hasta, i): PiezaDeCancha => {
      const desde = linea[i] as [number, number]
      const porLng = 111_320 * Math.cos((desde[1] * Math.PI) / 180)
      const [dx, dy] = [(hasta[0] - desde[0]) * porLng, (hasta[1] - desde[1]) * 111_320]
      const l = Math.hypot(dx, dy) || 1
      // Medio grosor de 15 cm, a un lado y otro.
      const [ox, oy] = [((-dy / l) * 0.15) / porLng, ((dx / l) * 0.15) / 111_320]
      return {
        type: 'Feature',
        properties: { tipo: 'muro', base: 0, height: 2.2 },
        geometry: {
          type: 'Polygon',
          coordinates: [
            [
              [desde[0] + ox, desde[1] + oy],
              [desde[0] - ox, desde[1] - oy],
              [hasta[0] - ox, hasta[1] - oy],
              [hasta[0] + ox, hasta[1] + oy],
              [desde[0] + ox, desde[1] + oy],
            ],
          ],
        },
      }
    }),
  )
}
