/**
 * El suelo y los edificios de las plazas, sin color propio (decisión del propietario, 2026-12-08: el color del mapa lo dan los marcadores,
 * por clase). Quedan dos cosas que no son color: el sitio, invisible pero pulsable (se puede tocar el suelo de una zona para abrirla),
 * y la elevación de los edificios al pasar el cursor o abrir la zona. Hover y selección se resuelven con feature-state.
 */
import type { ExpressionSpecification, LayerSpecification } from 'maplibre-gl'
import { LAYER, SOURCE } from '../ids.ts'
import { mapTheme as t } from '../theme.ts'
import { growingHeight } from './buildings.ts'

const state = (key: 'hover' | 'selected'): ExpressionSpecification => [
  'boolean',
  ['feature-state', key],
  false,
]

export function plazaGroundLayers(): LayerSpecification[] {
  return [
    {
      // Plaza confirmada y en obra: contorno punteado, sin color de identidad (todavía no es suya).
      id: LAYER.plazaSitesSoon,
      type: 'line',
      source: SOURCE.plazaSites,
      filter: ['get', 'comingSoon'],
      layout: { 'line-join': 'round' },
      paint: {
        'line-color': t.label.district,
        'line-width': 1.6,
        'line-dasharray': [2, 2],
        'line-opacity': 0.9,
      },
    },
    {
      // Sin color: solo da dónde tocar. Un `fill-opacity` de 0 no se dibuja y MapLibre lo sigue ofreciendo a las consultas.
      id: LAYER.plazaSitesFill,
      type: 'fill',
      source: SOURCE.plazaSites,
      filter: ['get', 'active'],
      paint: { 'fill-color': '#000000', 'fill-opacity': 0 },
    },
  ]
}

export function plazaBuildingLayers(plazaIds: readonly string[]): LayerSpecification[] {
  const isActive: ExpressionSpecification = ['in', ['get', 'plazaId'], ['literal', [...plazaIds]]]
  const recto: ExpressionSpecification = ['to-boolean', ['get', 'recto']]
  /** La capa de volúmenes de las plazas activas. Las piezas dibujadas a mano van aparte porque el redondeo de esquinas es de toda la capa. */
  const capaActiva = (
    id: string,
    filter: ExpressionSpecification,
    redondeadas: boolean,
  ): LayerSpecification => ({
    id,
    type: 'fill-extrusion',
    source: SOURCE.plazaBuildings,
    filter,
    ...(redondeadas ? { layout: { 'fill-extrusion-rounded-corner-distance': 0.8 } } : {}),
    paint: {
      'fill-extrusion-color': t.plaza.inactiveBuilding,
      /*
       * Al pasar el cursor, o al abrir la plaza, se eleva ligeramente. La elevación no pasa de la mitad
       * de la altura de la pieza: con 2,5 m fijos, una cancha de 0,6 m se veía de 3 m, un bloque, en
       * cuanto la zona se abría.
       */
      'fill-extrusion-height': growingHeight([
        '+',
        ['get', 'height'],
        [
          'min',
          ['*', ['get', 'height'], 0.5],
          ['case', state('selected'), 2.5, state('hover'), 1.5, 0],
        ],
      ]),
      'fill-extrusion-vertical-gradient': true,
    },
  })
  return [
    {
      id: LAYER.plazaBuildingsInactive,
      type: 'fill-extrusion',
      source: SOURCE.plazaBuildings,
      filter: ['!', isActive],
      paint: {
        'fill-extrusion-color': t.plaza.inactiveBuilding,
        'fill-extrusion-height': growingHeight(['get', 'height']),
        'fill-extrusion-vertical-gradient': true,
      },
    },
    capaActiva(LAYER.plazaBuildings, ['all', isActive, ['!', recto]], true),
    capaActiva(LAYER.plazaBuildingsRectos, ['all', isActive, recto], false),
  ]
}
