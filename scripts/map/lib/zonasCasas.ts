/**
 * Zonas con casas modelo (data/geographic/casas.json): lee el contorno del residencial en el OSM crudo y le pide
 * a `disponerFraccionamiento` las calles y las casas. Lo comparten `build-map.ts` (calles y volúmenes de las
 * teselas) y `build-mallas.ts` (casas.bin), así que las dos ven la misma disposición.
 */
import { aLocal, deLocal } from '../realismo/lib.ts'
import {
  disponerFraccionamiento,
  type Fraccionamiento,
  OPCIONES_POR_OMISION,
  type Punto,
} from './casas.ts'
import { paths, readJson } from './paths.ts'

export interface ZonaCasas {
  id: string
  nombre: string
  /** Encuadre de la zona, para saber cuándo pedir las casas. */
  bbox: [number, number, number, number]
  /** Id de la vía de OSM (landuse) con el contorno del residencial. */
  osmWay: number
  modelos: number
  /** Modelada pero sin publicar: no sale en el mapa, que ahí dibuja los datos abiertos. */
  oculto?: true
  /** Losas, guarnición y mobiliario como el campus (lib/acabado.ts). Sin el campo, el suelo de siempre. */
  acabado?: true
  /** Dos puntos (lng, lat) de la calle principal: el cruce con la entrada y hacia dónde corre. */
  eje: [[number, number], [number, number]]
  /** Vías de OSM que la disposición reemplaza (las calles internas, que se enderezan). */
  viasOmitidas: number[]
}

export interface ZonaDispuesta {
  zona: ZonaCasas
  /** Contorno en metros locales. */
  poligono: Punto[]
  /** Contorno en longitud y latitud, anillo cerrado. */
  contorno: [number, number][]
  disposicion: Fraccionamiento
}

interface ElementoOsm {
  type: string
  id: number
  geometry?: { lat: number; lon: number }[]
}

/** `conOcultas`: también las zonas sin publicar, para quien se acomoda respecto de ellas. */
export function dispuestas(osm: readonly ElementoOsm[], conOcultas = false): ZonaDispuesta[] {
  const zonas = readJson<{ zonas: ZonaCasas[] }>(paths.casas).zonas
  return zonas
    .filter((zona) => conOcultas || !zona.oculto)
    .map((zona) => {
      const geometria = osm.find((e) => e.type === 'way' && e.id === zona.osmWay)?.geometry
      if (!geometria?.length)
        throw new Error(`casas ${zona.id}: la vía ${zona.osmWay} no está en osm.json`)
      const poligono = geometria.map((p) => aLocal(p.lon, p.lat))
      const contorno = geometria.map((p): [number, number] => [p.lon, p.lat])
      const [a, b] = zona.eje.map(([lng, lat]) => aLocal(lng, lat)) as [Punto, Punto]
      const disposicion = disponerFraccionamiento(poligono, [a, b], {
        ...OPCIONES_POR_OMISION,
        modelos: zona.modelos,
      })
      return { zona, poligono, contorno, disposicion }
    })
}

/** Una polilínea en metros locales a longitud y latitud. */
export const aLngLat = (linea: readonly Punto[]): [number, number][] =>
  linea.map(([x, y]) => deLocal(x, y))
