/**
 * Capas de realismo nativas: suelo de Sentinel-2 dentro del contorno y, en todo el mapa, el relieve sombreado con
 * tinte por altitud que dibuja la GPU a partir del modelo de elevación (nítido a cualquier zoom, sin imagen
 * horneada), más las calles principales de la región. Los datos salen de `npm run map:build:realismo` y se sirven
 * del mismo origen (public/map/realismo).
 *
 * Con el realismo apagado nada de esto entra en el estilo, así que no se descarga ni un byte.
 */
import type {
  ExpressionSpecification,
  LayerSpecification,
  LightSpecification,
  SkySpecification,
  SourceSpecification,
} from 'maplibre-gl'
import {
  CESPED_ID,
  FRANJAS_FINAS_ID,
  FRANJAS_ID,
  GRANO_ID,
  TIERRA_ID,
} from '../../realismo/cesped.ts'
import { CONCRETO_ID } from '../../realismo/concreto.ts'
import descriptor from '../../realismo/descriptor.json'
import { LOSAS_ID } from '../../realismo/losas.ts'
import { ANCHO_FRANJA_M } from '../franjas.ts'
import { SOURCE } from '../ids.ts'

export interface RealismoStyleOptions {
  /** URL absoluta de la carpeta con los datos (termina en "/"). */
  baseUrl: string
}

export const realismoTheme = {
  groundOutside: '#9ea375',
  groundZibata: '#9ea375',
  areaVerde: '#4f8a2f',
  parque: '#5a9a33',
  andador: '#d5d2c9',
  callePasto: '#79a24f',
  rayaDeCancha: '#f6f4ea',
  boundaryEdge: '#cdbfa7',
  road: '#aea69c',
  roadCasing: '#f6ecda',
  calleLejos: '#cdc2b2',
  agua: '#6db6b4',
  aguaBorde: '#d9ceb0',
  loteCasas: '#eed3b8',
  loteComercio: '#e8d6c1',
  sky: { sky: '#b9cfe0', horizon: '#f3dcc0', fog: '#efd9bd' },
  light: '#fff0dc',
} as const

export const realismoLight: LightSpecification = {
  anchor: 'map',
  color: realismoTheme.light,
  intensity: 0.5,
  position: [1.6, 225, 34],
}

export const realismoSky: SkySpecification = {
  'sky-color': realismoTheme.sky.sky,
  'horizon-color': realismoTheme.sky.horizon,
  'fog-color': realismoTheme.sky.fog,
  'sky-horizon-blend': 0.6,
  'horizon-fog-blend': 0.7,
  'fog-ground-blend': 0.7,
  'atmosphere-blend': 0,
}

type Esquinas = [[number, number], [number, number], [number, number], [number, number]]

/** Lo que se pinta en cada superficie de volumenes-propios.json (`canchas`). */
const SUPERFICIES: ExpressionSpecification = [
  'match',
  ['coalesce', ['get', 'superficie'], ''],
  'futbol',
  '#5f9440',
  'cesped',
  '#6f9e4a',
  'basquetbol',
  '#c9825c',
  'basquetbol-azul',
  '#5873b4',
  'basquetbol-gris',
  '#a9d6ea',
  'padel',
  '#4b8f7a',
  // La misma cancha de pádel (rayas, cristal y red) con la superficie azul que tiene en Intercepta.
  'padel-azul',
  '#2f5fae',
  'pickleball',
  '#4f86d6',
  // Las canchas de Tähi: terracota con rayas blancas, la cocina en rojo y el piso naranja alrededor.
  'pickleball-terracota',
  '#c9694c',
  'cancha-roja',
  '#a33b36',
  'cancha-naranja',
  '#d79a45',
  'pista',
  '#c26e50',
  'arena',
  '#e4d3a4',
  'tierra',
  '#b6a070',
  'grava',
  '#a8a49b',
  'obra',
  '#a8916a',
  'concreto',
  '#cbc8bf',
  'agua',
  '#3fa3bc',
  'hule',
  '#57a860',
  // Pasto sintético: más claro y amarillento que el natural, con su propio grano y corte (ver `realismo-sintetico-*`).
  'sintetico',
  '#6aa94a',
  // Tierra apisonada de lo que aún no se termina en un parque, más clara y gris que la de la obra.
  'tierra-seca',
  '#b3a982',
  'adoquin',
  '#c3a394',
  'mesa',
  '#2f6f8f',
  'estacionamiento',
  '#8d9298',
  'asfalto',
  '#aea69c',
  // El campo de golf: el rough oscuro y parejo, la calle de juego más viva y el green el más claro y liso.
  'rough',
  '#587c42',
  'calle',
  '#6d9a4c',
  'green',
  '#86b25f',
  '#a9c47f',
]

