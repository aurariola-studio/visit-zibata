/**
 * Lo que los repartos de sitio y los pines necesitan saber del mapa en este momento: la escala y el zoom con el que se decide la etapa.
 * La regla vive en `pinDims.ts`; aquí solo se lee del mapa y se avisa cuando cambia.
 */
import type { Map as MapLibreMap } from 'maplibre-gl'
import { useEffect, useState } from 'react'
import { escalaDe, zoomDeEtapas } from './pinDims.ts'

export interface VistaDelPin {
  escala: number
  /** El zoom con el que se decide la etapa de cada marcador (el del mapa, adelantado según el tamaño de la ventana). */
  zoomDeEtapas: number
}

export const vistaDelPin = (map: MapLibreMap): VistaDelPin => {
  const { clientWidth: ancho, clientHeight: alto } = map.getContainer()
  const zoom = map.getZoom()
  return { escala: escalaDe(ancho, alto, zoom), zoomDeEtapas: zoomDeEtapas(zoom, ancho, alto) }
}

/** La escala de los pines, que cambia con el zoom y con el tamaño de la ventana (por pasos, no en cada fotograma). */
export function useEscalaDelPin(map: MapLibreMap): number {
  const [escala, setEscala] = useState(() => vistaDelPin(map).escala)
  useEffect(() => {
    const leer = () => setEscala(vistaDelPin(map).escala)
    leer()
    map.on('zoom', leer)
    map.on('resize', leer)
    return () => {
      map.off('zoom', leer)
      map.off('resize', leer)
    }
  }, [map])
  return escala
}
