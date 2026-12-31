/**
 * npm run map:build
 *
 * Procesa los datos crudos (data/geographic/raw, ver `npm run map:fetch`) y genera los assets
 * estáticos del mapa. Todo el trabajo GIS pesado ocurre aquí, nunca en el navegador.
 *
 * Salidas:
 *  - public/map/zibata.pmtiles            capas: boundary, landuse, water, waterway, roads, buildings, labels
 *  - public/map/plaza-buildings.geojson   edificios de plazas (interactivos), con plazaId
 *  - data/geographic/extent.json          contorno, bbox y centro de Zibatá (lo usa la app)
 *  - data/geographic/manifest.json        procedencia, licencias, fechas, conteos y huellas de archivos
 */

import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import * as turf from '@turf/turf'
import type {
  Feature,
  FeatureCollection,
  LineString,
  MultiLineString,
  MultiPolygon,
  Point,
  Polygon,
  Position,
} from 'geojson'
import sharp from 'sharp'
import { AjustesEdificiosFileSchema } from '../../src/data/ajustes-edificios.ts'
import { esPunto, esZona } from '../../src/data/puntos.ts'
import { PlazasFileSchema } from '../../src/data/schemas.ts'
import { reglaDeVolumen, VolumenesPlazaFileSchema } from '../../src/data/volumenes-plaza.ts'
import { VolumenesPropiosFileSchema } from '../../src/data/volumenes-propios.ts'
import { normalizeText } from '../../src/lib/text.ts'
import { acabadoDeCondominio, GIRO_DEL_CAMPUS } from './lib/acabado.ts'
import { Ajustador } from './lib/ajustes.ts'
import { baldios } from './lib/baldios.ts'
import { arrima, bajoElAndador, banquetas } from './lib/banquetas.ts'
import {
  detalleDeEstacionamiento,
  franjasDeCancha,
  lineasDeCancha,
  piezasDeCancha,
} from './lib/canchas.ts'
import type { Punto } from './lib/casas.ts'
import { piezasDeCerca, piezasDeMuro, tramosDeCerca } from './lib/cercas.ts'
import {
  type BuildingType,
  classifyLabel,
  classifyLanduse,
  classifyRoad,
  displayName,
  estimateHeight,
  isWaterArea,
  isWaterway,
  mismasPalabras,
  type RoadProperties,
} from './lib/classify.ts'
import { luminanciaDe, luminanciaEn, percentil, probabilidadDeArbolado } from './lib/densidad.ts'
import { sitiosDeMacizos, sitiosDeMatorral } from './lib/esculturas.ts'
import { polygonsOf, roundPositions } from './lib/geo.ts'
import type { Pieza } from './lib/muebles.ts'
import { type OverpassResponse, overpassToFeatures } from './lib/osm.ts'
import { loadConfig, paths, readJson, writeJson } from './lib/paths.ts'
import { piezasDePergola } from './lib/pergolas.ts'
import { Compression, TileType, writePmtiles } from './lib/pmtiles-writer.ts'
import { edificioDePortal } from './lib/portales.ts'
import { sueloDeCondominio } from './lib/suelo.ts'
import {
  metrosAlCentro,
  poligonoDe,
  problemasDeSueltos,
  sinEdificio,
  trazosRepetidos,
} from './lib/sueltos.ts'
import { buildVectorTiles, type LayerInput } from './lib/tiles.ts'
import {
  DE_AVENIDA,
  DE_CAMELLON,
  DE_CONJUNTO,
  especieDe,
  juntoASenderos,
  MEZCLA_ARBUSTO,
  MEZCLA_BALDIO,
  MEZCLA_GRAVA,
  MEZCLA_JARDINERA,
  MEZCLA_MATORRAL,
  MEZCLA_NATIVA,
  MEZCLA_URBANA,
  medianAreas,
  placeTrees,
  porEspecie,
} from './lib/trees.ts'
import { aLngLat, dispuestas } from './lib/zonasCasas.ts'
import { conjuntosDispuestos } from './lib/zonasConjuntos.ts'
import { aLocal, type SentinelMeta, toUtm } from './realismo/lib.ts'

const started = Date.now()
const log = (message: string) =>
  console.log(`[${((Date.now() - started) / 1000).toFixed(1)} s] ${message}`)

for (const [file, command] of [
  [paths.rawOsm, 'npm run map:fetch:osm'],
  [paths.rawBuildings, 'npm run map:fetch:buildings'],
] as const) {
  if (!existsSync(file)) {
    console.error(`✗ Falta ${file}. Ejecuta primero: ${command}`)
    process.exit(1)
  }
}

const config = loadConfig()
const bbox = config.area.bbox
const [west, south, east, north] = bbox
const inBbox = ([lng, lat]: Position) =>
  lng !== undefined &&
  lat !== undefined &&
  lng >= west &&
  lng <= east &&
  lat >= south &&
  lat <= north

const osmMeta = readJson<{ fetchedAt: string; osmBaseTimestamp: string | null }>(paths.rawOsmMeta)
const buildingsMeta = readJson<{ fetchedAt: string; release: string; upstream: string[] }>(
  paths.rawBuildingsMeta,
)

// ── 1. OSM → GeoJSON ────────────────────────────────────────────────────────────────────────────
const osmCrudo = readJson<OverpassResponse>(paths.rawOsm)
const osmFeatures = overpassToFeatures(osmCrudo)
log(`${osmFeatures.length} elementos OSM convertidos`)

// Zonas con casas modelo (casas.json): su disposición reemplaza las calles internas (enderezadas) y las huellas
// de datos abiertos, que no son un plano. Así el mapa sin realismo ve lo mismo que el que dibuja las casas.
const zonasCasas = dispuestas(osmCrudo.elements).map((z) => ({
  ...z,
  forma: turf.polygon([z.contorno]),
}))
// Conjuntos con amenidades (conjuntos.json, hoy Altana): lo mismo para sus huellas, con edificios, andadores y suelos propios.
const conjuntos = conjuntosDispuestos(osmCrudo.elements).map((c) => ({
  ...c,
  forma: turf.polygon([c.contorno]),
}))
writeJson(
  paths.zonasBbox,
  [...zonasCasas.map((z) => z.zona.bbox), ...conjuntos.map((c) => c.zona.bbox)],
  false,
)
const viasOmitidas = new Set([
  ...zonasCasas.flatMap((z) => z.zona.viasOmitidas.map((id) => `way/${id}`)),
  ...conjuntos.flatMap((c) => (c.zona.viasOmitidas ?? []).map((id) => `way/${id}`)),
])

/** Los carriles que un conjunto suma a una vía de OpenStreetMap (ver `Conjunto.carriles`), por su id. */
const carrilesNuevos = new Map(
  conjuntos.flatMap((c) => (c.conjunto.carriles ?? []).map((r) => [`way/${r.via}`, r.nuevas])),
)
function clipPolygonFeature<P extends object>(
  feature: Feature<Polygon | MultiPolygon>,
  properties: P,
): Feature<Polygon | MultiPolygon, P> | null {
  const clipped = turf.bboxClip(feature, bbox)
  const rings = clipped.geometry.coordinates
  if (rings.length === 0 || turf.area(clipped) < 1) return null
  const rewound = turf.rewind(clipped, { mutate: false }) as Feature<Polygon | MultiPolygon>
  return { type: 'Feature', properties, geometry: rewound.geometry }
}

// ── 2. Vialidades, usos de suelo y agua ─────────────────────────────────────────────────────────
const roads: Feature[] = []
/** Calles que la disposición de una zona reemplaza: salen de las teselas, pero siguen dando forma al contorno. */
const viasReemplazadas: Feature[] = []
const landuse: Feature<
  Polygon | MultiPolygon,
  {
    class: string
    superficie?: string
    sinBorde?: boolean
    losas?: number
    isla?: boolean
    cruce?: boolean
  }
>[] = []
const water: Feature[] = []
const waterways: Feature[] = []

// Dentro de un condominio todas las calles miden lo mismo: sus pasillos de servicio se dibujan como calle.
const condominios = [
  ...zonasCasas,
  ...conjuntos.filter((c) => !c.zona.plazaId && !c.zona.parque),
].map((z) => z.forma)
const enCondominio = (linea: Feature<LineString>): boolean => {
  const medio = turf.along(linea, turf.length(linea) / 2)
  return condominios.some((forma) => turf.booleanPointInPolygon(medio, forma))
}

for (const feature of osmFeatures) {
  const tags = feature.properties
  const { geometry } = feature
  if (geometry.type === 'LineString') {
    const line = feature as Feature<LineString>
    const comoEsta = classifyRoad(tags)
    const road =
      comoEsta?.class === 'service' && enCondominio(line)
        ? classifyRoad({ ...tags, highway: 'residential' })
        : comoEsta
    if (road) {
      const clipped = turf.bboxClip(line, bbox)
      if (clipped.geometry.coordinates.length > 0) {
        const trazo: Feature = { type: 'Feature', properties: road, geometry: clipped.geometry }
        if (viasOmitidas.has(tags['@id'] ?? '')) viasReemplazadas.push(trazo)
        else roads.push(trazo)
        // Un carril que el conjunto suma a esta calzada: misma clase y sentido, sin nombre.
        const { name: _nombre, ...sinNombre } = { ...road } as Record<string, unknown>
        for (const nueva of carrilesNuevos.get(tags['@id'] ?? '') ?? [])
          roads.push({
            type: 'Feature',
            properties: sinNombre,
            geometry: { type: 'LineString', coordinates: aLngLat(nueva) },
          })
      }
    } else if (isWaterway(tags)) {
      const clipped = turf.bboxClip(line, bbox)
      if (clipped.geometry.coordinates.length > 0) {
        waterways.push({
          type: 'Feature',
          properties: { class: tags.waterway },
          geometry: clipped.geometry,
        })
      }
    }
    continue
  }
  if (geometry.type !== 'Polygon' && geometry.type !== 'MultiPolygon') continue
  const polygon = feature as Feature<Polygon | MultiPolygon>
  if (isWaterArea(tags)) {
    const clipped = clipPolygonFeature(polygon, {
      class: 'water',
      ...(tags.name ? { name: displayName(tags.name) } : {}),
    })
    if (clipped) water.push(clipped)
    continue
  }
  // Un conjunto también omite las áreas de OSM que su disposición reemplaza.
  const landuseClass = viasOmitidas.has(tags['@id'] ?? '') ? null : classifyLanduse(tags)
  if (landuseClass) {
    const clipped = clipPolygonFeature(polygon, { class: landuseClass })
    if (clipped) landuse.push(clipped)
  }
}
for (const c of conjuntos)
  for (const s of c.conjunto.suelos)
    if (s.nombre === 'Lago') water.push(turf.polygon([aLngLat(s.anillo)], { class: 'water' }))
// Las áreas grandes primero: las pequeñas (parques dentro de residenciales) se dibujan encima.
landuse.sort((a, b) => turf.area(b) - turf.area(a))
log(
  `${roads.length} vialidades · ${landuse.length} usos de suelo · ${water.length} cuerpos de agua`,
)

// ── 3. Contorno de Zibatá (envolvente cóncava de su red vial dentro del polígono semilla) ───────
const seed = turf.polygon([config.zibataSeedPolygon])
const vertexKeys = new Set<string>()
const vertices: Feature<Point>[] = []
for (const road of [...roads, ...viasReemplazadas]) {
  const roadClass = (road.properties as { class: string }).class
  if (roadClass === 'highway' || roadClass === 'path') continue
  const coordinates = turf.coordAll(road)
  for (const position of coordinates) {
    const key = `${position[0]?.toFixed(4)},${position[1]?.toFixed(4)}`
    if (vertexKeys.has(key) || !turf.booleanPointInPolygon(position, seed)) continue
    vertexKeys.add(key)
    vertices.push(turf.point(position))
  }
}
const hull =
  turf.concave(turf.featureCollection(vertices), { maxEdge: 0.35, units: 'kilometers' }) ?? seed
