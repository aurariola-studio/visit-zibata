/**
 * Lotes baldíos. Regla del propietario: lo que queda libre entre un condominio y sus vecinos suele ser terreno sin
 * construir, de tierra seca y cactáceas, no jardín.
 */
import * as turf from '@turf/turf'
import type { Feature, LineString, MultiPolygon, Polygon } from 'geojson'

type Area = Feature<Polygon | MultiPolygon>

/** Un hueco está entre dos condominios si queda a menos de esto de los dos, en metros. */
const ALCANCE = 40
/** Un baldío llega a esta distancia, o menos, de cada uno de sus dos vecinos. */
const TOCA = 4
/** Del eje de una calle a donde empieza el baldío: la tierra llega hasta la orilla de la calzada. */
const ORILLA_DE_CALLE = 2
/** Aire alrededor de una construcción. Con más quedaba una orilla sin pintar junto a cada barda. */
const JUNTO_A_EDIFICIO = 1
/** Un pedazo más angosto que el doble de esto es una lengüeta y no se pinta. */
const RECORTE = 2
const MINIMO_M2 = 150

const METROS = { units: 'meters' as const }

/** Los terrenos libres que quedan entre dos lotes, dentro de `limite`. */
export function baldios(
  lotes: Area[],
  limite: Area,
  calles: Feature<LineString>[],
  edificios: Area[],
  otros: Area[],
): Feature<Polygon>[] {
  const alrededor = lotes.map((l) => turf.buffer(l, ALCANCE, METROS) as Area)
  // Solo lo que está cerca de dos a la vez: lo que rodea a uno solo es campo, no un hueco entre vecinos.
  const entre = alrededor.flatMap((a, i) =>
    alrededor.slice(i + 1).flatMap((b) => turf.intersect(turf.featureCollection([a, b])) ?? []),
  )
  const junto = entre.length > 1 ? turf.union(turf.featureCollection(entre)) : entre[0]
  const cerca = junto && turf.intersect(turf.featureCollection([junto, limite]))
  if (!cerca) return []
  const caja = turf.bboxPolygon(turf.bbox(cerca) as [number, number, number, number])
  const toca = (f: Feature): boolean => turf.booleanIntersects(f, caja)
  const ocupado: Area[] = [
    ...lotes,
    ...calles.filter(toca).map((c) => turf.buffer(c, ORILLA_DE_CALLE, METROS) as Area),
    ...edificios.filter(toca).map((e) => turf.buffer(e, JUNTO_A_EDIFICIO, METROS) as Area),
    ...otros.filter(toca),
  ]
  const libre = turf.difference(turf.featureCollection([cerca, ...ocupado]))
  if (!libre) return []
  const orillas = lotes.map((l) => turf.buffer(l, TOCA, METROS) as Area)
  const tocaDos = (p: Feature<Polygon>): boolean =>
    orillas.filter((o) => turf.booleanIntersects(p, o)).length > 1
  return turf.flatten(libre).features.flatMap((pedazo) => {
    // Encoger y volver a inflar borra las lengüetas.
    const encogido = turf.buffer(pedazo, -RECORTE, METROS)
    const entero = encogido && turf.buffer(encogido, RECORTE, METROS)
    if (!entero) return []
    return turf.flatten(entero).features.filter((p) => turf.area(p) >= MINIMO_M2 && tocaDos(p))
  })
}
