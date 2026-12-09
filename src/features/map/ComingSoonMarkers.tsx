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
import { CAPA_ETIQUETAS } from './PlazaMarkers.tsx'
import { type Etapa, etapaDe, posicionDeId } from './pinDims.ts'

/** La misma escalera que el resto de marcadores: círculo, pin pequeño y pin con nombre (ver `pinDims.ts`). */
const detalleEn = (zoom: number, id: string) => etapaDe(zoom, posicionDeId(id))

export function ComingSoonMarkers({ map, plazas }: { map: MapLibreMap; plazas: readonly Plaza[] }) {
  const soon = useMemo(() => plazas.filter((plaza) => plaza.comingSoon === true), [plazas])
  const [elements, setElements] = useState<Map<string, HTMLElement>>(new Map())
  const [detalles, setDetalles] = useState<ReadonlyMap<string, Etapa>>(
    () => new Map(soon.map((plaza) => [plaza.id, detalleEn(map.getZoom(), plaza.id)])),
  )

  useEffect(() => {
    const sync = () => {
      const zoom = map.getZoom()
      const siguientes = new Map(soon.map((plaza) => [plaza.id, detalleEn(zoom, plaza.id)]))
      setDetalles((antes) =>
        antes.size === siguientes.size &&
        [...siguientes].every(([id, etapa]) => antes.get(id) === etapa)
          ? antes
          : siguientes,
      )
    }
    sync()
    // Con `zoom` y no solo `zoomend`: si no, durante un gesto de zoom las demás zonas cambian de etapa y estas esperan al final.
    // El estado es una cadena, así que React no repinta mientras la etapa no cambie.
    map.on('zoom', sync)
    map.on('zoomend', sync)
    return () => {
      map.off('zoom', sync)
      map.off('zoomend', sync)
    }
  }, [map, soon])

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
        const detalle = detalles.get(plaza.id) ?? 'completo'
        return createPortal(
          <span
            className={styles.colocado}
            data-circulo={detalle === 'circulo' || undefined}
            style={estiloDeClase(plaza.clase, detalle)}
          >
            <PinDeLugar
              clase={plaza.clase}
              nombre={detalle === 'completo' ? plaza.name : undefined}
              etapa={detalle}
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