const buffered = turf.buffer(hull, 70, { units: 'meters' }) as Feature<Polygon | MultiPolygon>
// Suelo planeado sin calles todavía (Master Plan): se suma al contorno para que el mapa lo cubra. El
// polígono se guarda exacto (solo el suelo nuevo), así que se ensancha unos metros al unirlo: si solo
// se tocaran por el borde, la unión devolvería dos piezas sueltas y la ampliación se perdería.
const extended = config.boundaryExtensions.reduce<Feature<Polygon | MultiPolygon>>(
  (shape, extension) =>
    (turf.union(
      turf.featureCollection([
        shape,
        turf.buffer(turf.polygon([extension.polygon]), 10, { units: 'meters' }) as Feature<Polygon>,
      ]),
    ) ?? shape) as Feature<Polygon | MultiPolygon>,
  buffered,
)
const largest = polygonsOf(extended).sort((a, b) => turf.area(b) - turf.area(a))[0]
if (!largest) throw new Error('No se pudo calcular el contorno de Zibatá')
const boundary = turf.simplify(turf.feature(largest), {
  tolerance: 0.00012,
  highQuality: true,
}) as Feature<Polygon>
boundary.geometry.coordinates = [roundPositions(boundary.geometry.coordinates[0] ?? [], 5)]
boundary.properties = { name: 'Zibatá' }
log(
  `Contorno de Zibatá: ${(turf.area(boundary) / 1e6).toFixed(2)} km² (${vertices.length} vértices viales)`,
)

// Las calles nuevas de las zonas con casas y de los conjuntos entran después del contorno: no deben moverlo.
for (const calles of [
  ...zonasCasas.map((z) => z.disposicion.calles),
  ...conjuntos.map((c) => c.conjunto.calles ?? []),
]) {
  for (const calle of calles) {
    roads.push({
      type: 'Feature',
      properties: classifyRoad({ highway: 'residential' }) ?? {},
      geometry: { type: 'LineString', coordinates: aLngLat(calle) },
    })
  }
}

// ── 4. Plazas ───────────────────────────────────────────────────────────────────────────────────
// Solo las zonas: un punto de interés no tiene contorno y no cambia el mapa generado.
const todasLasPlazas = PlazasFileSchema.parse(readJson(paths.plazas)).plazas
const plazas = todasLasPlazas.filter(esZona)
const plazaShapes = plazas.map((plaza) => ({ plaza, shape: turf.feature(plaza.geometry) }))
// Una plaza no puede atravesar una calle: pasa cuando su huella aproximada se centra en el punto de un
// enlace de Maps que cae sobre la vía (Xënica, 2026-09). Se avisa para rehacerla con map:suggest-plaza.
const THROUGH_ROADS = new Set(['highway', 'primary', 'tertiary', 'street'])
for (const { plaza, shape } of plazaShapes) {
  const crossed = roads.filter(
    (road) =>
      THROUGH_ROADS.has((road.properties as { class: string }).class) &&
      turf
        .flatten(road as Feature<LineString | MultiLineString>)
        .features.some((line) => turf.booleanCrosses(line, shape)),
  )
  if (crossed.length > 0)
    console.warn(
      `⚠ La plaza ${plaza.id} cruza ${crossed.length} vía(s): revisa su geometría (npm run map:suggest-plaza).`,
    )
}
const educationAreas = landuse.filter((f) => f.properties.class === 'education')
const commercialAreas = landuse.filter((f) => f.properties.class === 'commercial')

// Un condominio sin polígono residencial en OpenStreetMap (Sabbia, Los Robles) trae su lote en conjuntos.json, para que
// todos pisen el mismo suelo. Se le recorta lo de los vecinos y las plazas: los bordes empatan y nada se pinta dos veces.
const ocupado = [
  ...landuse.filter((f) => f.properties.class === 'residential'),
  ...plazaShapes.map(({ shape }) => shape as Feature<Polygon | MultiPolygon>),
]
const lotesPropios = new Map<string, Feature<Polygon | MultiPolygon>>()
for (const { zona } of conjuntos) {
  if (!zona.lote) continue
  const lote = turf.polygon([[...zona.lote, zona.lote[0] as [number, number]]])
  const libre = turf.difference(turf.featureCollection<Polygon | MultiPolygon>([lote, ...ocupado]))
  if (!libre)
    throw new Error(`conjuntos.json: el lote de "${zona.id}" queda tapado por sus vecinos`)
  landuse.push({ ...libre, properties: { class: 'residential' } })
  lotesPropios.set(zona.id, libre)
}

// ── 5. Edificios ────────────────────────────────────────────────────────────────────────────────
interface OvertureBuilding {
  id: string
  height: number | null
  num_floors: number | null
  min_height: number | null
  src: string | null
}
const rawBuildings = readJson<FeatureCollection<Polygon | MultiPolygon, OvertureBuilding>>(
  paths.rawBuildings,
)
rawBuildings.features.sort((a, b) => a.properties.id.localeCompare(b.properties.id))

/** Las reglas del volumen generado de una plaza: la general mezclada con la suya. */
const volumenes = VolumenesPlazaFileSchema.parse(readJson(paths.volumenesPlaza))
const reglaSintetica = (plazaId: string) => reglaDeVolumen(volumenes, plazaId)
const ajustador = new Ajustador(
  AjustesEdificiosFileSchema.parse(readJson(paths.ajustesEdificios)).ajustes,
)

const SOURCE_CODE: Record<string, string> = {
  OpenStreetMap: 'osm',
  'Microsoft ML Buildings': 'microsoft',
  'Google Open Buildings': 'google',
}

type BuildingProps = {
  id: number
  height: number
  minHeight?: number
  type: BuildingType
  /** `osm`, `microsoft`, `google` u `other` si viene de datos abiertos; `propio` si es un edificio suelto (volumenes-propios.json); `synthetic` si es el volumen de una zona. */
  src: string
  /** Metros fijados a mano: `build-mallas` los respeta tal cual, sin mezclarlos ni redondearlos a pisos. */
  alturaFija?: true
  /** Pieza dibujada a mano (volumenes-propios.json): el estilo la pinta de esquinas rectas. */
  recto?: true
  /** Color fijo del edificio de un conjunto (A beige, B blanco, G amenidades): las mallas no lo sacan del satélite. */
  tono?: 'A' | 'B' | 'G'
  /** Edificio de un conjunto sin modelo: se queda en `edificios.bin` y solo toma su color de `tono`. */
  bloque?: boolean
  /** Dentro del contorno de Zibatá: el estilo atenúa el contexto exterior. */
  inside: boolean
}
const baseBuildings: Feature<Polygon, BuildingProps>[] = []
/** Superficie de cada edificio base (no se publica en las teselas; solo decide qué entra en z13). */
const buildingArea = new Map<Feature<Polygon, BuildingProps>, number>()
const plazaBuildings = new Map<string, Feature<Polygon, BuildingProps & { plazaId: string }>[]>()
let nextId = 1

for (const building of rawBuildings.features) {
  for (const polygon of polygonsOf(building)) {
    const areaM2 = turf.area(polygon)
    if (areaM2 < config.buildings.minAreaM2) continue
    const center = turf.centroid(polygon).geometry.coordinates
    if (!inBbox(center)) continue

    const inside = (area: Feature<Polygon | MultiPolygon>) =>
      turf.booleanPointInPolygon(center, area)
    const plaza = plazaShapes.find(({ shape }) => inside(shape))?.plaza

    // Un edificio oculto a mano se descarta antes de darle id: sale de las teselas, de las mallas y de las plazas.
    // Una plaza con `replaceExisting` descarta sus huellas reales: el ajustador rechaza un ajuste sobre una de ellas.
    const ajuste = ajustador.para(
      polygon,
      building.properties.id,
      plaza && reglaSintetica(plaza.id).replaceExisting ? plaza.id : undefined,
    )
    if (ajuste?.ocultar) continue
    if (zonasCasas.some((z) => turf.booleanPointInPolygon(center, z.forma))) continue
    // Una huella dentro de una plaza es de la plaza (Xentric Anáhuac roza el contorno de Los Robles): no se descarta,
    // salvo la de la plaza que un conjunto sustituye (la propia Xentric, que se dibuja con sus modelos).
    if (
      conjuntos.some(
        (c) =>
          (!plaza || c.zona.plazaId === plaza.id) && turf.booleanPointInPolygon(center, c.forma),
      )
    )
      continue

    let type: BuildingType = 'residential'
    if (plaza || commercialAreas.some(inside)) type = 'commercial'
    else if (educationAreas.some(inside)) type = 'education'
    else if (areaM2 > 1500) type = 'other'

    const props: BuildingProps = {
      id: nextId++,
      height: estimateHeight(
        {
          id: building.properties.id,
          areaM2,
          height: building.properties.height,
          levels: building.properties.num_floors,
          type,
        },
        config.buildings.defaultLevelHeight,
      ),
      type,
      src: SOURCE_CODE[(building.properties.src ?? '').split(',')[0] ?? ''] ?? 'other',
      inside: turf.booleanPointInPolygon(center, boundary),
    }
    if (ajuste?.alturaFijaM !== undefined) {
      props.height = ajuste.alturaFijaM
      props.alturaFija = true
    }
    if (building.properties.min_height) props.minHeight = building.properties.min_height
    const geometry = turf.rewind(polygon) as Polygon

    if (plaza) {
      const list = plazaBuildings.get(plaza.id) ?? []
      list.push({ type: 'Feature', properties: { ...props, plazaId: plaza.id }, geometry })
      plazaBuildings.set(plaza.id, list)
    } else {
      const feature: Feature<Polygon, BuildingProps> = {
        type: 'Feature',
        properties: props,
        geometry,
      }
      baseBuildings.push(feature)
      buildingArea.set(feature, areaM2)
    }
  }
}

const problemasDeAjustes = ajustador.problemas()
if (problemasDeAjustes.length > 0) {
  for (const problema of problemasDeAjustes) console.error(`✗ ${problema}`)
  throw new Error(
    `${problemasDeAjustes.length} ajuste(s) de edificios sin aplicar (data/geographic/ajustes-edificios.json)`,
  )
}

// Zonas sin edificios abiertos que no son un solo bloque (canchas, foodtrucks): las piezas dibujadas a mano.
/** Suelos del campo de golf: ni frenan un árbol ni tapan un andador, como el pasto. */
const BLANDO_DEL_GOLF = ['calle', 'green', 'rough']
/** Separación de los árboles del monte entre los hoyos del campo de golf. */
const MONTE_DEL_GOLF_M = 24
const propiosArchivo = existsSync(paths.volumenesPropios)
  ? VolumenesPropiosFileSchema.parse(readJson(paths.volumenesPropios))
  : { plazas: {} }
