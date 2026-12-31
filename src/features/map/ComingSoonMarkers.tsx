/**
 * Zonas confirmadas y en obra: el mismo pin que una zona abierta, pero hueco, con el borde punteado y el ícono de su clase, y sin globo
 * de número (todavía no tienen locales). No son pulsables. Van aparte de `PlazaMarkers` a propósito: no compiten por sitio con las
 * zonas abiertas ni entran en su colocación. El texto "Próximamente" queda para lectores de pantalla.
 */

import { type Map as MapLibreMap, Marker } from 'maplibre-gl'
import { type RefObject, useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { t } from '../../i18n/index.ts'
import { despuesDePintar } from '../../lib/despuesDePintar.ts'
import type { Plaza } from '../../types/domain.ts'
import styles from './ComingSoonMarkers.module.css'
import { pisa } from './colocarPuntos.ts'
import { useEscalaDelPin, vistaDelPin } from './escalaDelMapa.ts'
import { cajaDelMapa } from './internals.ts'
import { estiloDeClase, PinDeLugar } from './PinDeLugar.tsx'
import { CAPA_ETIQUETAS, CAPA_TALLOS } from './PlazaMarkers.tsx'
import type { SitioDeZonas } from './PuntoMarkers.tsx'
import {
  altoTotalDe,
  anchoEstimadoDe,
  type Etapa,
  etapaDe,
  medidasDe,
  posicionDeId,
} from './pinDims.ts'

/** La misma escalera que el resto de marcadores: círculo, pin pequeño y pin con nombre (ver `pinDims.ts`). */
const detalleEn = (zoom: number, id: string) => etapaDe(zoom, posicionDeId(id))

export function ComingSoonMarkers({
  map,
  plazas,
  zonas,
}: {
  map: MapLibreMap
  plazas: readonly Plaza[]
  zonas: RefObject<SitioDeZonas>
}) {
  const soon = useMemo(() => plazas.filter((plaza) => plaza.comingSoon === true), [plazas])
  /** La escala con la que están pintados los pines ahora (ver `pinDims.ts`). */
  const escala = useEscalaDelPin(map)
  const [elements, setElements] = useState<Map<string, HTMLElement>>(new Map())
  /** Las que pisan una zona abierta no se dibujan: no entran en el reparto, así que se apartan ellas (si no, quedaban detrás o encima). */
  const [apartadas, setApartadas] = useState<ReadonlySet<string>>(new Set())
  const [detalles, setDetalles] = useState<ReadonlyMap<string, Etapa>>(
    () =>
      new Map(soon.map((plaza) => [plaza.id, detalleEn(vistaDelPin(map).zoomDeEtapas, plaza.id)])),
  )

  useEffect(() => {
    const sync = () => {
      const zoom = vistaDelPin(map).zoomDeEtapas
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
    const sitio = zonas.current
    const apartar = () => {
      const zoom = vistaDelPin(map).zoomDeEtapas
      const marco = cajaDelMapa(map)
      const siguientes = new Set<string>()
      for (const plaza of soon) {
        const { x, y } = map.project([plaza.coordinates.lng, plaza.coordinates.lat])
        const etapa = detalleEn(zoom, plaza.id)
        // Con nombre se cuenta un ancho estimado (no se mide aquí): sale hacia la derecha del punto, como el de una zona.
        const m = medidasDe(etapa, escala)
        const caja =
          etapa === 'circulo'
            ? {
                left: marco.left + x - m.toque / 2,
                right: marco.left + x + m.toque / 2,
                top: marco.top + y - m.toque / 2,
                bottom: marco.top + y + m.toque / 2,
              }
            : {
                left: marco.left + x - m.cuerpo / 2,
                right:
                  marco.left +
                  x +
                  (etapa === 'completo'
                    ? anchoEstimadoDe(plaza.name, escala) - m.cuerpo / 2
                    : m.cuerpo / 2),
                top: marco.top + y - altoTotalDe(m),
                bottom: marco.top + y,
              }
        // Manda lo abierto: una zona en obra no tapa ni una zona ni un punto. Sin nombre (círculo y pin pequeño) con los puntos no
        // se aparta: dos marcadores que se rozan caben, y el de la zona en obra queda por debajo del punto (ver más abajo). El nombre sí
        // tapa, así que ahí se aparta.
        if (
          sitio.cajas.some((zona) => pisa(caja, zona)) ||
          (etapa === 'completo' && sitio.cajasDePuntos.some((punto) => pisa(caja, punto)))
        )
          siguientes.add(plaza.id)
      }
      setApartadas((antes) =>
        antes.size === siguientes.size && [...siguientes].every((id) => antes.has(id))
          ? antes
          : siguientes,
      )
    }
    const cancelar = despuesDePintar(apartar)
    sitio.proximamente = apartar
    map.on('move', apartar)
    return () => {
      cancelar()
      sitio.proximamente = () => {}
      map.off('move', apartar)
    }
  }, [map, soon, zonas, escala])

  // Sin nombre, una zona en obra queda por debajo de los puntos (se rozan, y el punto está abierto).
  useEffect(() => {
    for (const [id, element] of elements)
      element.style.zIndex = String(
        detalles.get(id) === 'completo' ? CAPA_ETIQUETAS : CAPA_TALLOS + 5_000,
      )
  }, [elements, detalles])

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
        if (!element || apartadas.has(plaza.id)) return null
        const detalle = detalles.get(plaza.id) ?? 'completo'
        return createPortal(
          <span
            className={styles.colocado}
            data-circulo={detalle === 'circulo' || undefined}
            style={estiloDeClase(plaza.clase, detalle, escala)}
          >
            <PinDeLugar
              clase={plaza.clase}
              nombre={detalle === 'completo' ? plaza.name : undefined}
              etapa={detalle}
              proximamente
              escala={escala}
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
