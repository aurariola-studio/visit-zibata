/**
 * Marcadores de puntos de interés: un negocio cada uno, en crema y tinta. Son un enlace a su ficha, como su tarjeta.
 * Ceden siempre ante los marcadores de zona, así que se colocan después de ellos, con sus cajas (ver
 * `colocarPuntos.ts`).
 */

import { type Map as MapLibreMap, Marker } from 'maplibre-gl'
import {
  type CSSProperties,
  type RefObject,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react'
import { createPortal } from 'react-dom'
import type { ClaseDeLugar } from '../../data/puntos.ts'
import { t, useLocale } from '../../i18n/index.ts'
import { despuesDePintar } from '../../lib/despuesDePintar.ts'
import { alPulsarEnlace } from '../../lib/navegacion.ts'
import { rutaDeLugar } from '../../lib/url-state.ts'
import {
  type Caja,
  circuloPisa,
  colocarPuntos,
  etapaConFiltro,
  type ModoDePunto,
  NOMBRE_DESDE_ZOOM,
} from './colocarPuntos.ts'
import { useEscalaDelPin, vistaDelPin } from './escalaDelMapa.ts'
import { cajaDelMapa } from './internals.ts'
import { estiloDeClase, PinDeLugar, pintarPin } from './PinDeLugar.tsx'
import { CAPA_ETIQUETAS, CAPA_TALLOS, COMPACT_BELOW_ZOOM } from './PlazaMarkers.tsx'
import styles from './PuntoMarkers.module.css'
import { ADORNO_DEL_NOMBRE, type Etapa, etapaDe, posicionDeId } from './pinDims.ts'

export interface PuntoEnElMapa {
  /** El id del registro del punto en `plazas.json`. */
  id: string
  placeId: string
  slug: string
  name: string
  clase: ClaseDeLugar
  lng: number
  lat: number
}

/** Lo que el reparto de zonas deja dicho para quien se coloca después. */
export interface SitioDeZonas {
  cajas: Caja[]
  /** Lo que ocupan los puntos dibujados tras cada reparto: una zona en obra que los pisa se aparta. */
  cajasDePuntos: Caja[]
  alCambiar: () => void
  /** Quien dibuja las zonas en obra se entera de que las cajas de las zonas abiertas cambiaron (no entran en el reparto, solo se apartan). */
  proximamente: () => void
}

/** Por encima de los tallos y por debajo de cualquier marcador de zona; el elegido, por delante de todos. */
const CAPA_PUNTOS = CAPA_TALLOS + 10_000
const CAPA_CON_RESULTADO = CAPA_ETIQUETAS + 5_000
const CAPA_PUNTO_ELEGIDO = CAPA_ETIQUETAS + 15_000
const MARGEN_CONTROLES = 64

const conNombre = (modo: ModoDePunto) =>
  modo === 'derecha' || modo === 'izquierda' || modo.startsWith('abajo')

export function PuntoMarkers({
  map,
  puntos,
  matchCounts,
  selectedPuntoId,
  selectedPlazaId,
  zonas,
  onSelect,
}: {
  map: MapLibreMap
  puntos: readonly PuntoEnElMapa[]
  matchCounts: ReadonlyMap<string, number> | null
  selectedPuntoId: string | null
  selectedPlazaId: string | null
  zonas: RefObject<SitioDeZonas>
  onSelect: (placeId: string) => void
}) {
  const [elements, setElements] = useState<Map<string, HTMLElement>>(new Map())
  const [modos, setModos] = useState<ReadonlyMap<string, ModoDePunto>>(new Map())
  const [cerca, setCerca] = useState(false)
  /** La etapa de cada punto: pasan a completos escalonados, en una posición estable que sale de su id. */
  const [etapas, setEtapas] = useState<ReadonlyMap<string, Etapa>>(new Map())
  const textos = useRef(new Map<string, HTMLElement>())
  const anchos = useRef(new Map<string, number>())
  const idioma = useLocale()
  /** La escala con la que están pintados los pines ahora: el reparto cuenta con ella, que es la que miden los nombres del documento. */
  const escala = useEscalaDelPin(map)
  /** El que tiene el foco del teclado pasa por delante: no puede quedar tapado por una zona. */
  const conFoco = useRef<string | null>(null)

  useEffect(() => {
    const creados = new Map<string, HTMLElement>()
    const marcadores = puntos.map((punto) => {
      // Un contenedor sin tamaño sobre el punto: la pieza se coloca a su alrededor según su modo.
      const element = document.createElement('div')
      element.style.zIndex = String(CAPA_PUNTOS)
      creados.set(punto.id, element)
      return new Marker({ element, anchor: 'center', subpixelPositioning: true })
        .setLngLat([punto.lng, punto.lat])
        .addTo(map)
    })
    setElements(creados)
    return () => {
      // Los que estaban fuera del documento vuelven antes, para que no quede su hueco.
      for (const element of creados.values()) pintarPin(element, true)
      for (const marcador of marcadores) marcador.remove()
    }
  }, [map, puntos])

  useEffect(() => {
    const colocar = () => {
      const marco = cajaDelMapa(map)
      const { top = 0, bottom = 0 } = map.getPadding()
      const zoom = vistaDelPin(map).zoomDeEtapas
      const en = puntos.map((punto) => {
        const { x, y } = map.project([punto.lng, punto.lat])
        // El ancho del nombre no cambia mientras el mapa se mueve, y leerlo obliga a maquetar.
        const clave = `${punto.id}:${escala}`
        let medido = map.isMoving() ? anchos.current.get(clave) : undefined
        if (medido === undefined) {
          medido = textos.current.get(punto.id)?.offsetWidth
          // Un cero es un nombre escondido, no una medida.
          if (medido) anchos.current.set(clave, medido)
        }
        const texto = medido || punto.name.length * 7.2 * escala
        return {
          id: punto.id,
          x: marco.left + x,
          y: marco.top + y,
          ancho: texto + ADORNO_DEL_NOMBRE * escala,
          elegido: punto.id === selectedPuntoId,
          posicion: posicionDeId(punto.id),
          cumple: matchCounts ? Boolean(matchCounts.get(punto.id)) : undefined,
        }
      })
      const ocupadas: Caja[] = []
      const siguientes = colocarPuntos(
        en,
        zonas.current.cajas,
        zoom,
        {
          left: marco.left + 8,
          right: marco.right - MARGEN_CONTROLES,
          top: marco.top + top,
          bottom: marco.bottom - bottom,
        },
        COMPACT_BELOW_ZOOM,
        ocupadas,
        escala,
      )
      zonas.current.cajasDePuntos = ocupadas
      zonas.current.proximamente()
      // El que está más abajo en pantalla está más cerca: va por encima.
      for (const punto of en) {
        const element = elements.get(punto.id)
        if (!element) continue
        // Con filtros, el que cumple va por delante de las zonas atenuadas. Si una que cumple lo tapa en la vista
        // completa, se queda debajo: manda la zona.
        const cumple =
          matchCounts?.get(punto.id) && !circuloPisa(punto, zonas.current.cajas, escala)
        const delante = punto.elegido || conFoco.current === punto.id
        const base = delante ? CAPA_PUNTO_ELEGIDO : cumple ? CAPA_CON_RESULTADO : CAPA_PUNTOS
        element.style.zIndex = String(base + Math.round(punto.y))
      }
      setCerca(zoom >= NOMBRE_DESDE_ZOOM)
      const siguientesEtapas = new Map(
        en.map((p) => [p.id, etapaConFiltro(etapaDe(zoom, p.posicion), p.cumple)]),
      )
      setEtapas((antes) =>
        antes.size === siguientesEtapas.size &&
        [...siguientesEtapas].every(([id, etapa]) => antes.get(id) === etapa)
          ? antes
          : siguientesEtapas,
      )
      setModos((antes) =>
        antes.size === siguientes.size &&
        [...siguientes].every(([id, modo]) => antes.get(id) === modo)
          ? antes
          : siguientes,
      )
    }
    const sitio = zonas.current
    sitio.alCambiar = colocar
    const cancelar = despuesDePintar(colocar)
    return () => {
      cancelar()
      sitio.alCambiar = () => {}
    }
  }, [map, elements, puntos, matchCounts, selectedPuntoId, zonas, escala])

  // Un punto oculto sale del documento. El que vuelve a verse entra antes de pintar el cuadro, con su desvanecido.
  useLayoutEffect(() => {
    for (const [id, element] of elements)
      pintarPin(element, (modos.get(id) ?? 'oculto') !== 'oculto')
  }, [elements, modos])

  const pines = puntos.map((punto) => {
    const element = elements.get(punto.id)
    if (!element) return null
    const elegido = punto.id === selectedPuntoId
    const modo = modos.get(punto.id) ?? 'oculto'
    const sinResultados = matchCounts !== null && !matchCounts.get(punto.id)
    // Atenuado por cualquier filtro: sin resultados, o hay una zona u otro punto elegido y este queda de fondo.
    const atenuado =
      sinResultados || (!elegido && (selectedPlazaId !== null || selectedPuntoId !== null))
    // Solo el pin sin nombre cambia de medidas con la etapa; con nombre o elegido es el completo.
    const etapaDelPunto: Etapa = modo === 'pin' ? (etapas.get(punto.id) ?? 'completo') : 'completo'
    return createPortal(
      <a
        href={rutaDeLugar(punto.slug, idioma, import.meta.env.BASE_URL)}
        className={styles.punto}
        data-modo={modo}
        data-cerca={cerca || elegido || undefined}
        data-abajo={modo.startsWith('abajo') || undefined}
        style={estiloDeClase(punto.clase, etapaDelPunto, escala)}
        data-state={elegido ? 'selected' : atenuado ? 'dimmed' : 'idle'}
        // Lo que no se ve tampoco se pulsa, ni recibe el foco, ni se anuncia.
        inert={modo === 'oculto'}
        aria-current={elegido ? 'page' : undefined}
        aria-label={t('punto.openDetail', { name: punto.name, clase: t(`clase.${punto.clase}`) })}
        onFocus={() => {
          conFoco.current = punto.id
          zonas.current.alCambiar()
        }}
        onBlur={() => {
          conFoco.current = null
          zonas.current.alCambiar()
        }}
        onClick={alPulsarEnlace(() => onSelect(punto.placeId))}
      >
        <PinDeLugar
          clase={punto.clase}
          nombre={conNombre(modo) ? punto.name : undefined}
          lado={modo.endsWith('izquierda') ? 'izquierda' : 'derecha'}
          numero={sinResultados ? undefined : 1}
          circulo={modo === 'circulo'}
          etapa={etapaDelPunto}
          escala={escala}
        />
      </a>,
      element,
      punto.id,
    )
  })

  return (
    <>
      {/*
       * Lo que dice cuánto ocupa cada nombre antes de enseñarlo, sin verse. Va fuera de los marcadores porque el de un punto
       * oculto no está en el documento, y ahí dentro mediría cero.
       */}
      <div
        className={styles.medidas}
        style={{ '--pin-escala': escala } as CSSProperties}
        aria-hidden="true"
      >
        {puntos.map((punto) => (
          <span
            key={punto.id}
            className={styles.medida}
            ref={(nodo) => {
              if (nodo) textos.current.set(punto.id, nodo)
              else textos.current.delete(punto.id)
            }}
          >
            {punto.name}
          </span>
        ))}
      </div>
      {pines}
    </>
  )
}