// Las amenidades de un conjunto (conjuntos.json) entran como piezas propias: se pintan y se plantan igual.
const trazoDeConjunto = (c: (typeof conjuntos)[number], pieza: string, i: number) => ({
  id: `${c.zona.id}-${pieza}-${i + 1}`,
  nombre: `${c.zona.nombre}, ${pieza}`.slice(0, 60),
  fuente:
    c.zona.tipo === 'parquetahi'
      ? 'Disposición generada sobre una captura satelital del propietario (suya, no de Google), ajustada a las calles de OpenStreetMap, y su plano conceptual, que solo dice qué es cada pieza (2026-12-20): no es un levantamiento.'
      : c.zona.tipo === 'parquesaki'
        ? 'Disposición generada sobre fotos del propietario, ajustada a la cancha de básquet, la glorieta y las calles (2026-12-14): no es un levantamiento.'
        : c.zona.tipo === 'parquenandu'
          ? 'Disposición generada sobre fotos de dron del propietario, ajustadas a las canchas ya colocadas (2026-12-14): no es un levantamiento.'
          : c.zona.tipo === 'jamadi'
            ? 'Disposición generada sobre el letrero oficial del parque y fotos del propietario, con las posiciones ajustadas al contorno y los andadores de OpenStreetMap (2026-12-14): no es un levantamiento.'
            : c.zona.tipo === 'anahuac'
              ? 'Disposición generada sobre el plano que aprobó el propietario, una imagen aérea y fotos suyas, ajustados a las huellas abiertas (2026-12-12): no es un levantamiento.'
              : c.zona.tipo === 'robles'
                ? 'Disposición generada sobre el circuito de calles de OpenStreetMap, una captura satelital y fotos de los modelos del propietario (2026-12-07): no es un levantamiento.'
                : c.zona.tipo === 'xentriczibata'
                  ? 'Disposición generada sobre las huellas abiertas de los dos extremos de la plaza, la ubicación de sus locales y fotos y una captura del propietario que solo dicen qué es cada pieza (2026-12-07): no es un levantamiento.'
                  : c.zona.tipo === 'paseo'
                    ? 'Disposición generada sobre la huella abierta de un pabellón, la ubicación de los locales y fotos del propietario (2026-12-07): no es un levantamiento.'
                    : c.zona.tipo === 'xentric'
                      ? 'Disposición generada sobre las huellas abiertas de la plaza, la ubicación de sus locales, el plano de rentas de la planta baja y fotos del propietario (2026-12-07): no es un levantamiento.'
                      : c.zona.tipo === 'sabbia'
                        ? 'Disposición generada sobre las huellas abiertas de los bloques, las calles de OpenStreetMap, una captura satelital y fotos de los edificios del propietario (2026-12-07): no es un levantamiento.'
                        : 'Disposición generada sobre el plano ilustrado que aportó el propietario (2026-12-07), sin escala: no es un levantamiento.',
  creado:
    c.zona.tipo === 'parquetahi'
      ? '2026-12-20'
      : c.zona.tipo === 'jamadi' || c.zona.tipo === 'parquenandu' || c.zona.tipo === 'parquesaki'
        ? '2026-12-14'
        : c.zona.tipo === 'anahuac'
          ? '2026-12-12'
          : '2026-12-07',
  retirarCuando: 'Cuando se tenga el plano real del conjunto o una huella abierta que lo describa.',
})
const propios = {
  ...propiosArchivo,
  vias: [
    ...(propiosArchivo.vias ?? []),
    ...conjuntos.flatMap((c) =>
      c.conjunto.andadores.map((a, i) => ({
        ...trazoDeConjunto(c, 'andador', i),
        linea: aLngLat(a.linea),
        clase: 'path' as const,
        entero: a.entero,
      })),
    ),
  ],
  canchas: [
    ...(propiosArchivo.canchas ?? []),
    ...conjuntos.flatMap((c) =>
      // El lago de Town Center va como cuerpo de agua (capa `water`, visible en todos los zooms), no como cancha.
      c.conjunto.suelos.flatMap((s, i) =>
        s.nombre === 'Lago'
          ? []
          : [
              {
                ...trazoDeConjunto(c, 'suelo', i),
                anillo: aLngLat(s.anillo),
                superficie: s.superficie,
                ...(s.rumbo === undefined ? {} : { rumbo: s.rumbo }),
                ...(s.huecos === undefined ? {} : { huecos: s.huecos.map((h) => aLngLat(h)) }),
                ...(s.accesos === undefined ? {} : { accesos: aLngLat(s.accesos) }),
                ...(s.rumboFijo ? { rumboFijo: true } : {}),
                ...(s.sinBorde ? { sinBorde: true } : {}),
                ...(s.losas ? { losas: GIRO_DEL_CAMPUS } : {}),
                // Las pistas las cruzan los andadores: se pintan debajo de ellos.
                ...(s.nombre === 'Pista' || s.nombre === 'Ciclovía' ? { cruce: true } : {}),
              },
            ],
      ),
    ),
  ],
  pergolas: [
    ...(propiosArchivo.pergolas ?? []),
    ...conjuntos.flatMap((c) =>
      c.conjunto.pergolas.map((p, i) => ({
        ...trazoDeConjunto(c, 'pergola', i),
        anillo: aLngLat(p.anillo),
        lona: p.lona,
      })),
    ),
  ],
}
for (const [plazaId, piezas] of Object.entries(propios.plazas)) {
  const forma = plazaShapes.find(({ plaza }) => plaza.id === plazaId)
  if (!forma) {
    throw new Error(`volumenes-propios.json: la zona "${plazaId}" no existe o no tiene contorno`)
  }
  const lista = plazaBuildings.get(plazaId) ?? []
  for (const pieza of piezas) {
    const polygon = turf.polygon([pieza.anillo])
    if (!turf.booleanPointInPolygon(turf.centroid(polygon), forma.shape)) {
      throw new Error(
        `volumenes-propios.json: "${pieza.nombre}" de "${plazaId}" queda fuera del contorno de la zona`,
      )
    }
    lista.push({
      type: 'Feature',
      properties: {
        id: nextId++,
        height: pieza.height,
        type: 'commercial',
        src: 'synthetic',
        alturaFija: true,
        recto: true,
        inside: true,
        plazaId,
      },
      geometry: turf.rewind(polygon.geometry) as Polygon,
    })
  }
  plazaBuildings.set(plazaId, lista)
}

// Calles de servicio y canchas que se ven en el sitio y los datos abiertos no traen (volumenes-propios.json).
// Se comparan antes de añadirlas: aquí `roads` y `landuse` solo traen lo de OpenStreetMap.
for (const aviso of trazosRepetidos(
  propios,
  roads.filter(
    (road) => (road.properties as { class?: string }).class === 'service',
  ) as Feature<LineString>[],
  landuse.filter((area) => area.properties.class === 'pitch'),
)) {
  log(`⚠ ${aviso}`)
}
for (const via of propios.vias ?? []) {
  roads.push({
    type: 'Feature',
    properties: { class: via.clase ?? 'service', link: false, ...(via.entero && { entero: true }) },
    geometry: { type: 'LineString', coordinates: via.linea },
  })
}
for (const parque of propios.parques ?? []) {
  landuse.push({
    type: 'Feature',
    properties: { class: 'park' },
    geometry: turf.rewind(turf.polygon([parque.anillo]).geometry) as Polygon,
  })
}
for (const bosque of propios.bosques ?? []) {
  landuse.push({
    type: 'Feature',
    properties: { class: 'wood' },
    geometry: turf.rewind(turf.polygon([bosque.anillo]).geometry) as Polygon,
  })
}
// Dentro de un condominio no queda suelo vacío (regla del propietario, ver lib/suelo.ts). Van al principio de la lista
// para quedar debajo de canchas, cajones y albercas.
const lotesDeCondominio: Feature<Polygon | MultiPolygon>[] = []
/** La envolvente de las casas con 4 m alrededor, sin salir del polígono del residencial. */
const construido = (
  esquinas: Position[],
  forma: Feature<Polygon>,
): Feature<Polygon | MultiPolygon> => {
  const envolvente = turf.convex(turf.featureCollection(esquinas.map((p) => turf.point(p))))
  const conAire = envolvente && turf.buffer(envolvente, 4, { units: 'meters' })
  return (
    (conAire && turf.intersect(turf.featureCollection([conAire as Feature<Polygon>, forma]))) ||
    forma
  )
}
/** La guarnición y el mobiliario de los condominios con acabado. */
const guarnicionesDeCondominio: Punto[][] = []
const mobiliario: Pieza[] = []
/** Lo que queda de jardín en cada condominio: se planta más abajo, con los parques. */
const jardines: Feature<Polygon | MultiPolygon>[] = []
for (const c of [
  ...zonasCasas.map((z) => ({
    // El lote acaba donde acaban sus casas: lo que sobra del polígono de OSM es baldío.
    lote: construido(z.disposicion.lotes.flatMap(aLngLat), z.forma),
    edificios: z.disposicion.lotes,
    suelos: [],
    patios: [],
    acabado: z.zona.acabado
      ? {
          suelos: [],
          casas: z.disposicion.casas.map((casa) => ({
            frente: [casa.x, casa.y] as Punto,
            mira: [Math.sin(casa.giro), -Math.cos(casa.giro)] as Punto,
            largo: casa.ancho,
          })),
        }
      : undefined,
  })),
  ...conjuntos
    // Una plaza con lote propio (el Colegio Altus) también lleva el suelo de un condominio hasta la calle.
    .filter((z) => !z.zona.parque && (!z.zona.plazaId || z.zona.lote))
    .map((z) => ({
      // `forma` es lo construido (en Zuri, menos que su polígono de OSM): lo que sobra es baldío.
      lote: lotesPropios.get(z.zona.id) ?? z.forma,
      edificios: z.conjunto.edificios.map((e) => e.anillo),
      suelos: z.conjunto.suelos.map((s) => s.anillo),
      // Con acabado, un patio de calles propio (Condesa II no tiene calles de OpenStreetMap) lleva banqueta.
      patios: z.zona.acabado
        ? z.conjunto.suelos.filter((s) => s.nombre === 'Calles').map((s) => s.anillo)
        : [],
      acabado: z.zona.acabado
        ? {
            suelos: z.conjunto.suelos,
            casas: z.conjunto.edificios.flatMap((e) => (e.ala ? [e.ala] : [])),
          }
        : undefined,
    })),
]) {
  const calles = (roads as Feature<LineString, { class: string }>[]).filter((r) =>
    ['street', 'service'].includes(r.properties.class),
  )
  const { banqueta, jardin } = sueloDeCondominio(
    c.lote,
    calles,
    c.edificios.map(aLngLat),
    c.suelos.map(aLngLat),
    c.patios.map(aLngLat),
  )
  if (banqueta)
    landuse.unshift({
      ...banqueta,
      properties: { class: 'pitch', superficie: 'concreto', sinBorde: true },
    })
  // El condominio que pide acabado: losas, guarnición y mobiliario (lib/acabado.ts).
  if (c.acabado) {
    const enMetros = (anillo: Position[]): Punto[] =>
      anillo.map(([lng, lat]) => aLocal(lng as number, lat as number))
    const poligonos = (area: Feature<Polygon | MultiPolygon> | null): Punto[][][] =>
      !area
        ? []
        : (area.geometry.type === 'Polygon'
            ? [area.geometry.coordinates]
            : area.geometry.coordinates
          ).map((p) => p.map(enMetros))
    const acabado = acabadoDeCondominio({
      lote: poligonos(c.lote)[0]?.[0] ?? [],
      banqueta: poligonos(banqueta),
      jardin: poligonos(jardin).flat(),
      calles: [...calles.map((r) => enMetros(r.geometry.coordinates)), ...c.patios],
      casas: c.acabado.casas,
      suelos: c.acabado.suelos,
    })
    guarnicionesDeCondominio.push(...acabado.guarniciones)
    mobiliario.push(...acabado.elevadas)
    for (const { giro, anillos } of acabado.losas)
      landuse.push(
        turf.polygon(anillos.map(aLngLat), {
          class: 'pitch',
          superficie: 'concreto',
          sinBorde: true,
          losas: giro,
        }),
      )
  }
  landuse.unshift({
    ...c.lote,
    properties: { class: 'pitch', superficie: 'cesped', sinBorde: true },
  })
  if (jardin) jardines.push(jardin)
  lotesDeCondominio.push(c.lote)
}
for (const cancha of propios.canchas ?? []) {
  landuse.push({
    type: 'Feature',
    properties: {
      class: 'pitch',
      superficie: cancha.superficie,
      ...('sinBorde' in cancha ? { sinBorde: true } : {}),
      ...('losas' in cancha ? { losas: GIRO_DEL_CAMPUS } : {}),
      ...('cruce' in cancha ? { cruce: true } : {}),
    },
    geometry: turf.rewind(turf.polygon([cancha.anillo]).geometry) as Polygon,
  })
}
// Las islas y medianas de los estacionamientos de forma libre se pintan como pasto; sus árboles y matas se plantan más abajo.
const detallesDeEstacionamientos = (propios.canchas ?? [])
  .filter((c) => c.superficie === 'estacionamiento' && c.rumbo !== undefined)
  .map((c) => detalleDeEstacionamiento(c.anillo, c.rumbo as number, c))