/** Un largo en metros como ancho de línea de pantalla: crece al doble por nivel de zoom y mantiene los metros. */
const metros = (m: number): ExpressionSpecification =>
  [
    'interpolate',
    ['exponential', 2],
    ['zoom'],
    15,
    m / (METROS_POR_PIXEL_Z0 / 2 ** 15),
    19,
    m / (METROS_POR_PIXEL_Z0 / 2 ** 19),
  ] as ExpressionSpecification

const porZoom = (...pasos: [number, number][]): ExpressionSpecification =>
  ['interpolate', ['linear'], ['zoom'], ...pasos.flat()] as unknown as ExpressionSpecification

/** Las calles pasan a asfalto con banqueta clara y las veredas a andadores continuos y claros. */
export function withRealismoRoads(roads: LayerSpecification[]): LayerSpecification[] {
  return roads.map(conRealismoDeCalle).flatMap(conConcreto)
}

/**
 * Los andadores se pintan debajo de los pisos duros, que los tapan: el que llega a uno queda borde con borde, sin hueco
 * ni encime (ver `arrima` en scripts/map/lib/banquetas.ts). Sobre pasto, tierra y las pistas que cruzan van encima.
 */
export function andadoresBajoElPiso(
  suelo: LayerSpecification[],
  vias: LayerSpecification[],
): LayerSpecification[] {
  const esAndador = (layer: LayerSpecification) => layer.id.startsWith('road-path')
  const donde = suelo.findIndex((layer) => layer.id === 'landuse-pitch-pavimento')
  return [
    ...suelo.slice(0, donde),
    ...vias.filter(esAndador),
    ...suelo.slice(donde),
    ...vias.filter((layer) => !esAndador(layer)),
  ]
}

/**
 * La franja de pasto de las avenidas va debajo de los usos de suelo, las canchas, los estacionamientos y las
 * plazas, no encima: sobre el suelo, su borde difuminado teñía de verde lo que no es pasto.
 */
export function pastoDeCalles(roads: LayerSpecification[]): LayerSpecification[] {
  return roads.flatMap(conPastoDeCalle)
}

/** Metros de calzada de cada avenida, para que la franja de pasto cubra también el sitio de sus árboles. */
const CALZADA_M: Record<string, number> = {
  'road-tertiary-casing': 11,
  'road-primary-casing': 13,
  'road-highway-casing': 17,
}
/** Pasto a cada lado de la calzada: llega a los árboles de avenida (a 8 m del eje) y un poco más. */
const PASTO_POR_LADO_M = 11
// MapLibre dibuja teselas de 512 px: 78 271 m por píxel en z0, por el coseno de la latitud de Zibatá.
const METROS_POR_PIXEL_Z0 = 73_250

/**
 * Una sola franja de pasto, suave y sin bordes marcados, junto a las avenidas: es donde van sus árboles. En las
 * calles de barrio no hay franja porque no llevan árboles (cada árbol cuesta datos) y un verde sin ellos se lee
 * como una línea de borde.
 */
function conPastoDeCalle(layer: LayerSpecification): LayerSpecification[] {
  const calzada = CALZADA_M[layer.id]
  if (!calzada || layer.type !== 'line') return []
  const total = calzada + 2 * PASTO_POR_LADO_M
  // El ancho es de pantalla: crece al doble por nivel de zoom para mantener los metros.
  const px = (z: number) => total / (METROS_POR_PIXEL_Z0 / 2 ** z)
  return [
    {
      ...layer,
      id: `${layer.id}-pasto`,
      minzoom: 16,
      paint: {
        'line-color': realismoTheme.callePasto,
        'line-width': ['interpolate', ['exponential', 2], ['zoom'], 15, px(15), 19, px(19)],
        'line-blur': porZoom([16, 2], [19, 14]),
        'line-opacity': porZoom([16, 0], [17.2, 0.6]),
      },
      metadata: { franja: 'pasto' },
    } as LayerSpecification,
    {
      ...layer,
      id: `${layer.id}-pasto-textura`,
      minzoom: 16,
      paint: {
        'line-pattern': CESPED_ID,
        'line-width': ['interpolate', ['exponential', 2], ['zoom'], 15, px(15), 19, px(19)],
        'line-blur': porZoom([16, 2], [19, 14]),
        'line-opacity': porZoom([16, 0], [17.2, 0.75]),
      },
      metadata: { franja: 'pasto' },
    } as LayerSpecification,
  ]
}

