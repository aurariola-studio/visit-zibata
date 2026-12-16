import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

export const ROOT = fileURLToPath(new URL('../../../', import.meta.url))

export const paths = {
  config: `${ROOT}data/geographic/config.json`,
  rawDir: `${ROOT}data/geographic/raw`,
  rawOsm: `${ROOT}data/geographic/raw/osm.json`,
  rawOsmMeta: `${ROOT}data/geographic/raw/osm.meta.json`,
  rawBuildings: `${ROOT}data/geographic/raw/overture-buildings.geojson`,
  rawBuildingsMeta: `${ROOT}data/geographic/raw/overture-buildings.meta.json`,
  rawTreeCover: `${ROOT}data/geographic/raw/overture-tree-cover.geojson`,
  rawTreeCoverMeta: `${ROOT}data/geographic/raw/overture-tree-cover.meta.json`,
  extent: `${ROOT}data/geographic/extent.json`,
  /** Ocultar un edificio o fijarle la altura, a mano (lo escribe el panel). Ver src/data/ajustes-edificios.ts. */
  ajustesEdificios: `${ROOT}data/geographic/ajustes-edificios.json`,
  volumenesPlaza: `${ROOT}data/geographic/volumenes-plaza.json`,
  /** Piezas dibujadas a mano para zonas sin edificios abiertos. Ver src/data/volumenes-propios.ts. */
  volumenesPropios: `${ROOT}data/geographic/volumenes-propios.json`,
  manifest: `${ROOT}data/geographic/manifest.json`,
  plazas: `${ROOT}data/commercial/plazas.json`,
  publicMap: `${ROOT}public/map`,
  pmtiles: `${ROOT}public/map/zibata.pmtiles`,
  plazaBuildings: `${ROOT}public/map/plaza-buildings.geojson`,
  planoSource: `${ROOT}data/geographic/reference/plano-zibata.png`,
  planoGeoref: `${ROOT}data/geographic/reference/plano-zibata.georef.json`,
  planoPublic: `${ROOT}public/map/reference/plano-zibata.webp`,
  casas: `${ROOT}data/geographic/casas.json`,
  conjuntos: `${ROOT}data/geographic/conjuntos.json`,
  /** Trazos de un campo de golf: el archivo lo nombra su zona en conjuntos.json (`trazos`). */
  trazosDeGolf: (archivo: string) => `${ROOT}data/geographic/${archivo}`,
  /** Solo los encuadres de las zonas con casas o conjuntos: es lo único que baja el cliente (lo escribe build-map.ts). */
  zonasBbox: `${ROOT}data/geographic/zonas-bbox.json`,
  realismoDir: `${ROOT}public/map/realismo`,
  relieveDir: `${ROOT}public/map/realismo/relieve`,
  rawSentinelZibata: `${ROOT}data/geographic/raw/sentinel-zibata.png`,
  rawSentinelRegion: `${ROOT}data/geographic/raw/sentinel-region.png`,
  rawSentinelMeta: `${ROOT}data/geographic/raw/sentinel.meta.json`,
  rawViasContexto: `${ROOT}data/geographic/raw/osm-vias-contexto.json`,
  rawAlturasOpenBuildings: `${ROOT}data/geographic/raw/open-buildings-alturas.bin`,
  rawAlturasMeta: `${ROOT}data/geographic/raw/open-buildings-alturas.meta.json`,
  /** Huellas y árboles tal como entran a las teselas: de aquí salen las mallas 3D de realismo. */
  rawEdificiosBase: `${ROOT}data/geographic/raw/edificios-base.geojson`,
  rawArbolesBase: `${ROOT}data/geographic/raw/arboles-base.geojson`,
}

export interface GeoConfig {
  area: { name: string; bbox: [number, number, number, number] }
  zibataSeedPolygon: [number, number][]
  /** Suelo ya planeado que aún no tiene calles: se suma al contorno calculado. */
  boundaryExtensions: { name: string; source: string; polygon: [number, number][] }[]
  sources: { overpassEndpoints: string[]; overtureRelease: string }
  /** Árboles generados dentro de la cobertura arbórea real (scripts/map/lib/trees.ts). */
  trees: {
    spacingM: number
    golfSpacingM: number
    parkSpacingM: number
    reserveSpacingM: number
    glorietaSpacingM: number
    grassSpacingM: number
    medianSpacingM: number
    parkShrubSpacingM: number
    /** Probabilidad mínima de plantar en un claro de un parque (0 a 1); el verde oscuro de Sentinel-2 planta con 1. */
    parkDensidadMinima: number
    /** Separación media dentro de una arboleda marcada a mano (volumenes-propios.json → arboledas). */
    arboledaSpacingM: number
    /** Separación media dentro de un bosque marcado a mano (volumenes-propios.json → bosques). */
    bosqueSpacingM: number
    /** Ensayo: árboles en la orilla de las calles de barrio, solo dentro de estas cajas [oeste, sur, este, norte]. */
    arbolesDeCalle?: { cajas: [number, number, number, number][]; cadaM: number; aLadoM: number }
    /** Árboles a ambos lados de las avenidas (y de las dos calzadas de una doble) dentro del contorno de Zibatá. */
    arbolesDeAvenida?: { clases: string[]; cadaM: number; aLadoM: number }
    /** Fracción de la cobertura arbórea que se conserva fuera del contorno (0 a 1): es contexto lejano y pesa en las teselas. */
    coberturaFueraDelContorno?: number
    /** En un parque con andadores, un árbol cada tantos metros de andador y a esta distancia de su eje. */
    parkPathSpacingM: number
    parkPathOffsetM: number
    glorietaShrubSpacingM: number
    medianShrubSpacingM: number
    roadClearanceM: Record<string, number>
  }
  tiles: {
    minZoom: number
    maxZoom: number
    buildingsMinZoom: number
    buildingsLowZoomMinAreaM2: number
  }
  buildings: {
    defaultLevelHeight: number
    minAreaM2: number
  }
  realismo: {
    sentinel: { escena: string; tif: string; utm: string; anio: number }
    /** Bloque de teselas z12 de relieve (Copernicus GLO-30 vía Mapterhorn), ambos extremos incluidos, y los zooms de resumen que cubren la lejanía. */
    relieve: {
      fuente: string
      zoom: number
      resumen: number[]
      x: [number, number]
      y: [number, number]
    }
    suelo: { margenM: number; difuminadoM: number }
    /** Open Buildings 2.5D Temporal (Google Research): mosaicos UTM 14N de 12,5 km, con origen (x0, y1) en metros. */
    alturas: {
      fuente: string
      mosaicos: { archivo: string; x0: number; y1: number }[]
      ladoM: number
      anchoPx: number
      resolucionM: number
    }
    vias: { clases: Record<string, string[]> }
  }
}

export function readJson<T>(file: string): T {
  return JSON.parse(readFileSync(file, 'utf8')) as T
}

export function writeJson(file: string, value: unknown, pretty = true): void {
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, `${JSON.stringify(value, null, pretty ? 2 : undefined)}\n`)
}

export function loadConfig(): GeoConfig {
  return readJson<GeoConfig>(paths.config)
}