for (const detalle of detallesDeEstacionamientos) {
  for (const anillo of detalle.islas) {
    landuse.push({
      type: 'Feature',
      // `isla`: el realismo la vuelve a pintar encima del pavimento del lote.
      properties: { class: 'pitch', superficie: 'cesped', isla: true },
      geometry: turf.rewind(turf.polygon([anillo]).geometry) as Polygon,
    })
  }
}
log(
  `estacionamientos: ${detallesDeEstacionamientos.length} lotes, ${detallesDeEstacionamientos.reduce((n, d) => n + d.islas.length, 0)} islas, ${detallesDeEstacionamientos.reduce((n, d) => n + d.arboles.length, 0)} sitios de árbol y ${detallesDeEstacionamientos.reduce((n, d) => n + d.arbustos.length, 0)} de mata`,
)
// La malla de las zonas en obra (lib/cercas.ts), con sus puertas donde el conjunto dibuja una entrada o un camino.
const enObra = conjuntos.filter((c) => c.conjunto.suelos.some((s) => s.superficie === 'obra'))
const suelosDeObra = enObra.flatMap((c) => c.conjunto.suelos)
const tramosDeObra = tramosDeCerca(
  suelosDeObra.filter((s) => s.superficie === 'obra').map((s) => aLngLat(s.anillo)),
  (roads as Feature<LineString | MultiLineString>[])
    .filter((road) => (road.properties as { class?: string }).class !== 'path')
    .flatMap((road) =>
      road.geometry.type === 'LineString' ? [road.geometry.coordinates] : road.geometry.coordinates,
    ),
  [
    ...conjuntos
      .filter((c) => !enObra.includes(c))
      .flatMap((c) => c.forma.geometry.coordinates.slice(0, 1) as Position[][]),
    ...suelosDeObra.filter((s) => s.superficie === 'tierra').map((s) => aLngLat(s.anillo)),
  ],
  suelosDeObra
    .filter((s) => /^(Entrada|Acceso|Puerta|Camino) /.test(s.nombre))
    .map((s) => aLngLat(s.anillo)),
)
log(`malla de obra: ${tramosDeObra.length} tramos`)
// Las paredes de cristal del pádel y las porterías van en la misma capa que las pérgolas (piezas elevadas).
const piezasDePergolas = [
  ...piezasDeCerca(tramosDeObra),
  ...mobiliario.map(([anillo, tipo, base, height]) =>
    turf.polygon([aLngLat([...anillo, anillo[0] as Punto])], { tipo, base, height }),
  ),
  ...conjuntos.flatMap((z) => piezasDeMuro((z.conjunto.muros ?? []).map(aLngLat))),
  ...conjuntos.flatMap((z) =>
    (z.conjunto.elevadas ?? []).map(({ anillo, tipo, base, height }) =>
      turf.polygon([aLngLat(anillo)], { tipo, base, height }),
    ),
  ),
  ...(propios.pergolas ?? []).flatMap((pergola) =>
    piezasDePergola(pergola.anillo, 'lona' in pergola && pergola.lona === true),
  ),
  ...(propios.canchas ?? []).flatMap((cancha) =>
    'sinPiezas' in cancha ? [] : piezasDeCancha(cancha.anillo, cancha.superficie),
  ),
]
const esculturas = propios.esculturas ?? []
// De cada escultura (la malla la genera el navegador) aquí importa su isla: ninguna lleva árboles al azar. La de la
// escultura azul se planta aquí abajo; la de la roja la dibuja su conjunto (lib/glorieta.ts).
const conSetosEnComa = esculturas.filter((e) => e.modelo === 'rotonda-pitahayas')
log(
  `esculturas: ${esculturas.length}, ${conSetosEnComa.flatMap((e) => sitiosDeMacizos(e.centro)).length} matas en macizos`,
)
const rayasDeCanchas = (propios.canchas ?? []).flatMap((cancha) => [
  // Las franjas de corte del pasto van con `tipo` para que el estilo no las dibuje como rayas blancas.
  ...franjasDeCancha(cancha.anillo, cancha.superficie).map((linea) =>
    turf.lineString(linea, { tipo: 'franja' }),
  ),
  ...lineasDeCancha(cancha.anillo, cancha.superficie, cancha.rumbo, cancha).map((linea) =>
    turf.lineString(linea),
  ),
])

// Edificios que están en el mapa sin ser una zona (volumenes-propios.json, `sueltos`). Entran entre los edificios
// base: de ahí leen las teselas, `edificios-base.geojson` (las mallas del realismo) y los obstáculos de los árboles.
const sueltos = propios.sueltos ?? []
const problemasDeSueltosCrudos = problemasDeSueltos(sueltos, {
  huellas: rawBuildings.features.filter((f) => !ajustador.ocultas().has(f.properties.id)),
  zonas: plazaShapes.map(({ plaza, shape }) => ({ id: plaza.id, shape })),
})
if (problemasDeSueltosCrudos.length > 0) {
  for (const problema of problemasDeSueltosCrudos) console.error(`✗ ${problema}`)
  throw new Error(
    `${problemasDeSueltosCrudos.length} edificio(s) suelto(s) sin poder dibujar (data/geographic/volumenes-propios.json)`,
  )
}
for (const suelto of sueltos) {
  const geometry = poligonoDe(suelto)
  const feature: Feature<Polygon, BuildingProps> = {
    type: 'Feature',
    properties: {
      id: nextId++,
      height: suelto.height,
      type: 'commercial',
      src: 'propio',
      alturaFija: true,
      inside: turf.booleanPointInPolygon(turf.centroid(geometry), boundary),
    },
    geometry,
  }
  baseBuildings.push(feature)
  buildingArea.set(feature, turf.area(geometry))
}

// Los lotes de las zonas con casas modelo entran como edificios: dan la silueta cuando no hay realismo (o falla el
// trozo de casas) y `build-mallas` los quita de edificios.bin porque la capa de casas los dibuja con detalle.
const ALTURA_DE_CASA_M = 7
for (const z of zonasCasas) {
  for (const lote of z.disposicion.lotes) {
    const anillo = aLngLat(lote)
    const geometry = turf.rewind(
      turf.polygon([[...anillo, anillo[0] as [number, number]]]).geometry,
    ) as Polygon
    const feature: Feature<Polygon, BuildingProps> = {
      type: 'Feature',
      properties: {
        id: nextId++,
        height: ALTURA_DE_CASA_M,
        type: 'residential',
        src: 'synthetic',
        alturaFija: true,
        recto: true,
        inside: true,
      },
      geometry,
    }
    baseBuildings.push(feature)
    buildingArea.set(feature, turf.area(geometry))
  }
  // El portal de entrada: una caja con la silueta del pórtico. Lleva tono B para que `build-mallas` lo quite de
  // edificios.bin, porque la capa de casas lo dibuja con su modelo.
  const portal = edificioDePortal(z.zona.id)
  if (portal) {
    const geometry = turf.rewind(turf.polygon([aLngLat(portal.anillo)]).geometry) as Polygon
    const feature: Feature<Polygon, BuildingProps> = {
      type: 'Feature',
      properties: {
        id: nextId++,
        height: portal.altura,
        type: 'residential',
        src: 'synthetic',
        alturaFija: true,
        recto: true,
        tono: portal.tono,
        inside: true,
      },
      geometry,
    }
    baseBuildings.push(feature)
    buildingArea.set(feature, turf.area(geometry))
  }
  log(
    `${z.zona.id}: ${z.disposicion.casas.length} casas y ${z.disposicion.calles.length} calles generadas`,
  )
}

// Los edificios de un conjunto con amenidades (Altana): volúmenes de 3 niveles con color fijo por tipo.
for (const c of conjuntos) {
  for (const edificio of c.conjunto.edificios) {
    const geometry = turf.rewind(turf.polygon([aLngLat(edificio.anillo)]).geometry) as Polygon
    const feature: Feature<Polygon, BuildingProps> = {
      type: 'Feature',
      properties: {
        id: nextId++,
        height: edificio.altura,
        type: 'residential',
        src: 'synthetic',
        alturaFija: true,
        recto: true,
        tono: edificio.tono,
        ...(edificio.bloque ? { bloque: true } : {}),
        inside: true,
      },
      geometry,
    }
    baseBuildings.push(feature)
    buildingArea.set(feature, turf.area(geometry))
  }
  log(
    `${c.zona.id}: ${c.conjunto.edificios.length} edificios, ${c.conjunto.suelos.length} suelos y ${c.conjunto.andadores.length} andadores generados`,
  )
}

// Plazas sin huellas (o con huellas incompletas): volumen generado a partir de su geometría.
const synthesized: string[] = []
/** Por qué cada plaza lleva volumen generado (para docs/MAPA.md y la auditoría). */
const synthesisDetail: { plazaId: string; replacedFootprints: number; reason: string }[] = []
for (const { plaza, shape } of plazaShapes) {
  // Una plaza que sustituye un conjunto se dibuja con sus modelos: no lleva volumen provisional.
  if (conjuntos.some((c) => c.zona.plazaId === plaza.id)) continue
  const rule = reglaSintetica(plaza.id)
  const existing = plazaBuildings.get(plaza.id) ?? []
  if (existing.length > 0 && !rule.replaceExisting) continue
  const scaled = turf.transformScale(shape, rule.scale, { origin: 'centroid' })
  const geometry = turf.rewind(
    polygonsOf(scaled as Feature<Polygon | MultiPolygon>)[0] as Polygon,
  ) as Polygon
  plazaBuildings.set(plaza.id, [
    {
      type: 'Feature',
      properties: {
        id: nextId++,
        height: rule.height,
        type: 'commercial',
        src: 'synthetic',
        inside: true,
        plazaId: plaza.id,
      },
      geometry,
    },
  ])
  synthesized.push(plaza.id)
  synthesisDetail.push({
    plazaId: plaza.id,
    replacedFootprints: existing.length,
    reason:
      existing.length === 0
        ? 'Sin huellas de edificio abiertas (Overture: OSM, Microsoft, Google) dentro de la plaza'
        : 'Huellas abiertas incompletas o que no representan el conjunto comercial (replaceExisting en volumenes-plaza.json)',
  })
}
log(
  `Alturas: ${new Set(baseBuildings.map((f) => f.properties.height)).size} valores distintos entre ${baseBuildings.length} edificios base`,
)
// Un punto de interés se ve sobre su edificio: si los datos abiertos no lo traen, se dibuja en `sueltos`.
const todosLosEdificios = [...baseBuildings, ...[...plazaBuildings.values()].flat()]
// Un parque o un vivero al aire libre no tienen edificio: ver sinEdificio.
for (const punto of todasLasPlazas.filter((p) => esPunto(p) && p.active && !sinEdificio(p))) {
  const metros = metrosAlCentro([punto.coordinates.lng, punto.coordinates.lat], todosLosEdificios)
  if (metros === null) {
    log(
      `⚠ El punto de interés "${punto.name}" no tiene edificio en el mapa (volumenes-propios.json)`,
    )
  } else if (metros > 3) {
    log(
      `⚠ El punto de interés "${punto.name}" está a ${Math.round(metros)} m del centro de su edificio (coordinates en plazas.json)`,
    )
  }
}
const plazaBuildingCount = [...plazaBuildings.values()].reduce((sum, list) => sum + list.length, 0)
log(
  `${baseBuildings.length} edificios base · ${plazaBuildingCount} de plazas (generados: ${synthesized.join(', ') || 'ninguno'})`,
)

// ── 6. Etiquetas de lugares (parques, golf, agua, residenciales, escuelas) ──────────────────────
const LABEL_CLEARANCE_M = 130
const activePlazaPoints = plazas
  .filter((plaza) => plaza.active)
  .map((plaza) => turf.point([plaza.coordinates.lng, plaza.coordinates.lat]))
const labelsNearPlazas = new Set<string>()
const nombresConMarcador = new Set(
  // Con los puntos: los parques son puntos y no zonas.
  todasLasPlazas.filter((plaza) => plaza.active).map((plaza) => mismasPalabras(plaza.name)),
)
const nearActivePlaza = (point: Position) =>
  activePlazaPoints.some(
    (plazaPoint) => turf.distance(point, plazaPoint, { units: 'meters' }) < LABEL_CLEARANCE_M,
  )