/** El andador de cerca lleva concreto con grano y juntas; de lejos se queda liso, que ahí el grano solo parpadea. */
function conConcreto(layer: LayerSpecification): LayerSpecification[] {
  if (layer.id !== 'road-path' || layer.type !== 'line') return [layer]
  return [
    layer,
    {
      ...layer,
      id: 'road-path-concreto',
      minzoom: 17,
      // Puntas redondas como el andador liso de abajo: con otra punta se ve una pieza distinta al final de cada uno.
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-pattern': CONCRETO_ID, 'line-width': metros(2.8) },
    },
  ]
}

function conRealismoDeCalle(layer: LayerSpecification): LayerSpecification {
  if (layer.type !== 'line') return layer
  {
    if (layer.id === 'road-path') {
      const { 'line-dasharray': _punteado, ...paint } = layer.paint ?? {}
      return {
        ...layer,
        // Los andadores que repetían una banqueta los sustituyen sus trozos (ver scripts/map/lib/banquetas.ts).
        filter: ['all', ['==', ['get', 'class'], 'path'], ['!', ['has', 'recortado']]],
        paint: {
          ...paint,
          // Gris claro, como los andadores de Zibatá: el pasto entre ellos y la calzada los separa de la calle.
          'line-color': realismoTheme.andador,
          'line-width': metros(2.8),
          'line-opacity': 1,
        },
      }
    }
    const color: ExpressionSpecification | string = layer.id.endsWith('-casing')
      ? realismoTheme.roadCasing
      : ([
          'interpolate',
          ['linear'],
          ['zoom'],
          13.5,
          realismoTheme.calleLejos,
          15,
          realismoTheme.road,
        ] as ExpressionSpecification)
    return { ...layer, paint: { ...layer.paint, 'line-color': color } }
  }
}

const bounds = (e: Esquinas): [number, number, number, number] => [
  e[0][0],
  e[2][1],
  e[1][0],
  e[0][1],
]

export function realismoSources(
  options: RealismoStyleOptions,
): Record<string, SourceSpecification> {
  const { baseUrl } = options
  const sources: Record<string, SourceSpecification> = {
    [SOURCE.soil]: {
      type: 'image',
      url: `${baseUrl}suelo.webp`,
      coordinates: descriptor.suelo.coordenadas as Esquinas,
    },
    [SOURCE.relief]: {
      type: 'raster-dem',
      tiles: [`${baseUrl}relieve/{z}/{x}/{y}.webp`],
      tileSize: 512,
      minzoom: descriptor.relieve.minzoom,
      maxzoom: descriptor.relieve.zoom,
      bounds: bounds(descriptor.region.coordenadas as Esquinas),
      encoding: 'terrarium',
    },
  }
  sources[SOURCE.contextRoads] = { type: 'geojson', data: `${baseUrl}vias.geojson` }
  return sources
}

/**
 * Portales y arcos de acceso (`elevadas` de un conjunto): van encima de las calles, porque pasan sobre ellas. En las
 * capas del suelo las líneas de las calles se pintaban por encima de la marquesina.
 */
export function realismoPortalLayers(): LayerSpecification[] {
  return [
    {
      // Pintura de los pasos peatonales: plana, blanca, sobre la calle y bajo todo lo que se levanta.
      id: 'pasos-peatonales',
      type: 'fill',
      source: SOURCE.base,
      'source-layer': 'pasos',
      minzoom: 16,
      paint: { 'fill-color': '#ffffff' },
    },
    {
      id: 'portales-3d',
      type: 'fill-extrusion',
      source: SOURCE.base,
      'source-layer': 'pergolas',
      minzoom: 16,
      filter: [
        'in',
        ['get', 'tipo'],
        [
          'literal',
          [
            'portal',
            'naranja',
            'piedra',
            'coral',
            'ambar',
            'reja',
            'mata',
            'madera',
            'farol',
            'verde',
            'azul',
            'vela',
            'pasto',
            'concreto',
            'amarillo',
            'morado',
            'terracota',
            'miel',
            'crema',
            'roca',
            'tabaco',
            'adoquin',
            'adoquin2',
            'rocaosc',
            'rocaclara',
            'rocaocre',
            'rocagris',
            'forja',
          ],
        ],
      ],
      paint: {
        'fill-extrusion-color': [
          'match',
          ['get', 'tipo'],
          'naranja',
          '#d9702b',
          'piedra',
          '#b3ada4',
          'coral',
          '#ff8a6e',
          'ambar',
          '#ffbc4a',
          'reja',
          '#dfe3e6',
          'mata',
          '#5f8f43',
          'madera',
          '#9a6a44',
          'farol',
          '#55585c',
          'verde',
          '#3e6b4b',
          'azul',
          '#3b6fc4',
          'vela',
          '#d8c29a',
          'pasto',
          '#679446',
          'concreto',
          '#cbc8c0',
          'amarillo',
          '#f0b400',
          'morado',
          '#4a2e8a',
          'terracota',
          '#a8553a',
          'miel',
          '#cf9650',
          'crema',
          '#ecdc9c',
          'roca',
          '#7d756a',
          'tabaco',
          '#43322a',
          'adoquin',
          '#8a7568',
          'adoquin2',
          '#9d8777',
          'rocaosc',
          '#6c655c',
          'rocaclara',
          '#938b7f',
          'rocaocre',
          '#8c7e69',
          'forja',
          '#2c2f33',
          'rocagris',
          '#85827b',
          '#e4e1d8',
        ],
        'fill-extrusion-base': ['get', 'base'],
        'fill-extrusion-height': ['get', 'height'],
        'fill-extrusion-vertical-gradient': false,
      },
    },
  ]
}

