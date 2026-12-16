/**
 * Los volúmenes de las zonas sobre el mapa realista: claros como los demás edificios, sus canchas en verde, con
 * esquinas vivas y los food trucks levantados. Sin color por zona. Devuelve la función que deja el mapa como estaba.
 */
import type { ExpressionSpecification, Map as MapLibreMap } from 'maplibre-gl'
import { LAYER } from '../style/ids.ts'
import { growingHeight } from '../style/layers/buildings.ts'
import { ALTO_CANCHA, ALTO_EDIFICIO, BAJO_FOODTRUCK } from './zonasLayer.ts'

/** Algo frío a propósito: la luz cálida del mapa lo deja en el blanco de las casas. */
const BLANCO = '#f7fcff'
const CESPED = '#86ad5c'

export function tintarZonas(map: MapLibreMap): () => void {
  const deshacer: (() => void)[] = []
  const pintar = (
    capa: string,
    propiedad: Parameters<MapLibreMap['setPaintProperty']>[1],
    valor: ExpressionSpecification,
  ): void => {
    if (!map.getLayer(capa)) return
    const antes = map.getPaintProperty(capa, propiedad)
    map.setPaintProperty(capa, propiedad, valor)
    deshacer.push(() => map.setPaintProperty(capa, propiedad, antes))
  }

  const volumen: ExpressionSpecification = [
    'case',
    ['<', ['get', 'height'], ALTO_CANCHA],
    CESPED,
    BLANCO,
  ]
  for (const capa of [LAYER.plazaBuildings, LAYER.plazaBuildingsRectos]) {
    pintar(capa, 'fill-extrusion-color', volumen)
  }
  // Los food trucks van levantados del piso, para que se les vean las ruedas.
  pintar(
    LAYER.plazaBuildingsRectos,
    'fill-extrusion-base',
    growingHeight([
      'case',
      ['all', ['>=', ['get', 'height'], ALTO_CANCHA], ['<', ['get', 'height'], ALTO_EDIFICIO]],
      BAJO_FOODTRUCK,
      0,
    ]),
  )
  // Esquinas vivas, como las casas.
  if (map.getLayer(LAYER.plazaBuildings)) {
    const antes = map.getLayoutProperty(
      LAYER.plazaBuildings,
      'fill-extrusion-rounded-corner-distance',
    )
    map.setLayoutProperty(LAYER.plazaBuildings, 'fill-extrusion-rounded-corner-distance', 0)
    deshacer.push(() =>
      map.setLayoutProperty(LAYER.plazaBuildings, 'fill-extrusion-rounded-corner-distance', antes),
    )
  }
  return () => {
    for (const paso of deshacer.splice(0).reverse()) paso()
  }
}