const labelRegion = turf.buffer(boundary, 400, { units: 'meters' }) as Feature<Polygon>
const labelsByName = new Map<string, { feature: Feature<Point>; area: number }>()
for (const feature of osmFeatures) {
  const labelClass = classifyLabel(feature.properties)
  const name = feature.properties.name ? displayName(feature.properties.name) : undefined
  if (!labelClass || !name) continue
  const area = feature.geometry.type === 'Point' ? 0 : turf.area(feature)
  if (labelClass === 'park' && area > 0 && area < 1500) continue
  const point =
    feature.geometry.type === 'Point'
      ? (feature.geometry.coordinates as Position)
      : turf.pointOnFeature(feature).geometry.coordinates
  if (!turf.booleanPointInPolygon(point, labelRegion)) continue
  /*
   * Un rótulo junto a una plaza activa queda bajo su marcador (P4-UX-019): la plaza ya se nombra ahí. Y el que se
   * llama como ella se repite aunque caiga lejos, como en un parque grande (propietario, 2026-12-10).
   * El residencial es la excepción: su nombre es el del área entera, no el de un punto, y el punto que
   * devuelve `pointOnFeature` puede caer cerca de una plaza sin que el área lo esté. Descartarlo por
   * eso borraba residenciales que OSM sí tiene.
   */
  if (
    labelClass !== 'district' &&
    (nearActivePlaza(point) || nombresConMarcador.has(mismasPalabras(name)))
  ) {
    labelsNearPlazas.add(name)
    continue
  }
  const key = normalizeText(name)
  const previous = labelsByName.get(key)
  if (previous && previous.area >= area) continue
  const rank =
    labelClass === 'golf' || labelClass === 'education' ? 1 : labelClass === 'district' ? 3 : 2
  labelsByName.set(key, {
    area,
    feature: {
      type: 'Feature',
      properties: { name, class: labelClass, rank },
      geometry: { type: 'Point', coordinates: roundPositions(point) },
    },
  })
}
// Un conjunto sin polígono en OpenStreetMap (Los Robles) se nombra igual que los residenciales que sí lo tienen.
// El que sustituye a una plaza no: la plaza ya se nombra bajo su marcador.
for (const c of conjuntos) {
  if (c.zona.osmWay !== undefined || c.zona.plazaId !== undefined || c.zona.parque) continue
  const point = turf.pointOnFeature(c.forma).geometry.coordinates
  labelsByName.set(normalizeText(c.zona.nombre), {
    area: turf.area(c.forma),
    feature: {
      type: 'Feature',
      properties: { name: c.zona.nombre, class: 'district', rank: 3 },
      geometry: { type: 'Point', coordinates: roundPositions(point) },
    },
  })
}
const labels = [...labelsByName.values()].map((entry) => entry.feature)
const porClase = new Map<string, number>()
for (const etiqueta of labels) {
  const clase = String(etiqueta.properties?.class)
  porClase.set(clase, (porClase.get(clase) ?? 0) + 1)
}
const desglose = [...porClase].sort(([a], [b]) => a.localeCompare(b)).map(([c, n]) => `${c}: ${n}`)
log(
  `${labels.length} etiquetas de lugares (${desglose.join(', ')}). Omitidas por repetir un marcador: ${[...labelsNearPlazas].join(', ') || 'ninguna'}`,
)

// ── 6b. Árboles: solo donde la cobertura arbórea real (ESA WorldCover vía Overture) dice que hay ──────
const TREE_MARGIN_M = 150
const treeCover = existsSync(paths.rawTreeCover)
  ? readJson<FeatureCollection<Polygon | MultiPolygon>>(paths.rawTreeCover)
  : null
if (!treeCover)
  console.warn(
    '⚠ Sin cobertura arbórea: ejecuta `npm run map:fetch:trees`. El mapa sale sin árboles.',
  )
const treeArea = turf.buffer(boundary, TREE_MARGIN_M, { units: 'meters' }) as Feature<Polygon>
const canopy = (treeCover?.features ?? []).flatMap((feature) => {
  const clipped = turf.intersect(turf.featureCollection([feature, treeArea]))
  return clipped ? [clipped as Feature<Polygon | MultiPolygon>] : []
})
// Lo que queda libre alrededor de los condominios es lote baldío (regla del propietario, ver lib/baldios.ts).
const terrenosBaldios = baldios(
  lotesDeCondominio,
  boundary,
  (roads as Feature<LineString, { class: string }>[]).filter((r) => r.properties.class !== 'path'),
  [...baseBuildings, ...[...plazaBuildings.values()].flat()],
  [
    ...canopy,
    ...(water as Feature<Polygon | MultiPolygon>[]),
    // El uso residencial de OSM no cuenta como ocupado: es justo el terreno que a un condominio le sobra.
    ...landuse.filter((f) => f.properties.class !== 'residential' && !f.properties.sinBorde),
    ...plazaShapes.map(({ shape }) => shape as Feature<Polygon | MultiPolygon>),
  ],
)
landuse.unshift(
  ...terrenosBaldios.map((b) => ({
    ...b,
    properties: { class: 'pitch', superficie: 'tierra', sinBorde: true },
  })),
)
log(
  `baldíos: ${terrenosBaldios.length}, ${(terrenosBaldios.reduce((n, b) => n + turf.area(b), 0) / 1e4).toFixed(1)} ha`,
)
const obstacles = {
  roads,
  buildings: [
    ...baseBuildings,
    ...[...plazaBuildings.values()].flat(),
    // Sobre una cancha tampoco se planta. La tierra de un parque para perros y el pasto de un jardín sí llevan árboles.
    ...(propios.canchas ?? [])
      .filter(
        (cancha) =>
          ![...BLANDO_DEL_GOLF, 'tierra', 'tierra-seca', 'cesped'].includes(
            cancha.superficie ?? '',
          ),
      )
      .map((cancha) => turf.polygon([cancha.anillo])),
    // Ni bajo una pérgola: sin edificio base que lo impida, los árboles atravesarían su techo.
    ...(propios.pergolas ?? []).map((pergola) => turf.polygon([pergola.anillo])),
    // Ni sobre el mobiliario de un condominio con acabado.
    ...mobiliario.map(([anillo]) => turf.polygon([aLngLat([...anillo, anillo[0] as Punto])])),
    // Ni sobre un conjunto: sus edificios y sus pavimentos, aunque queden dentro de un parque (Distrito Nandú).
    ...conjuntos.flatMap((c) =>
      [
        ...c.conjunto.edificios,
        ...c.conjunto.suelos.filter(
          (s) =>
            ![...BLANDO_DEL_GOLF, 'tierra', 'tierra-seca', 'grava', 'cesped'].includes(
              s.superficie,
            ),
        ),
      ].map((pieza) => turf.polygon([aLngLat(pieza.anillo)])),
    ),
    ...conjuntos.flatMap((c) =>
      (c.conjunto.despejado ?? []).map((anillo) => turf.polygon([aLngLat(anillo)])),
    ),
  ],
}
// Las áreas verdes de OSM se separan por lo que son: el golf va más ralo, los parques y las islas
// de las glorietas más tupidos, los prados abiertos en medio, y los camellones de las avenidas de
// doble calzada se generan aparte con `medianAreas`.
const GREEN_CLASSES = new Set(['park', 'garden', 'grass', 'golf', 'wood'])
const greenFeatures = landuse.filter((feature) => GREEN_CLASSES.has(feature.properties.class))
const areasDe = (clases: Set<string>) =>
  greenFeatures
    .filter((feature) => clases.has(feature.properties.class))
    .flatMap((feature) => polygonsOf(feature as Feature<Polygon | MultiPolygon>))
    .map((polygon) => turf.feature(polygon) as Feature<Polygon>)

const golfAreas = areasDe(new Set(['golf']))
const verdesSinGolf = greenFeatures
  .filter((feature) => feature.properties.class !== 'golf')
  .flatMap((feature) => polygonsOf(feature as Feature<Polygon | MultiPolygon>))
  .map((polygon) => turf.feature(polygon) as Feature<Polygon>)
const centrosDeGlorietas = roads
  .filter((road) => (road.properties as { roundabout?: boolean }).roundabout)
  .map((road) => turf.center(road))
const esGlorieta = (area: Feature<Polygon>) => {
  if (turf.area(area) > 10_000) return false
  const centro = turf.centroid(area)
  return centrosDeGlorietas.some(
    (glorieta) => turf.distance(centro, glorieta, { units: 'meters' }) < 45,
  )
}
const parques = areasDe(new Set(['park', 'garden']))
  .filter((area) => turf.area(area) < 100_000)
  .filter((area) => !esGlorieta(area))
const reservas = areasDe(new Set(['park', 'garden'])).filter((area) => turf.area(area) >= 100_000)
// La isla de una rotonda con escultura lleva su propio jardín (setos y pasto), no árboles al azar.
const glorietas = verdesSinGolf
  .filter(esGlorieta)
  .filter(
    (isla) => !esculturas.some((escultura) => turf.booleanPointInPolygon(escultura.centro, isla)),
  )
const prados = areasDe(new Set(['grass'])).filter((area) => !esGlorieta(area))
// Banquetas de las calles principales, cebras, matas y muebles (ver lib/banquetas.ts). Va aquí, con todos los
// edificios puestos, porque nada de eso puede encimarse con lo ya modelado.
const paraAutos = (roads as Feature<LineString | MultiLineString, RoadProperties>[]).filter(
  (road) => (road.properties.class as string) !== 'path',
)
const lineasDe = ({ geometry }: Feature<LineString | MultiLineString>): [number, number][][] =>
  (geometry.type === 'LineString' ? [geometry.coordinates] : geometry.coordinates) as [
    number,
    number,
  ][][]
const andadoresDelMapa = (roads as Feature<LineString | MultiLineString>[]).filter((road) => {
  const p = road.properties as { class?: string; entero?: boolean }
  return p.class === 'path' && !p.entero
})
const conBanquetas = banquetas({
  calles: paraAutos.map((road) => ({
    lineas: lineasDe(road),
    clase: road.properties.class,
    nombre: road.properties.name,
    // Una glorieta se recorre en un solo sentido aunque no lo diga: su banqueta va por fuera.
    oneway: road.properties.oneway || road.properties.roundabout,
    glorieta: road.properties.roundabout,
  })),
  andadores: andadoresDelMapa.flatMap(lineasDe),
  enteros: (roads as Feature<LineString | MultiLineString>[])
    .filter((road) => (road.properties as { entero?: boolean }).entero)
    .flatMap(lineasDe),
  dentro: (p) => turf.booleanPointInPolygon(p, boundary),
  enParque: (p) => parques.some((parque) => turf.booleanPointInPolygon(p, parque)),
  solidos: [
    ...[...baseBuildings, ...[...plazaBuildings.values()].flat()].map(
      (b) => b.geometry.coordinates[0] as [number, number][],
    ),
    ...conjuntos.flatMap((c) => (c.conjunto.estorbos ?? []).map((huella) => aLngLat(huella))),
    // Canchas, estacionamientos propios, pérgolas y mobiliario de los condominios.
    ...(propios.canchas ?? [])
      .filter(
        (cancha) =>
          ![...BLANDO_DEL_GOLF, 'tierra', 'tierra-seca', 'obra', 'cesped'].includes(
            cancha.superficie ?? '',
          ),
      )
      .map((cancha) => cancha.anillo as [number, number][]),
    ...(propios.pergolas ?? []).map((pergola) => pergola.anillo as [number, number][]),
    ...mobiliario.map(([anillo]) => aLngLat([...anillo, anillo[0] as Punto])),
    ...conjuntos
      .filter((c) => !c.zona.parque)
      .flatMap((c) =>
        [
          ...c.conjunto.edificios,
          ...c.conjunto.suelos.filter(
            (s) => ![...BLANDO_DEL_GOLF, 'cesped'].includes(s.superficie),
          ),
        ].map((pieza) => aLngLat(pieza.anillo)),
      ),
  ],
  // Las rayas puestas a mano en los conjuntos (piezas `portal` a ras de suelo).
  puestas: conjuntos.flatMap((z) =>
    (z.conjunto.elevadas ?? [])
      .filter((e) => e.tipo === 'portal' && e.height <= 0.1)
      .map((e) => aLngLat(e.anillo)[0] as [number, number]),
  ),
})
// El mapa normal se queda como estaba; el realismo cambia cada andador recortado por sus trozos y suma las banquetas
// (`recortado` se esconde con realismo y `realista` sin él).
let linea = 0
for (const andador of andadoresDelMapa) {
  const lineas = lineasDe(andador)
  const trozos = lineas.flatMap(() => conBanquetas.andadores[linea++] ?? [])
  if (trozos.length === lineas.length && trozos.every((t, i) => t === lineas[i])) continue
  const propiedades = andador.properties
  andador.properties = { ...propiedades, recortado: true }
  roads.push(
    ...trozos.map(
      (coordinates): Feature<LineString> => ({
        type: 'Feature',
        properties: { ...propiedades, realista: true },
        geometry: { type: 'LineString', coordinates },
      }),
    ),
  )
}
const aceras = conBanquetas.aceras.map(
  (coordinates): Feature<LineString> => ({
    type: 'Feature',
    properties: { class: 'path', realista: true },
    geometry: { type: 'LineString', coordinates },
  }),
)
// Borde con borde (del propietario): la punta corta se mete bajo lo que tiene delante y la que asoma se recorta.
const dibujados = [
  ...(roads as Feature<LineString | MultiLineString>[]).filter((road) => {
    const p = road.properties as { class?: string; recortado?: boolean }
    return p.class === 'path' && !p.recortado
  }),
  ...aceras,
]
const trazos = dibujados.flatMap(lineasDe)
const arrimados = arrima(trazos, {
  tapas: [
    ...landuse
      .filter(
        ({ properties: p }) =>
          p.class === 'pitch' &&
          !p.cruce &&
          (p.isla ||
            ![...BLANDO_DEL_GOLF, 'cesped', 'tierra', 'obra', 'tierra-seca'].includes(
              p.superficie ?? '',
            )),
      )
      .flatMap(({ geometry: g }) => (g.type === 'Polygon' ? [g.coordinates] : g.coordinates)),
    ...[...baseBuildings, ...[...plazaBuildings.values()].flat()].map(
      (b) => b.geometry.coordinates,
    ),
    ...conjuntos.flatMap((c) => c.conjunto.edificios.map((e) => [aLngLat(e.anillo)])),
  ] as [number, number][][][],
  calles: paraAutos.flatMap(lineasDe),
  topes: [
    ...conjuntos.flatMap((c) =>
      (c.conjunto.elevadas ?? [])
        .filter((e) => e.base < 0.5 && e.height > 0.15)
        .map((e) => aLngLat(e.anillo)),
    ),
    ...mobiliario.map(([anillo]) => aLngLat([...anillo])),
  ],
})
// Los árboles se apartan también de lo que se alargó aquí (`estorba` solo conoce las banquetas de antes).
const alargado = bajoElAndador(
  arrimados.flatMap((l, i) => {
    const antes = new Set(trazos[i])
    return l.slice(1).flatMap((b, k) => {
      const a = l[k] as [number, number]
      return antes.has(a) && antes.has(b) ? [] : [[a, b]]
    })
  }),
)
let trazo = 0
let alargados = 0
for (const camino of dibujados) {
  const antes = lineasDe(camino)
  const despues = antes.map(() => arrimados[trazo++] as [number, number][])
  if (despues.every((l, i) => l === antes[i])) continue
  alargados++
  const propiedades = camino.properties as { realista?: boolean }
  // Lo que al recortarlo queda en nada no se dibuja: su punta redonda sería un disco sobre la calle.
  const nuevos = despues
    .filter((l) => l.length > 1 && turf.length(turf.lineString(l), { units: 'meters' }) >= 0.5)
    .map(
      (coordinates): Feature<LineString> => ({
        type: 'Feature',
        properties: { ...camino.properties, realista: true },
        geometry: { type: 'LineString', coordinates },
      }),
    )
  if (propiedades.realista && nuevos[0]) camino.geometry = nuevos[0].geometry
  else {
    camino.properties = { ...camino.properties, recortado: true }
    roads.push(...nuevos)
  }
}
log(`andadores: ${alargados} ajustados para quedar borde con borde`)
// Los muebles que caen sobre un edificio, una cancha o una pieza de parque se quedan fuera.
const muebles = conBanquetas.muebles.filter(
  (m) => !obstacles.buildings.some((b) => turf.booleanPointInPolygon(m.sitio, b)),
)
/** Pintura a ras de suelo: las rayas de paso, las de la calle y las del campus. */
const esPintura = (f: Feature) =>
  f.properties?.tipo === 'portal' && (f.properties?.height ?? 1) <= 0.1