/** Mete el relieve y el suelo en el orden del terreno y repinta el fondo con el verde salvia del realismo. */
export function withRealismoGround(
  ground: LayerSpecification[],
  pasto: LayerSpecification[] = [],
): LayerSpecification[] {
  const layers: LayerSpecification[] = []
  for (const layer of ground) {
    if (layer.id === 'landuse-built') {
      layers.push(
        {
          id: 'realismo-tinte',
          type: 'color-relief',
          source: SOURCE.relief,
          paint: {
            'color-relief-opacity': 0.85,
            'color-relief-color': [
              'interpolate',
              ['linear'],
              ['elevation'],
              1930,
              '#aeb083',
              2060,
              '#969c6b',
              2200,
              '#7d8b58',
              2320,
              '#5f7143',
            ] as ExpressionSpecification,
          },
        },
        {
          id: 'realismo-relieve',
          type: 'hillshade',
          source: SOURCE.relief,
          paint: {
            'hillshade-exaggeration': 0.8,
            'hillshade-illumination-direction': 225,
            'hillshade-shadow-color': '#34411f',
            'hillshade-highlight-color': '#ebe8c9',
            'hillshade-accent-color': '#4f5f33',
          },
        },
      )
    }
    if (layer.id === 'landuse-green') {
      layers.push({
        id: 'realismo-suelo',
        type: 'raster',
        source: SOURCE.soil,
        paint: {
          // De cerca la imagen de 10 m por píxel se ve borrosa: se desvanece del todo hacia el zoom 17 (los bloques de la compresión se ampliaban hasta verse) y toman el mando los colores vectoriales.
          'raster-opacity': [
            'interpolate',
            ['linear'],
            ['zoom'],
            14.5,
            0.55,
            16,
            0.3,
            17,
            0.04,
          ] as ExpressionSpecification,
          'raster-saturation': 0.35,
          'raster-contrast': -0.05,
          'raster-brightness-min': 0.21,
        },
      })
    }
    if (layer.id === 'landuse-built' && layer.type === 'fill') {
      // La franja de pasto de las avenidas queda debajo de todo el suelo que se pinta encima.
      layers.push(...pasto)
      // Los usos de suelo urbanos y de cultivo son polígonos de OpenStreetMap que llegan más allá del contorno: opacos
      // tapaban el relieve y se veían como manchas planas de bordes rectos. Translúcidos, solo tiñen.
      layers.push({
        ...layer,
        paint: {
          ...layer.paint,
          'fill-color': [
            'match',
            ['get', 'class'],
            'residential',
            realismoTheme.loteCasas,
            'farmland',
            '#c9b27c',
            realismoTheme.loteComercio,
          ] as ExpressionSpecification,
          'fill-opacity': [
            'interpolate',
            ['linear'],
            ['zoom'],
            14.5,
            0.38,
            17,
            0.65,
          ] as ExpressionSpecification,
        },
      })
    } else if (layer.id === 'landuse-green' && layer.type === 'fill') {
      // Translúcido y de un verde medio: los parques, el golf y los pastos de OpenStreetMap (también los grandes de
      // fuera del contorno) eran un verde pálido plano que tapaba el suelo, y se leía como una piscina o un polígono.
      layers.push({
        ...layer,
        paint: {
          ...layer.paint,
          // El parque lleva un verde propio y más lleno, para que se lea como parque y no como suelo.
          'fill-color': [
            'match',
            ['get', 'class'],
            'park',
            realismoTheme.parque,
            realismoTheme.areaVerde,
          ] as ExpressionSpecification,
          'fill-opacity': [
            'interpolate',
            ['linear'],
            ['zoom'],
            12,
            0.16,
            16,
            ['match', ['get', 'class'], 'park', 0.55, 0.3],
            17.5,
            ['match', ['get', 'class'], 'park', 0.82, 0.5],
          ] as ExpressionSpecification,
        },
      })
      // Mota el verde parejo de los parques de cerca (textura de ruido hecha en el navegador, ver cesped.ts).
      layers.push({
        id: 'realismo-cesped',
        type: 'fill',
        source: SOURCE.base,
        'source-layer': 'landuse',
        minzoom: 16,
        filter: ['in', ['get', 'class'], ['literal', ['park', 'garden', 'grass']]],
        paint: {
          'fill-pattern': CESPED_ID,
          'fill-opacity': [
            'interpolate',
            ['linear'],
            ['zoom'],
            16,
            0,
            17.5,
            0.7,
          ] as ExpressionSpecification,
        },
      })
    } else if (layer.id === 'landuse-pitch' && layer.type === 'fill') {
      // Todo cae dentro del polígono de la cancha (los vecinos quedan a pocos metros): las líneas se desplazan hacia
      // adentro la mitad de su ancho, nada pinta fuera.
      const dentro = (m: number): ExpressionSpecification => metros(m / 2)
      const enSuperficie = (...tipos: string[]): ExpressionSpecification =>
        [
          'in',
          ['coalesce', ['get', 'superficie'], ''],
          ['literal', tipos],
        ] as ExpressionSpecification
      layers.push(
        { ...layer, paint: { ...layer.paint, 'fill-color': SUPERFICIES } },
        {
          // De lejos (la capa de las canchas arranca en 14,5) el campo de golf ya se ve como campo.
          id: 'realismo-golf-lejos',
          type: 'fill',
          source: SOURCE.base,
          'source-layer': 'landuse',
          minzoom: 11,
          maxzoom: 15.5,
          filter: [
            'all',
            ['==', ['get', 'class'], 'pitch'],
            enSuperficie('rough', 'calle', 'green'),
          ],
          paint: {
            // Verdes apagados y algo translúcidos: dejan pasar el relieve y se funden con el terreno, no son un parche liso.
            'fill-color': [
              'match',
              ['get', 'superficie'],
              'rough',
              '#6b8d52',
              'green',
              '#94b86f',
              '#82ad5f',
            ] as ExpressionSpecification,
            'fill-opacity': porZoom([11, 0.7], [14.5, 0.85], [15.5, 0]),
          },
        },
        {
          // El grano también de lejos: sin él el campo es un parche liso. Se apaga donde entran las texturas de cerca.
          id: 'realismo-golf-lejos-textura',
          type: 'fill',
          source: SOURCE.base,
          'source-layer': 'landuse',
          minzoom: 11,
          maxzoom: 15.5,
          filter: [
            'all',
            ['==', ['get', 'class'], 'pitch'],
            enSuperficie('rough', 'calle', 'green'),
          ],
          paint: {
            'fill-pattern': GRANO_ID,
            'fill-opacity': porZoom([11, 0.7], [14.5, 0.8], [15.5, 0]),
          },
        },
        {
          // De lejos las franjas son finas para que el campo siga leyéndose segado; de cerca entran las anchas.
          id: 'realismo-golf-franjas-lejos',
          type: 'fill',
          source: SOURCE.base,
          'source-layer': 'landuse',
          minzoom: 11,
          maxzoom: 16.2,
          filter: ['all', ['==', ['get', 'class'], 'pitch'], enSuperficie('calle')],
          paint: {
            'fill-pattern': FRANJAS_FINAS_ID,
            'fill-opacity': porZoom([11, 1], [15, 1], [16.2, 0]),
          },
        },
        {
          // La calle de juego del golf lleva franjas de corte alternadas, claras y oscuras.
          id: 'realismo-golf-franjas',
          type: 'fill',
          source: SOURCE.base,
          'source-layer': 'landuse',
          minzoom: 14.5,
          filter: ['all', ['==', ['get', 'class'], 'pitch'], enSuperficie('calle')],
          paint: { 'fill-pattern': FRANJAS_ID, 'fill-opacity': porZoom([14.5, 0], [16, 1]) },
        },
        {
          // El rough lleva un grano fino: un pasto alto, sin cortar (sin manchas grandes).
          id: 'realismo-golf-rough',
          type: 'fill',
          source: SOURCE.base,
          'source-layer': 'landuse',
          minzoom: 14.5,
          filter: ['all', ['==', ['get', 'class'], 'pitch'], enSuperficie('rough')],
          paint: { 'fill-pattern': GRANO_ID, 'fill-opacity': porZoom([14.5, 0], [16, 0.9]) },
        },
        {
          // El baldío de tierra dentro del campo (la isla del lago) queda sobre las franjas y el rough.
          id: 'realismo-golf-tierra',
          type: 'fill',
          source: SOURCE.base,
          'source-layer': 'landuse',
          minzoom: 16,
          filter: ['all', ['==', ['get', 'class'], 'pitch'], enSuperficie('tierra')],
          paint: { 'fill-color': SUPERFICIES, 'fill-opacity': porZoom([16, 0], [16.6, 1]) },
        },
        {
          // El pasto de las canchas lleva el mismo moteado que los parques.
          id: 'realismo-cancha-cesped',
          type: 'fill',
          source: SOURCE.base,
          'source-layer': 'landuse',
          minzoom: 16,
          filter: ['all', ['==', ['get', 'class'], 'pitch'], enSuperficie('cesped')],
          paint: {
            'fill-pattern': CESPED_ID,
            'fill-opacity': porZoom([16, 0], [17.5, 0.7]),
          },
        },
        {
          // La tierra removida de las obras: grano fino y terrones, sin manchas grandes que delaten el patrón. Va antes del
          // pavimento y de los andadores: los caminos que cruzan la obra se ven encima.
          id: 'realismo-obra-tierra',
          type: 'fill',
          source: SOURCE.base,
          'source-layer': 'landuse',
          minzoom: 16,
          filter: ['all', ['==', ['get', 'class'], 'pitch'], enSuperficie('obra', 'tierra-seca')],
          paint: { 'fill-pattern': TIERRA_ID, 'fill-opacity': porZoom([16, 0], [17.5, 1]) },
        },
        {
          // El jardín de un lote va debajo de todo: lo que es pavimento o cancha de otra superficie se vuelve a pintar
          // encima del moteado, para que el estacionamiento y la banqueta no salgan manchados de pasto. Las islas de
          // un lote (`isla`) van en esta misma pasada, o el asfalto las taparía. Esta pasada tapa además a los
          // andadores, así que las pistas que cruzan (`cruce`) se quedan fuera.
          ...layer,
          id: 'landuse-pitch-pavimento',
          minzoom: 16,
          filter: [
            'all',
            ['==', ['get', 'class'], 'pitch'],
            ['!', ['has', 'cruce']],
            [
              'any',
              ['has', 'isla'],
              [
                '!',
                enSuperficie('cesped', 'tierra', 'obra', 'tierra-seca', 'calle', 'green', 'rough'),
              ],
            ],
          ],
          paint: { ...layer.paint, 'fill-color': SUPERFICIES },
        },
        {
          id: 'realismo-futbol-cesped',
          type: 'fill',
          source: SOURCE.base,
          'source-layer': 'landuse',
          minzoom: 16,
          filter: ['all', ['==', ['get', 'class'], 'pitch'], enSuperficie('futbol')],
          paint: { 'fill-pattern': CESPED_ID, 'fill-opacity': porZoom([16, 0], [17.5, 0.7]) },
        },
        {
          // El pasto sintético: grano fino y franjas de corte finas, sin las manchas del pasto natural.
          id: 'realismo-sintetico-grano',
          type: 'fill',
          source: SOURCE.base,
          'source-layer': 'landuse',
          minzoom: 16,
          filter: ['all', ['==', ['get', 'class'], 'pitch'], enSuperficie('sintetico')],
          paint: { 'fill-pattern': GRANO_ID, 'fill-opacity': porZoom([16, 0], [17.5, 0.9]) },
        },
        {
          id: 'realismo-sintetico-franjas',
          type: 'fill',
          source: SOURCE.base,
          'source-layer': 'landuse',
          minzoom: 16,
          filter: ['all', ['==', ['get', 'class'], 'pitch'], enSuperficie('sintetico')],
          paint: {
            'fill-pattern': FRANJAS_FINAS_ID,
            'fill-opacity': porZoom([16, 0], [17.5, 0.55]),
          },
        },
        {
          // Juntas de losa en el pavimento peatonal que las pide.
          id: 'realismo-losas',
          type: 'fill',
          source: SOURCE.base,
          'source-layer': 'landuse',
          minzoom: 16,
          filter: ['all', ['==', ['get', 'class'], 'pitch'], ['has', 'losas']],
          paint: {
            // La propiedad `losas` de cada pieza dice su giro.
            'fill-pattern': ['concat', `${LOSAS_ID}-`, ['get', 'losas']],
            'fill-opacity': porZoom([16, 0], [17.5, 1]),
          },
        },
        // La guarnición: una sombra fina y encima el canto claro.
        ...(
          [
            ['realismo-guarnicion-sombra', '#6d6a45', 0.7, 0.55],
            ['realismo-guarnicion', '#f7f4ea', 0.35, 1],
          ] as const
        ).map(
          ([id, color, ancho, opacidad]): LayerSpecification => ({
            id,
            type: 'line',
            source: SOURCE.base,
            'source-layer': 'courts',
            minzoom: 17,
            filter: ['==', ['get', 'tipo'], 'guarnicion'],
            paint: { 'line-color': color, 'line-width': metros(ancho), 'line-opacity': opacidad },
          }),
        ),
        {
          // Franjas de corte alternadas del fútbol (courts, `tipo` franja): más claras que el pasto de fondo.
          id: 'canchas-franjas',
          type: 'line',
          source: SOURCE.base,
          'source-layer': 'courts',
          minzoom: 16,
          filter: ['==', ['get', 'tipo'], 'franja'],
          layout: { 'line-cap': 'butt' },
          paint: {
            'line-color': '#7fb05a',
            'line-opacity': porZoom([16, 0], [17.2, 0.45]),
            'line-width': metros(ANCHO_FRANJA_M),
          },
        },
        {
          // Alberca: orilla de poca profundidad, más clara que el centro.
          id: 'realismo-alberca-orilla',
          type: 'line',
          source: SOURCE.base,
          'source-layer': 'landuse',
          minzoom: 17,
          filter: ['all', ['==', ['get', 'class'], 'pitch'], enSuperficie('agua')],
          paint: {
            'line-color': '#8fd6e0',
            'line-width': metros(1.4),
            'line-offset': dentro(1.4),
            'line-blur': metros(0.6),
          },
        },
        {
          // Alberca: borde de losa blanco, de unos 30 cm.
          id: 'realismo-alberca-borde',
          type: 'line',
          source: SOURCE.base,
          'source-layer': 'landuse',
          minzoom: 17,
          filter: ['all', ['==', ['get', 'class'], 'pitch'], enSuperficie('agua')],
          paint: {
            'line-color': '#f4f1e8',
            'line-width': metros(0.35),
            'line-offset': dentro(0.35),
          },
        },
        {
          // Estacionamientos: bordillo claro de unos 30 cm en todo el contorno del lote.
          id: 'realismo-estacionamiento-bordillo',
          type: 'line',
          source: SOURCE.base,
          'source-layer': 'landuse',
          minzoom: 17,
          filter: ['all', ['==', ['get', 'class'], 'pitch'], enSuperficie('estacionamiento')],
          paint: {
            'line-color': '#ebe8df',
            'line-width': metros(0.3),
            'line-offset': dentro(0.3),
          },
        },
        {
          id: 'canchas-rayas',
          type: 'line',
          source: SOURCE.base,
          'source-layer': 'courts',
          minzoom: 15.5,
          filter: ['!', ['in', ['get', 'tipo'], ['literal', ['franja', 'guarnicion']]]],
          paint: {
            'line-color': realismoTheme.rayaDeCancha,
            'line-width': porZoom([15.5, 0.5], [17, 1], [19, 2.4]),
          },
        },
        {
          // Cerco de las canchas de básquetbol: línea fina y oscura en el contorno (el pádel lleva sus paredes en 3D).
          id: 'canchas-cerco',
          type: 'line',
          source: SOURCE.base,
          'source-layer': 'landuse',
          minzoom: 17.2,
          filter: [
            'all',
            ['==', ['get', 'class'], 'pitch'],
            enSuperficie('basquetbol', 'basquetbol-azul', 'basquetbol-gris'),
          ],
          paint: {
            'line-color': '#2f3a38',
            'line-opacity': 0.85,
            'line-width': metros(0.22),
            'line-offset': dentro(0.22),
          },
        },
        {
          // Pérgolas: losa oscura de listones sobre columnas de piedra (volumenes-propios.json, `pergolas`).
          id: 'pergolas-3d',
          type: 'fill-extrusion',
          source: SOURCE.base,
          'source-layer': 'pergolas',
          minzoom: 16,
          filter: ['in', ['get', 'tipo'], ['literal', ['losa', 'lona', 'columna']]],
          paint: {
            'fill-extrusion-color': [
              'match',
              ['get', 'tipo'],
              'losa',
              '#4a4039',
              'lona',
              '#4b4f57',
              '#85867f',
            ],
            'fill-extrusion-base': ['get', 'base'],
            'fill-extrusion-height': ['get', 'height'],
            'fill-extrusion-vertical-gradient': true,
          },
        },
        {
          // Postes, red del pádel y porterías de fútbol: piezas finas y opacas, de la capa `pergolas`.
          id: 'canchas-metal',
          type: 'fill-extrusion',
          source: SOURCE.base,
          'source-layer': 'pergolas',
          minzoom: 17,
          filter: [
            'in',
            ['get', 'tipo'],
            ['literal', ['metal', 'galvanizado', 'muro', 'red', 'porteria']],
          ],
          paint: {
            'fill-extrusion-color': [
              'match',
              ['get', 'tipo'],
              'red',
              '#ecebe4',
              'porteria',
              '#f6f6f0',
              'galvanizado',
              '#b4babd',
              'muro',
              '#e4e1d8',
              '#2b2f31',
            ],
            'fill-extrusion-base': ['get', 'base'],
            'fill-extrusion-height': ['get', 'height'],
            'fill-extrusion-vertical-gradient': false,
          },
        },
        {
          // Cristal del pádel: translúcido, para que se vea la cancha por dentro.
          id: 'canchas-cristal',
          type: 'fill-extrusion',
          source: SOURCE.base,
          'source-layer': 'pergolas',
          minzoom: 17,
          filter: ['==', ['get', 'tipo'], 'cristal'],
          paint: {
            'fill-extrusion-color': '#bdd6de',
            'fill-extrusion-opacity': 0.36,
            'fill-extrusion-base': ['get', 'base'],
            'fill-extrusion-height': ['get', 'height'],
            'fill-extrusion-vertical-gradient': false,
          },
        },
        {
          // Malla metálica del pádel: más tenue que el cristal.
          id: 'canchas-malla',
          type: 'fill-extrusion',
          source: SOURCE.base,
          'source-layer': 'pergolas',
          minzoom: 17,
          filter: ['in', ['get', 'tipo'], ['literal', ['malla', 'malla-verde']]],
          paint: {
            'fill-extrusion-color': ['match', ['get', 'tipo'], 'malla-verde', '#2f6b45', '#4f5a5c'],
            'fill-extrusion-opacity': 0.2,
            'fill-extrusion-base': ['get', 'base'],
            'fill-extrusion-height': ['get', 'height'],
            'fill-extrusion-vertical-gradient': false,
          },
        },
      )
    } else if (layer.id === 'water' && layer.type === 'fill') {
      layers.push(
        { ...layer, paint: { 'fill-color': realismoTheme.agua } },
        {
          // La hondura: de la orilla clara al centro oscuro (anillos de `aguahonda`, calculados al crear el mapa).
          id: 'realismo-agua-fondo',
          type: 'fill',
          source: SOURCE.base,
          'source-layer': 'aguahonda',
          paint: {
            'fill-color': ['match', ['get', 'nivel'], 1, '#58a4a9', 2, '#43909b', '#2f7c8b'],
          },
        },
      )
    } else if (layer.id === 'water-outline' && layer.type === 'line') {
      layers.push({ ...layer, paint: { ...layer.paint, 'line-color': realismoTheme.aguaBorde } })
    } else if (layer.id === 'background' && layer.type === 'background') {
      layers.push({ ...layer, paint: { 'background-color': realismoTheme.groundOutside } })
    } else if (layer.id === 'zibata-ground' && layer.type === 'fill') {
      layers.push({ ...layer, paint: { 'fill-color': realismoTheme.groundZibata } })
    } else {
      layers.push(layer)
    }
  }
  return layers
}

