/**
 * Recorta los terrenos de un conjunto contra las calles de OpenStreetMap: lo que cae sobre la calzada o su banqueta se
 * quita. Los trazos de una captura satelital no empatan con las calles del mapa, y sin esto el terreno de obra se
 * pinta encima de la avenida.
 */
import * as turf from '@turf/turf'
import type { Feature, MultiPolygon, Polygon } from 'geojson'
import { aLocal, deLocal } from '../realismo/lib.ts'
import type { Conjunto } from './conjuntos.ts'

export interface Via {
  clase: string
  /** Un solo sentido: una avenida de doble calzada son dos vías así, cada una con su banqueta por fuera. */
  unSentido: boolean
  /** Longitud y latitud. */
  linea: [number, number][]
}

/** Mitad de la calzada más su banqueta, en metros, por clase de vía. */
const MITAD_M: Record<string, number> = { trunk: 12, primary: 10.5, secondary: 9.5, tertiary: 9.5 }
const MITAD_DE_BARRIO_M = 7.5
/** Mitad de una calzada de un solo sentido (unos 7 m) más su banqueta. */
const MITAD_UN_SENTIDO_M = 6.5
const mitad = (via: Via): number =>
  via.unSentido ? MITAD_UN_SENTIDO_M : (MITAD_M[via.clase] ?? MITAD_DE_BARRIO_M)
/** Un trozo que queda más chico que esto frente al mayor era del otro lado de la calle: se descarta. */
const TROZO_MINIMO = 0.15

type Region = Feature<Polygon | MultiPolygon>

export function recortarContraVias(
  conjunto: Conjunto,
  vias: readonly Via[],
  superficies: readonly string[],
): void {
  if (vias.length === 0) return
  const corredores = vias.map((via) =>
    turf.buffer(turf.lineString(via.linea), mitad(via), {
      units: 'meters',
    }),
  ) as Region[]
  const nuevos: Conjunto['suelos'] = []
  for (const suelo of conjunto.suelos) {
    if (!superficies.includes(suelo.superficie)) {
      nuevos.push(suelo)
      continue
    }
    const terreno = turf.polygon([suelo.anillo.map(([x, y]) => deLocal(x, y))])
    const libre = turf.difference(
      turf.featureCollection<Polygon | MultiPolygon>([terreno, ...corredores]),
    )
    if (!libre) continue
    const trozos = (
      libre.geometry.type === 'Polygon' ? [libre.geometry.coordinates] : libre.geometry.coordinates
    )
      .map((poligono) => ({ anillo: poligono[0] ?? [], area: turf.area(turf.polygon(poligono)) }))
      .sort((a, b) => b.area - a.area)
    const mayor = trozos[0]?.area ?? 0
    const grandes = trozos.filter((trozo) => trozo.area >= mayor * TROZO_MINIMO)
    for (const [i, trozo] of grandes.entries())
      nuevos.push({
        ...suelo,
        nombre: i === 0 ? suelo.nombre : `${suelo.nombre} (${i + 1})`,
        anillo: trozo.anillo.map(([lng, lat]) => aLocal(lng as number, lat as number)),
      })
  }
  conjunto.suelos = nuevos
}