piezasDePergolas.push(
  ...conBanquetas.cebras.map((anillo) =>
    turf.polygon([anillo], { tipo: 'portal' as const, base: 0, height: 0.05 }),
  ),
  ...muebles.flatMap((m) =>
    m.piezas.map(([anillo, tipo, base, height]) => turf.polygon([anillo], { tipo, base, height })),
  ),
)
log(
  `banquetas: ${aceras.length} tramos, ${conBanquetas.cebras.length} rayas de cebra, ${muebles.length} muebles, ${conBanquetas.matas.length} sitios de matas`,
)
// Todo parque se planta en retícula; uno con andadores lleva además una fila junto a ellos.
const andadores = roads.filter(
  (road): road is Feature<LineString> =>
    road.geometry.type === 'LineString' &&
    (road.properties as { class?: string }).class === 'path' &&
    !(road.properties as { recortado?: boolean }).recortado,
)
const conAndador = new Set(
  parques.filter((parque) => andadores.some((andador) => turf.booleanIntersects(andador, parque))),
)
const sitiosJuntoAAndadores = juntoASenderos(
  andadores.filter((andador) =>
    [...conAndador].some((parque) => turf.booleanIntersects(andador, parque)),
  ),
  config.trees.parkPathSpacingM,
  config.trees.parkPathOffsetM,
)
const viasDeCamellon = roads.filter(
  (road): road is Feature<LineString> =>
    road.geometry.type === 'LineString' &&
    ['tertiary', 'primary', 'highway'].includes(
      (road.properties as { class?: string }).class ?? '',
    ),
)
const camellones = medianAreas(viasDeCamellon)
log(
  `camellones: ${camellones.length}, ${(camellones.reduce((suma, area) => suma + turf.area(area), 0) / 1e4).toFixed(1)} ha`,
)

// Dónde hay arboleda dentro de un parque lo dice Sentinel-2 (10 m): verde oscuro, grupo; claro, pasto.
// Los umbrales salen de los percentiles de los propios parques, así que se calibran solos en cada build.
const sentinelMeta = readJson<SentinelMeta>(paths.rawSentinelMeta)
const { data: sentinelRgb } = await sharp(paths.rawSentinelZibata)
  .removeAlpha()
  .raw()
  .toBuffer({ resolveWithObject: true })
const sentinelLuz = luminanciaDe(sentinelRgb, sentinelMeta.zibata.width, sentinelMeta.zibata.height)
const luzEn = (p: Position) =>
  luminanciaEn(sentinelLuz, sentinelMeta.zibata, (q) => toUtm(q[0] ?? 0, q[1] ?? 0), p)
const luzDeParques: number[] = []
for (const parque of parques) {
  const [w = 0, s = 0, e = 0, n = 0] = turf.bbox(parque)
  for (let lng = w; lng <= e; lng += 10 / (110_700 * Math.cos((20.68 * Math.PI) / 180))) {
    for (let lat = s; lat <= n; lat += 10 / 110_700) {
      if (turf.booleanPointInPolygon([lng, lat], parque)) luzDeParques.push(luzEn([lng, lat]))
    }
  }
}
const luzClara = percentil(luzDeParques, 0.7)
const luzOscura = percentil(luzDeParques, 0.2)
const densidadDeParque = (p: Position) =>
  probabilidadDeArbolado(luzEn(p), luzClara, luzOscura, config.trees.parkDensidadMinima)
log(
  `densidad de parques: luz ${luzOscura.toFixed(0)} (grupo) a ${luzClara.toFixed(0)} (claro) en ${luzDeParques.length} muestras`,
)

// Ensayo: árboles en la orilla de las calles de barrio (pasto entre banqueta y calle), solo en las cajas de la
// configuración. La posición es orientativa: dice que la calle lleva arbolado, no dónde está cada tronco.
const ensayoDeCalle = config.trees.arbolesDeCalle
const callesConArbol = ensayoDeCalle
  ? roads.filter(
      (road): road is Feature<LineString> =>
        road.geometry.type === 'LineString' &&
        (road.properties as { class?: string }).class === 'street' &&
        ensayoDeCalle.cajas.some((caja) => turf.booleanIntersects(road, turf.bboxPolygon(caja))),
    )
  : []
const sitiosDeCalle = ensayoDeCalle
  ? juntoASenderos(callesConArbol, ensayoDeCalle.cadaM, ensayoDeCalle.aLadoM)
  : []
const cajasDeCalle = ensayoDeCalle?.cajas.map((caja) => turf.bboxPolygon(caja)) ?? []
// Árboles a ambos lados de las avenidas y de cada calzada de las dobles, solo dentro del contorno: en Zibatá las
// avenidas llevan arbolado y sin él la franja de pasto se lee como una línea de borde.
const ajusteDeAvenida = config.trees.arbolesDeAvenida
// Una sola especie por avenida: los dos sentidos y todos sus tramos comparten nombre.
const avenidasPorEspecie = ajusteDeAvenida
  ? porEspecie(
      roads.filter(
        (road): road is Feature<LineString> =>
          road.geometry.type === 'LineString' &&
          ajusteDeAvenida.clases.includes((road.properties as { class?: string }).class ?? ''),
      ),
      (road) => (road.properties as { name?: string }).name ?? 'sin nombre',
      DE_AVENIDA,
    )
  : []
