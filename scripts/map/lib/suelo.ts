/**
 * Suelo de un condominio. Regla del propietario: dentro no queda nada vacío. Todo el lote es jardín, cada calle lleva
 * banqueta a los dos lados, y encima van cajones, amenidades y edificios.
 */
import * as turf from '@turf/turf'
import type { Feature, LineString, MultiPolygon, Polygon, Position } from 'geojson'

type Area = Feature<Polygon | MultiPolygon>

/** Del eje de la calle a la orilla de la banqueta, en metros. */
export const MEDIA_BANQUETA = 3.6
/** Aire entre un edificio y el primer árbol, en metros. */
const JUNTO_A_EDIFICIO = 2.5

const poligono = (anillo: Position[]): Feature<Polygon> => {
  const [primero = [], ultimo = []] = [anillo[0], anillo[anillo.length - 1]]
  const cerrado = primero[0] === ultimo[0] && primero[1] === ultimo[1]
  return turf.polygon([cerrado ? anillo : [...anillo, primero]])
}

/** Ancho de la banqueta alrededor de un patio de calles propio, en metros. */
const BANQUETA_DE_PATIO = 1.8

/** La banqueta de las calles que cruzan el lote, y el jardín que queda libre para plantar. */
export function sueloDeCondominio(
  lote: Area,
  calles: Feature<LineString>[],
  edificios: Position[][],
  suelos: Position[][],
  patios: Position[][] = [],
): { banqueta: Area | null; jardin: Area | null } {
  const orillas = calles
    .filter((calle) => turf.booleanIntersects(calle, lote))
    .map((calle) => turf.buffer(calle, MEDIA_BANQUETA, { units: 'meters' }) as Area)
    .concat(
      patios.map((p) => turf.buffer(poligono(p), BANQUETA_DE_PATIO, { units: 'meters' }) as Area),
    )
  const unidas = orillas.length > 1 ? turf.union(turf.featureCollection(orillas)) : orillas[0]
  const banqueta = unidas ? turf.intersect(turf.featureCollection([unidas, lote])) : null
  const ocupado: Area[] = [
    ...(banqueta ? [banqueta] : []),
    ...suelos.map(poligono),
    ...edificios.map(
      (anillo) => turf.buffer(poligono(anillo), JUNTO_A_EDIFICIO, { units: 'meters' }) as Area,
    ),
  ]
  const jardin = ocupado.length ? turf.difference(turf.featureCollection([lote, ...ocupado])) : lote
  return { banqueta, jardin }
}