const roadWidth = (a: number, b: number): ExpressionSpecification =>
  [
    'interpolate',
    ['exponential', 1.6],
    ['zoom'],
    9,
    a,
    14,
    b,
    17,
    b * 2.4,
  ] as ExpressionSpecification

const ROAD_CLASSES: [string, number, number][] = [
  ['secundaria', 0.4, 1.3],
  ['principal', 0.7, 2.2],
  ['autopista', 1.0, 3.0],
]

/**
 * Lo que sustituye al velo exterior: las calles principales de la región y la línea del contorno. El monte de
 * fuera lo pintan el tinte y el relieve del suelo, que cubren toda la región.
 */
export function realismoOutsideLayers(): LayerSpecification[] {
  const layers: LayerSpecification[] = []
  for (const [clase, a, b] of ROAD_CLASSES) {
    const filter: ExpressionSpecification = ['==', ['get', 'clase'], clase]
    const layout = { 'line-cap': 'round', 'line-join': 'round' } as const
    layers.push(
      {
        id: `realismo-vias-borde-${clase}`,
        type: 'line',
        source: SOURCE.contextRoads,
        filter,
        layout,
        paint: {
          'line-color': realismoTheme.roadCasing,
          'line-opacity': 0.3,
          'line-width': roadWidth(a + 0.8, b + 1.2),
        },
      },
      {
        id: `realismo-vias-${clase}`,
        type: 'line',
        source: SOURCE.contextRoads,
        filter,
        layout,
        paint: {
          'line-color': realismoTheme.road,
          'line-opacity': 0.5,
          'line-width': roadWidth(a, b),
        },
      },
    )
  }
  layers.push({
    id: 'zibata-edge',
    type: 'line',
    source: SOURCE.base,
    'source-layer': 'boundary',
    layout: { 'line-join': 'round' },
    paint: {
      'line-color': realismoTheme.boundaryEdge,
      'line-width': ['interpolate', ['linear'], ['zoom'], 12, 1, 16, 2.2],
      'line-blur': 1.2,
      'line-opacity': ['interpolate', ['linear'], ['zoom'], 14.5, 0.9, 16.5, 0.35],
    },
  })
  return layers
}