const dentroDelContorno = (punto: Position) => turf.booleanPointInPolygon(punto, boundary)
const arboledas = (propios.arboledas ?? []).map((arboleda) => turf.polygon([arboleda.anillo]))
const sembrados = [
  // La cobertura arbórea también cubre el golf: el monte entre los hoyos es denso y la calle de juego (zona despejada) queda libre.
  ...placeTrees(canopy, obstacles, {
    ...config.trees,
    especies: MEZCLA_NATIVA,
    // Fuera del contorno es contexto lejano: se conserva solo una parte para no gastar teselas en él.
    densidad: (punto) =>
      dentroDelContorno(punto) ? 1 : (config.trees.coberturaFueraDelContorno ?? 1),
  }),
  // El monte entre los hoyos (el rough del campo): el satélite lo muestra tupido, y la cobertura sola lo deja ralo. La calle de juego queda libre por ser zona despejada.
  ...placeTrees(
    conjuntos.flatMap((c) =>
      c.conjunto.suelos
        .filter((s) => s.superficie === 'rough')
        .map((s) => turf.polygon([aLngLat(s.anillo)]) as Feature<Polygon>),
    ),
    obstacles,
    { ...config.trees, spacingM: MONTE_DEL_GOLF_M, especies: MEZCLA_NATIVA },
  ),
  ...placeTrees(parques, obstacles, {
    ...config.trees,
    spacingM: config.trees.parkSpacingM,
    especies: MEZCLA_URBANA,
    grupoM: 30,
    densidad: densidadDeParque,
  }),
  ...placeTrees([...conAndador], obstacles, {
    ...config.trees,
    spacingM: config.trees.parkSpacingM,
    especies: MEZCLA_URBANA,
    candidatos: sitiosJuntoAAndadores,
  }),
  // El área natural grande no se planta como un parque: la cobertura ya dice dónde hay copa y aquí
  // solo se añade un árbol suelto donde el satélite no llega.
  ...placeTrees(reservas, obstacles, {
    ...config.trees,
    spacingM: config.trees.reserveSpacingM,
    especies: MEZCLA_NATIVA,
  }),
  ...placeTrees(glorietas, obstacles, {
    ...config.trees,
    spacingM: config.trees.glorietaSpacingM,
    especies: MEZCLA_URBANA,
  }),
  ...placeTrees(prados, obstacles, {
    ...config.trees,
    spacingM: config.trees.grassSpacingM,
    especies: MEZCLA_NATIVA,
  }),
  ...porEspecie(camellones, (c) => c.properties.name ?? '', DE_CAMELLON).flatMap(
    ([especie, areas]) =>
      placeTrees(areas, obstacles, {
        ...config.trees,
        spacingM: config.trees.medianSpacingM,
        especies: { [especie]: 1 },
        roadClearanceM: { ...config.trees.roadClearanceM, tertiary: 5.5 },
      }),
  ),
  ...placeTrees(cajasDeCalle, obstacles, {
    ...config.trees,
    especies: MEZCLA_URBANA,
    candidatos: sitiosDeCalle,
    roadClearanceM: { ...config.trees.roadClearanceM, street: 1.5, service: 1.5 },
  }),
  ...avenidasPorEspecie.flatMap(([especie, vias]) =>
    placeTrees([boundary], obstacles, {
      ...config.trees,
      especies: { [especie]: 1 },
      candidatos: ajusteDeAvenida
        ? juntoASenderos(vias, ajusteDeAvenida.cadaM, ajusteDeAvenida.aLadoM, true)
        : [],
      roadClearanceM: {
        ...config.trees.roadClearanceM,
        primary: 5,
        tertiary: 5,
        highway: 6,
        street: 1.5,
        service: 1.5,
      },
    }),
  ),
  // Los conjuntos con amenidades (Altana): una fila de troncos por cada calle verde entre alas y el resto del terreno
  // en retícula (la foto satelital los muestra arbolados), con las piezas, los andadores y el borde ya descartados.
  // Cada conjunto lleva una sola especie. Las arboledas también cuentan como área: las hileras de H-E-B quedan
  // fuera de su contorno.
  ...conjuntos.flatMap((c, i) =>
    placeTrees([c.forma, ...arboledas], obstacles, {
      ...config.trees,
      especies: { [especieDe(`conjunto ${i}`, DE_CONJUNTO)]: 1 },
      candidatos: aLngLat(c.conjunto.arboles),
      roadClearanceM: { ...config.trees.roadClearanceM, street: 4.5, service: 4.5 },
    }),
  ),
  // Las medianas y las islas de los estacionamientos: un árbol cada pocos metros de mediana y una mata por isla, en
  // los sitios que da `detalleDeEstacionamiento` (sin calles ni edificios de por medio: ya se evitaron al trazarlas).
  ...placeTrees(
    detallesDeEstacionamientos.flatMap((d) => d.islas.map((i) => turf.polygon([i]))),
    { roads: [], buildings: [] },
    {
      ...config.trees,
      especies: { mezquite: 1 },
      candidatos: detallesDeEstacionamientos.flatMap((d) => d.arboles),
    },
  ),
  ...placeTrees(
    detallesDeEstacionamientos.flatMap((d) => d.islas.map((i) => turf.polygon([i]))),
    { roads: [], buildings: [] },
    {
      ...config.trees,
      spacingM: config.trees.parkShrubSpacingM,
      especies: MEZCLA_ARBUSTO,
      candidatos: detallesDeEstacionamientos.flatMap((d) => d.arbustos),
    },
  ),
  // Los jardines de los condominios van más ralos que un parque: son muchos y cada árbol pesa en la descarga.
  ...placeTrees(jardines, obstacles, {
    ...config.trees,
    spacingM: config.trees.spacingM,
    especies: MEZCLA_URBANA,
    roadClearanceM: { ...config.trees.roadClearanceM, street: 3.5, service: 3.5 },
  }),
  ...placeTrees(jardines, obstacles, {
    ...config.trees,
    spacingM: config.trees.grassSpacingM,
    // Matas sin cactáceas: esas son de los baldíos.
    especies: MEZCLA_ARBUSTO,
    roadClearanceM: { ...config.trees.roadClearanceM, street: 3.5, service: 3.5 },
  }),
  // Los baldíos: cactáceas sueltas y matas. Muchos son franjas angostas, así que se arriman más a la calle.
  ...placeTrees(terrenosBaldios, obstacles, {
    ...config.trees,
    spacingM: config.trees.parkSpacingM,
    especies: MEZCLA_BALDIO,
    roadClearanceM: { ...config.trees.roadClearanceM, street: 3, service: 3 },
  }),
  ...placeTrees(terrenosBaldios, obstacles, {
    ...config.trees,
    spacingM: config.trees.glorietaShrubSpacingM,
    especies: MEZCLA_MATORRAL,
    roadClearanceM: { ...config.trees.roadClearanceM, street: 3, service: 3 },
  }),
  // Las plantas puestas a mano, especie por especie: su sitio ya se eligió, así que nada las frena.
  ...conjuntos.flatMap((c) =>
    (c.conjunto.plantas ?? []).flatMap(({ especie, sitios }) =>
      placeTrees(
        [boundary],
        { roads: [], buildings: [] },
        { ...config.trees, especies: { [especie]: 1 }, candidatos: aLngLat(sitios) },
      ),
    ),
  ),
  // El baldío que un lugar trae dentro (PickSpot) lleva las mismas cactáceas; los macizos de un parque no.
  ...placeTrees(
    conjuntos
      .filter((c) => !c.zona.parque)
      .flatMap((c) =>
        c.conjunto.suelos.flatMap((s) => {
          const anillo = aLngLat(s.anillo)
          return s.superficie === 'tierra'
            ? [turf.polygon([[...anillo, anillo[0] as [number, number]]])]
            : []
        }),
      ),
    obstacles,
    { ...config.trees, spacingM: config.trees.parkSpacingM, especies: MEZCLA_BALDIO },
  ),
  // Los jardines de grava de un lugar (Anáhuac): magueyes y órganos, sin árboles. El pavimento general del campus va
  // debajo, así que aquí solo estorban los edificios.
  // shortcut: solo los edificios del lugar frenan una mata; la grava se recorta alrededor de andadores y patios al trazarla.
  ...placeTrees(
    conjuntos.flatMap((c) =>
      c.conjunto.suelos.flatMap((s) => {
        const anillo = aLngLat(s.anillo)
        return s.superficie === 'grava'
          ? [turf.polygon([[...anillo, anillo[0] as [number, number]]])]
          : []
      }),
    ),
    {
      roads: [],
      buildings: conjuntos.flatMap((c) =>
        c.conjunto.edificios.map((pieza) => turf.polygon([aLngLat(pieza.anillo)])),
      ),
    },
    { ...config.trees, spacingM: 4.5, especies: MEZCLA_GRAVA },
  ),
  // Las arboledas que marca el propietario van más tupidas que el parque que las rodea.
  ...placeTrees(arboledas, obstacles, {
    ...config.trees,
    spacingM: config.trees.arboledaSpacingM,
    especies: MEZCLA_URBANA,
  }),
  // Un bosque marcado a mano: nativos tupidos, en manchas de una especie, como el monte que se ve desde arriba.
  ...placeTrees(
    (propios.bosques ?? []).map((bosque) => turf.polygon([bosque.anillo])),
    obstacles,
    {
      ...config.trees,
      spacingM: config.trees.bosqueSpacingM,
      especies: MEZCLA_NATIVA,
      grupoM: 14,
      // Con la retícula sola se leían hileras de huerto: se quita una de cada cuatro al azar.
      densidad: () => 0.78,
    },
  ),
  // El arbusto va aparte y más tupido: un volumen bajo por planta, y solo entra en z16.
  // El monte entre los hoyos (el rough del campo): el satélite lo muestra tupido, y la cobertura sola lo deja ralo. La calle de juego queda libre por ser zona despejada.
  ...placeTrees(
    conjuntos.flatMap((c) =>
      c.conjunto.suelos
        .filter((s) => s.superficie === 'rough')
        .map((s) => turf.polygon([aLngLat(s.anillo)]) as Feature<Polygon>),
    ),
    obstacles,
    { ...config.trees, spacingM: MONTE_DEL_GOLF_M, especies: MEZCLA_NATIVA },
  ),
  ...placeTrees(parques, obstacles, {
    ...config.trees,
    spacingM: config.trees.parkShrubSpacingM,
    especies: MEZCLA_ARBUSTO,
    densidad: densidadDeParque,
  }),
  ...placeTrees(glorietas, obstacles, {
    ...config.trees,
    spacingM: config.trees.glorietaShrubSpacingM,
    especies: MEZCLA_ARBUSTO,
  }),
  ...placeTrees(camellones, obstacles, {
    ...config.trees,
    spacingM: config.trees.medianShrubSpacingM,
    especies: MEZCLA_ARBUSTO,
    roadClearanceM: {
      ...config.trees.roadClearanceM,
      tertiary: 5.5,
    },
  }),
]
// La isla de una escultura solo lleva sus arbustos: lo que otra pasada haya sembrado dentro se quita.
const islasDeEscultura = verdesSinGolf.filter((isla) =>
  conSetosEnComa.some((escultura) => turf.booleanPointInPolygon(escultura.centro, isla)),
)
const trees = [
  ...sembrados.filter(
    (arbol) =>
      !islasDeEscultura.some((isla) => turf.booleanPointInPolygon(turf.centroid(arbol), isla)),
  ),
  ...placeTrees(islasDeEscultura, obstacles, {
    ...config.trees,
    especies: { salvia: 1 },
    candidatos: conSetosEnComa.flatMap((escultura) => sitiosDeMacizos(escultura.centro)),
  }),
  ...placeTrees(islasDeEscultura, obstacles, {
    ...config.trees,
    especies: { dalea: 1 },
    candidatos: conSetosEnComa.flatMap((escultura) => sitiosDeMatorral(escultura.centro)),
  }),
]
// Ningún tronco ni mata sobre una banqueta, ni copa sobre una luminaria o una banca. Las tres piezas de un árbol se quitan juntas.
for (let i = 0; i < trees.length; ) {
  const arbol = trees[i] as (typeof trees)[number]
  const piezas = arbol.properties.part === 'trunk' ? 3 : 1
  const sitio = turf.centroid(arbol).geometry.coordinates as [number, number]
  const fuera = conBanquetas.estorba(sitio) || alargado(sitio)
  if (fuera) trees.splice(i, piezas)
  else i += piezas
}
// Las matas de las banquetas solo se ven en 3D: van a las mallas y no a las teselas.
const matasDeBanqueta = placeTrees([boundary], obstacles, {
  ...config.trees,
  especies: MEZCLA_JARDINERA,
  candidatos: conBanquetas.matas,
  roadClearanceM: {
    ...config.trees.roadClearanceM,
    primary: 3,
    tertiary: 3,
    street: 1.5,
    service: 1.5,
    path: 0.5,
  },
})
const copas = trees.filter((tree) => tree.properties.part === 'crown').length
const arbustos = trees.filter((tree) => tree.properties.part === 'shrub').length
log(
  `${copas} árboles y ${arbustos} arbustos: ${(canopy.reduce((sum, area) => sum + turf.area(area), 0) / 1e6).toFixed(2)} km² de copa arbórea + ${parques.length + glorietas.length + prados.length + golfAreas.length} áreas verdes y ${camellones.length} camellones`,
)

// ── 7. Teselas vectoriales → PMTiles ───────────────────────────────────────────────────────────
const { minZoom, maxZoom, buildingsMinZoom, buildingsLowZoomMinAreaM2 } = config.tiles
const lowZoomBuildings = baseBuildings.filter(
  (feature) => (buildingArea.get(feature) ?? 0) >= buildingsLowZoomMinAreaM2,
)
log(
  `z${buildingsMinZoom}: ${lowZoomBuildings.length}/${baseBuildings.length} edificios (≥ ${buildingsLowZoomMinAreaM2} m²)`,
)
/**
 * Hondura del agua: el contorno de cada cuerpo de agua metido 4, 14 y 34 m hacia adentro, simplificado a medio metro. El estilo los pinta de la orilla
 * clara al centro oscuro. Son rellenos y no líneas anchas sobre el contorno: una línea ancha se cortaba en los bordes de
 * las teselas de zoom 17 y dejaba rayas a través del lago.
 */
