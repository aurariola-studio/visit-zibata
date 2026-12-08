/**
 * Zonas confirmadas y en obra: el mismo pin que una zona abierta, pero hueco, con el borde punteado y el ícono de su clase, y sin globo
 * de número (todavía no tienen locales). No son pulsables. Van aparte de `PlazaMarkers` a propósito: no compiten por sitio con las
 * zonas abiertas ni entran en su colocación. El texto "Próximamente" queda para lectores de pantalla.
 */
import { type Map as MapLibreMap, Marker } from 'maplibre-gl'
import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { t } from '../../i18n/index.ts'
import type { Plaza } from '../../types/domain.ts'
import styles from './ComingSoonMarkers.module.css'
import { estiloDeClase, PinDeLugar } from './PinDeLugar.tsx'
import { CAPA_ETIQUETAS, COMPACT_BELOW_ZOOM } from './PlazaMarkers.tsx'

/** Desde este zoom el pin lleva su nombre; antes es solo el pin con su ícono y, de lejos, un círculo. */
const NAME_MIN_ZOOM = 15.4

type Detalle = 'circulo' | 'pin' | 'nombre'
const detalleEn = (zoom: number): Detalle =>
  zoom >= NAME_MIN_ZOOM ? 'nombre' : zoom >= COMPACT_BELOW_ZOOM ? 'pin' : 'circulo'

export function ComingSoonMarkers({ map, plazas }: { map: MapLibreMap; plazas: readonly Plaza[] }) {
  const soon = useMemo(() => plazas.filter((plaza) => plaza.comingSoon === true), [plazas])
  const [elements, setElements] = useState<Map<string, HTMLElement>>(new Map())
  const [detalle, setDetalle] = useState(() => detalleEn(map.getZoom()))

  useEffect(() => {
    const sync = () => setDetalle(detalleEn(map.getZoom()))
    map.on('zoomend', sync)
    return () => {
      map.off('zoomend', sync)
    }
  }, [map])

  useEffect(() => {
    const created = new Map<string, HTMLElement>()
    const markers = soon.map((plaza) => {
      const element = document.createElement('div')
      element.className = styles.anchor ?? ''
      // Por encima de los tallos de las zonas abiertas; sin reparto por cercanía, que estas no se mueven ni se seleccionan.
      element.style.zIndex = String(CAPA_ETIQUETAS)
      created.set(plaza.id, element)
      return new Marker({ element, anchor: 'bottom' })
        .setLngLat([plaza.coordinates.lng, plaza.coordinates.lat])
        .addTo(map)
    })
    setElements(created)
    return () => {
      for (const marker of markers) marker.remove()
    }
  }, [map, soon])

  return (
    <>
      {soon.map((plaza) => {
        const element = elements.get(plaza.id)
        if (!element) return null
        return createPortal(
          <span
            className={styles.colocado}
            data-circulo={detalle === 'circulo' || undefined}
            style={estiloDeClase(plaza.clase)}
          >
            <PinDeLugar
              clase={plaza.clase}
              nombre={detalle === 'nombre' ? plaza.name : undefined}
              proximamente
              circulo={detalle === 'circulo'}
            />
            <span className="visually-hidden">
              {plaza.name}, {t('plaza.comingSoon')}
            </span>
          </span>,
          element,
          plaza.id,
        )
      })}
    </>
  )
}
