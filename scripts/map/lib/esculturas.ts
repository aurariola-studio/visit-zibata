/**
 * Los arbustos de la isla de una escultura de rotonda (volumenes-propios.json, `esculturas`): dos macizos tupidos en
 * forma de coma, uno al noreste y otro al sur suroeste de la escultura, y matorral ralo al oeste y al este. El reparto
 * es el que se ve en la rotonda, dibujado por sectores sobre la isla de OpenStreetMap. Aquí solo se calculan los sitios;
 * las matas son las del catálogo. La escultura en sí es una malla lisa que se genera en el navegador
 * (src/features/map/realismo/escultura.ts).
 */
import type { Position } from 'geojson'

const METROS_POR_GRADO = 111_320
/** Radio de la isla (parque de OpenStreetMap), en metros. */
export const RADIO_DE_LA_ISLA_M = 26

/** Un sector: ángulo en grados desde el este hacia el norte, y sus bordes en fracciones del radio de la isla. */
type Borde = readonly [angulo: number, dentro: number, fuera: number]
const COMA: readonly Borde[] = [
  [32, 0.38, 0.42],
  [42, 0.4, 0.66],
  [55, 0.4, 0.84],
  [70, 0.45, 0.89],
  [85, 0.56, 0.89],
  [100, 0.72, 0.89],
  [112, 0.84, 0.88],
]
const RALO: readonly Borde[] = [
  [-28, 0.6, 0.72],
  [-5, 0.48, 0.82],
  [28, 0.62, 0.74],
]
/** El segundo de cada par es el primero girado casi media vuelta. */
const GIROS = [0, 185]

/** Retícula movida por un ruido fijo, para que no se vea y el resultado sea siempre el mismo. */
function sembrar(centro: [number, number], sector: readonly Borde[], cadaM: number): Position[] {
  const [lng0, lat0] = centro
  const porLng = METROS_POR_GRADO * Math.cos((lat0 * Math.PI) / 180)
  const ruido = (n: number) => {
    const s = Math.sin(n) * 43758.5453
    return s - Math.floor(s) - 0.5
  }
  const sitios: Position[] = []
  const n = Math.ceil(RADIO_DE_LA_ISLA_M / cadaM)
  for (let i = -n; i <= n; i++)
    for (let j = -n; j <= n; j++) {
      const este = (i + 0.6 * ruido(i * 12.9898 + j * 78.233)) * cadaM
      const norte = (j + 0.6 * ruido(i * 39.425 + j * 11.135)) * cadaM
      const r = Math.hypot(este, norte) / RADIO_DE_LA_ISLA_M
      const angulo = (Math.atan2(norte, este) * 180) / Math.PI
      const dentro = GIROS.some((giro) => {
        // El mismo ángulo, contado desde donde empieza el sector.
        const desde = sector[0]?.[0] ?? 0
        const a = desde + ((((angulo - giro - desde) % 360) + 360) % 360)
        const k = sector.findIndex((borde) => borde[0] >= a)
        const [p, q] = [sector[k - 1], sector[k]]
        if (!p || !q) return false
        const t = (a - p[0]) / (q[0] - p[0])
        return r >= p[1] + (q[1] - p[1]) * t && r <= p[2] + (q[2] - p[2]) * t
      })
      if (dentro) sitios.push([lng0 + este / porLng, lat0 + norte / METROS_POR_GRADO])
    }
  return sitios
}

/** Las matas de los dos macizos: tan juntas que se tocan y se leen como una sola masa. */
export function sitiosDeMacizos(centro: [number, number]): Position[] {
  return sembrar(centro, COMA, 1)
}

/** Las matas sueltas del matorral de los costados. */
export function sitiosDeMatorral(centro: [number, number]): Position[] {
  return sembrar(centro, RALO, 2.6)
}