const FONDO_DEL_AGUA_M = [4, 14, 34]
const fondoDelAgua = water.flatMap((cuerpo) =>
  FONDO_DEL_AGUA_M.flatMap((metros, nivel) => {
    const adentro = turf.buffer(cuerpo, -metros, { units: 'meters' })
    if (!adentro) return []
    const liso = turf.simplify(adentro, { tolerance: 0.5 / 111_000, highQuality: false })
    return [{ ...liso, properties: { nivel: nivel + 1 } } as Feature]
  }),
)
const layers: LayerInput[] = [
  { name: 'boundary', features: [boundary], minZoom, maxZoom },
  { name: 'landuse', features: landuse, minZoom, maxZoom },
  { name: 'water', features: water, minZoom, maxZoom },
  // El fondo del agua: anillos hacia adentro que se oscurecen con la profundidad (ver FONDO_DEL_AGUA_M).
  { name: 'aguahonda', features: fondoDelAgua, minZoom, maxZoom },
  { name: 'waterway', features: waterways, minZoom: 13, maxZoom },
  { name: 'roads', features: [...roads, ...aceras], minZoom, maxZoom },
  {
    name: 'courts',
    features: [
      ...rayasDeCanchas,
      ...guarnicionesDeCondominio.map((linea) =>
        turf.lineString(aLngLat(linea), { tipo: 'guarnicion' }),
      ),
      ...conjuntos.flatMap((z) =>
        (z.conjunto.guarniciones ?? []).map((linea) =>
          turf.lineString(aLngLat(linea), { tipo: 'guarnicion' }),
        ),
      ),
    ],
    minZoom: 15,
    maxZoom,
  },
  {
    name: 'pergolas',
    features: piezasDePergolas.filter((f) => !esPintura(f)),
    minZoom: 16,
    maxZoom,
  },
  {
    // Las rayas de los pasos peatonales miden 0,4 m: en la rejilla general (14 cm por unidad en z16) saldrían unas
    // más gruesas, otras más delgadas y las diagonales en escalón. Con 16384 unidades cada una mide 3,5 cm.
    name: 'pasos',
    features: piezasDePergolas.filter(esPintura),
    minZoom: 16,
    maxZoom,
    extent: 16384,
  },
  {
    name: 'buildings',
    features: lowZoomBuildings,
    minZoom: buildingsMinZoom,
    maxZoom: buildingsMinZoom,
  },
  { name: 'buildings', features: baseBuildings, minZoom: buildingsMinZoom + 1, maxZoom },
  { name: 'labels', features: labels, minZoom, maxZoom },
  /*
   * Los árboles entran en z14 y no en z13.
   *
   * La tesela se dibuja sobre una rejilla de 4096 unidades, así que en z13 cada unidad mide ~1,2 m
   * y una copa de 3 m de radio ocupa dos unidades y media: casi todos sus vértices caen en la misma
   * coordenada entera y el polígono se guarda entero para no pintar nada. Son bytes que viajan en
   * la tesela que más se pide (z13 es la vista inicial en móvil) sin llegar nunca a verse.
   *
   * De lejos basta la copa baja; el segundo piso entra en z15 y el tronco en z16. El arbusto solo
   * entra en z16, que es cuando su altura se distingue del suelo.
   */
  {
    name: 'trees',
    features: trees.filter(
      (tree) => tree.properties.part !== 'shrub' && tree.properties.part === 'crown',
    ),
    minZoom: buildingsMinZoom + 1,
    maxZoom: 14,
  },
  {
    name: 'trees',
    features: trees.filter(
      (tree) => tree.properties.part !== 'shrub' && tree.properties.part !== 'trunk',
    ),
    minZoom: 15,
    maxZoom: 15,
  },
  {
    name: 'trees',
    features: trees.filter((tree) => tree.properties.part !== 'shrub'),
    minZoom: 16,
    maxZoom,
  },
  {
    // Capa propia: geojson-vt guarda una sola capa por nombre y zooms solapados se pisarían.
    name: 'shrubs',
    features: trees.filter((tree) => tree.properties.part === 'shrub'),
    minZoom: 16,
    maxZoom,
  },
]
const { tiles, bytesByZoom, largestTile } = buildVectorTiles(layers, {
  minZoom,
  maxZoom,
  bounds: bbox,
})

const fieldsOf = (features: Feature[]) => {
  const fields: Record<string, string> = {}
  for (const feature of features) {
    for (const [key, value] of Object.entries(feature.properties ?? {})) {
      fields[key] =
        typeof value === 'number' ? 'Number' : typeof value === 'boolean' ? 'Boolean' : 'String'
    }
  }
  return fields
}

// Las mallas 3D de realismo (scripts/map/realismo/build-mallas.ts) parten de las mismas huellas y árboles que las teselas.
writeJson(paths.rawEdificiosBase, turf.featureCollection(baseBuildings), false)
writeJson(paths.rawArbolesBase, turf.featureCollection([...trees, ...matasDeBanqueta]), false)

const boundaryCenter = turf.centroid(boundary).geometry.coordinates as [number, number]
const attribution = '© OpenStreetMap contributors · Overture Maps Foundation'
const archive = writePmtiles(tiles, {
  tileType: TileType.Mvt,
  tileCompression: Compression.Gzip,
  minZoom,
  maxZoom,
  bounds: bbox,
  center: [boundaryCenter[0], boundaryCenter[1], 15],
  metadata: {
    name: 'Zibatá: capas base',
    description: 'Vialidades, usos de suelo, agua, edificios y etiquetas de Zibatá (Querétaro).',
    attribution,
    version: '1',
    type: 'overlay',
    format: 'pbf',
    vector_layers: [...new Set(layers.map((layer) => layer.name))].map((name) => {
      const parts = layers.filter((layer) => layer.name === name)
      return {
        id: name,
        minzoom: Math.min(...parts.map((layer) => layer.minZoom)),
        maxzoom: Math.max(...parts.map((layer) => layer.maxZoom)),
        fields: fieldsOf(parts.flatMap((layer) => layer.features)),
      }
    }),
    osm_data_timestamp: osmMeta.osmBaseTimestamp,
    overture_release: buildingsMeta.release,
  },
})
mkdirSync(paths.publicMap, { recursive: true })
writeFileSync(paths.pmtiles, archive)
log(`PMTiles: ${tiles.length} teselas, ${(archive.byteLength / 1024).toFixed(0)} KB`)

const plazaCollection: FeatureCollection = {
  type: 'FeatureCollection',
  features: [...plazaBuildings.values()].flat().map((feature) => ({
    ...feature,
    properties: { ...feature.properties, interactive: true },
    geometry: { ...feature.geometry, coordinates: roundPositions(feature.geometry.coordinates) },
  })),
}
writeFileSync(paths.plazaBuildings, JSON.stringify(plazaCollection))

// ── 8. Extensión (para la app) y manifiesto de procedencia ─────────────────────────────────────
const boundaryBbox = turf.bbox(boundary).map((v) => Number(v.toFixed(5)))
writeJson(paths.extent, {
  name: 'Zibatá',
  areaBbox: bbox,
  bbox: boundaryBbox,
  center: roundPositions(boundaryCenter, 5),
  boundary: boundary.geometry,
})

const sha256 = (file: string) => createHash('sha256').update(readFileSync(file)).digest('hex')
const bytes = (file: string) => readFileSync(file).byteLength
const count = (name: string) =>
  Math.max(
    0,
    ...layers.filter((layer) => layer.name === name).map((layer) => layer.features.length),
  )

// La sección de realismo la escribe map:build:realismo; regenerar el mapa no debe borrarla.
const realismoManifest = existsSync(paths.manifest)
  ? readJson<{ realismo?: unknown }>(paths.manifest).realismo
  : undefined

writeJson(paths.manifest, {
  $comment: 'Generado por scripts/map/build-map.ts. No editar a mano.',
  crs: 'Datos en EPSG:4326 (WGS84); teselas vectoriales en EPSG:3857 (Web Mercator)',
  area: config.area,
  sources: [
    {
      id: 'osm',
      name: 'OpenStreetMap',
      layers: ['boundary', 'roads', 'landuse', 'water', 'waterway', 'labels'],
      license: 'ODbL-1.0',
      attribution: '© OpenStreetMap contributors',
      url: 'https://www.openstreetmap.org/copyright',
      method: 'Overpass API (scripts/map/fetch-osm.ts)',
      extractedAt: osmMeta.fetchedAt,
      dataTimestamp: osmMeta.osmBaseTimestamp,
    },
    {
      id: 'overture-buildings',
      name: 'Overture Maps Foundation: buildings',
      layers: ['buildings', 'plaza-buildings'],
      license: 'ODbL-1.0',
      attribution: '© OpenStreetMap contributors, Overture Maps Foundation',
      url: 'https://docs.overturemaps.org/attribution/',
      method: `GeoParquet ${buildingsMeta.release} vía DuckDB (scripts/map/fetch-overture.ts)`,
      upstream: buildingsMeta.upstream,
      extractedAt: buildingsMeta.fetchedAt,
    },
    ...(treeCover
      ? [
          {
            id: 'overture-tree-cover',
            name: 'Overture Maps Foundation: land_cover (forest), derivado de ESA WorldCover 10 m',
            layers: ['trees'],
            license: 'CC-BY-4.0',
            attribution: '© ESA WorldCover, Overture Maps Foundation',
            url: 'https://docs.overturemaps.org/attribution/',
            method: 'GeoParquet vía DuckDB (scripts/map/fetch-landcover.ts)',
            extractedAt: readJson<{ fetchedAt: string }>(paths.rawTreeCoverMeta).fetchedAt,
          },
        ]
      : []),
    {
      id: 'plazas',
      name: 'Geometría de plazas (data/commercial/plazas.json)',
      layers: ['plaza-buildings'],
      method:
        'Ubicación a partir de POIs abiertos y referencias públicas; geometría con npm run map:suggest-plaza. Ver locationSource de cada plaza.',
    },
  ],
  processing: [
    'Conversión Overpass → GeoJSON con ensamblado de multipolígonos',
    'Clasificación de vialidades, usos de suelo, agua y etiquetas (scripts/map/lib/classify.ts)',
    'Recorte al área configurada (config.json → area.bbox)',
    'Contorno de Zibatá: envolvente cóncava (maxEdge 350 m) de la red vial dentro del polígono semilla + margen de 70 m, simplificada',
    config.boundaryExtensions.length > 0
      ? `Contorno ampliado con suelo planeado sin calles: ${config.boundaryExtensions.map((extension) => `${extension.name} (${extension.source})`).join('; ')}`
      : 'Sin ampliaciones de contorno configuradas (config.json → boundaryExtensions)',
    'Edificios: descarte de huellas < minAreaM2; alturas medidas, por niveles o estimadas por tipo y superficie (en esta extracción de Overture ninguna huella trae altura medida: todas son estimadas, con variación determinista por id)',
    `Edificios en z${buildingsMinZoom}: solo huellas ≥ ${buildingsLowZoomMinAreaM2} m² (peso de la vista inicial en móvil)`,
    `Etiquetas: se omiten las que quedan a menos de ${LABEL_CLEARANCE_M} m de un marcador activo o se llaman como él (saldrían repetidas)`,
    'Asociación edificio → plaza por centroide dentro de la geometría de la plaza; volumen generado si faltan huellas',
    `Árboles y arbustos: cobertura arbórea a ~${config.trees.spacingM} m (ESA WorldCover 10 m, a ≤ ${TREE_MARGIN_M} m del contorno), parques a ~${config.trees.parkSpacingM} m (los que tienen andadores, junto a ellos cada ~${config.trees.parkPathSpacingM} m y con la mitad de densidad de arbustos), reserva natural a ~${config.trees.reserveSpacingM} m, glorietas a ~${config.trees.glorietaSpacingM} m, prados a ~${config.trees.grassSpacingM} m, el golf con la misma cobertura que lo demás (calle de juego libre) y camellones a ~${config.trees.medianSpacingM} m; arbustos a ~${config.trees.parkShrubSpacingM} m en parques, ~${config.trees.glorietaShrubSpacingM} m en glorietas y ~${config.trees.medianShrubSpacingM} m en camellones, con desplazamiento determinista, sin invadir vías (despeje por clase) ni edificios. Cada árbol es tronco + dos pisos de copa; cada arbusto, un volumen bajo. La especie es una mezcla orientativa por zona; la posición de cada planta es aproximada y la del arbolado, real`,
    `Teselado MVT z${minZoom}–z${maxZoom} (geojson-vt, extent 4096, tolerancia 3) + gzip, empaquetado PMTiles v3`,
  ],
  outputs: {
    'public/map/zibata.pmtiles': {
      bytes: archive.byteLength,
      sha256: sha256(paths.pmtiles),
      tiles: tiles.length,
      bytesByZoom,
      largestTile,
      features: {
        roads: count('roads'),
        landuse: count('landuse'),
        water: count('water'),
        waterway: count('waterway'),
        buildings: count('buildings'),
        labels: count('labels'),
        trees: count('trees'),
        shrubs: count('shrubs'),
      },
    },
    'public/map/plaza-buildings.geojson': {
      bytes: bytes(paths.plazaBuildings),
      sha256: sha256(paths.plazaBuildings),
      features: plazaBuildingCount,
      synthesizedFor: synthesized,
      synthesisDetail,
    },
    'data/geographic/volumenes-propios.json': {
      bytes: bytes(paths.volumenesPropios),
      sha256: sha256(paths.volumenesPropios),
      // Los edificios que el mapa dibuja sin ser una zona, con lo que hay que saber para retirarlos.
      sueltos: sueltos.map(({ id, nombre, height, fuente, alturaNota, creado, retirarCuando }) => ({
        id,
        nombre,
        height,
        fuente,
        alturaNota,
        creado,
        retirarCuando,
      })),
    },
    'data/geographic/extent.json': {
      bbox: boundaryBbox,
      areaKm2: Number((turf.area(boundary) / 1e6).toFixed(2)),
    },
  },
  ...(realismoManifest ? { realismo: realismoManifest } : {}),
})
log('✓ Mapa generado')
