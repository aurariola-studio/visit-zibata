/**
 * MapView: el mapa es el producto. Crea MapLibre una sola vez, carga el estilo propio (teselas +
 * GeoJSON locales) y traduce el estado de la app (plaza seleccionada, filtros) a feature-state,
 * marcadores y cámara. No conoce la UI de paneles: recibe el espacio que ocupan como `padding`.
 */
import 'maplibre-gl/dist/maplibre-gl.css'
import {
  AttributionControl,
  GPUInitializationError,
  type JumpToOptions,
  type MapLayerMouseEvent,
  Map as MapLibreMap,
  type PaddingOptions,
} from 'maplibre-gl'
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  MAP_ASSETS,
  MAP_LIMITS,
  MAP_LOCALE,
  MAP_LOCALE_EN,
  ZIBATA_EXTENT,
} from '../../config/map.ts'
import type { ClaseFiltrable } from '../../data/puntos.ts'
import { locale as idiomaActivo, t } from '../../i18n/index.ts'
import { absoluteAssetUrl } from '../../lib/assets.ts'
import { registrar } from '../../lib/eventos.ts'
import type { Plaza } from '../../types/domain.ts'
import { createCameraConstraint } from './bounds.ts'
import { ComingSoonMarkers } from './ComingSoonMarkers.tsx'
import { focusPlaza, initialCamera, resetCamera, updatePadding } from './camera.ts'
import { installCameraLimits } from './cameraLimits.ts'
import { MapControls } from './MapControls.tsx'
import { MapErrorMessage } from './MapErrorMessage.tsx'
import styles from './MapView.module.css'
import { ensureMapRuntime } from './mapRuntime.ts'
import { PlazaMarkers } from './PlazaMarkers.tsx'
import { type PuntoEnElMapa, PuntoMarkers, type SitioDeZonas } from './PuntoMarkers.tsx'
import {
  CESPED_ID,
  crearCesped,
  crearFranjas,
  crearFranjasFinas,
  crearGrano,
  crearTierra,
  FRANJAS_FINAS_ID,
  FRANJAS_ID,
  GRANO_ID,
  TIERRA_ID,
} from './realismo/cesped.ts'
import { CONCRETO_ID, crearConcreto } from './realismo/concreto.ts'
import { crearLosas, GIROS_DE_LOSAS, LOSAS_ID } from './realismo/losas.ts'
import { opcionesRealismo } from './realismo/modo.ts'
import { buildMapStyle } from './style/buildMapStyle.ts'
import { INTERACTIVE_PLAZA_LAYERS, SOURCE } from './style/ids.ts'
import type { MapStatus } from './types.ts'

export type { MapStatus }

export interface MapViewProps {
  plazas: readonly Plaza[]
  /** Los puntos de interés en obra: solo llevan su marcador "próximamente". */
  puntosProximos: readonly Plaza[]
  /** Nº de lugares activos por plaza. */
  placeCounts: ReadonlyMap<string, number>
  /** Nº de lugares que cumplen búsqueda/filtros por plaza; `null` si no hay filtros. */
  matchCounts: ReadonlyMap<string, number> | null
  selectedPlazaId: string | null
  onSelectPlaza: (plazaId: string) => void
  /** Los puntos de interés, ya con el nombre y el ícono de su negocio. */
  puntos: readonly PuntoEnElMapa[]
  selectedPuntoId: string | null
  /** El tipo elegido en el selector: pinta de su color la zona que aún guarda un resultado sin pin propio. */
  claseFiltrada: ClaseFiltrable | null
  onSelectPunto: (placeId: string) => void
  /** Espacio ocupado por paneles (px), para centrar la cámara en el área visible. */
  padding: PaddingOptions
  compact: boolean
  /** Dibuja el suelo, el relieve y el contexto de realismo (ver features/map/realismo). */
  realismo?: boolean
  onStatusChange?: (status: MapStatus) => void
  onMapInstance?: (map: MapLibreMap | null) => void
}

const FEATURE_SOURCES = [SOURCE.plazaSites, SOURCE.plazaBuildings] as const
/** Sin evento `load` en este tiempo (p. ej. el worker del mapa no descargó) se informa en vez de esperar sin fin. */
const MAP_LOAD_TIMEOUT_MS = 45_000
/**
 * Un mapa que no carga se vuelve a intentar solo, tras estas esperas, antes de avisar. Es lo que pasa al volver a una
 * pestaña: el navegador le había quitado la memoria gráfica, o la había descartado entera, y al pedir la base la red
 * todavía está despertando. Con el aviso ya puesto sigue intentando mientras la pestaña esté a la vista, porque la
 * red puede volver sin avisar. Son contadas para que un servidor caído no deje un bucle.
 */
const REINTENTOS_MS = [1_000, 5_000]
const REINTENTOS_CON_AVISO_MS = [10_000, 30_000, 60_000]
/** Con realismo, el mapa se rehace al recuperar la memoria gráfica como mucho una vez en este tiempo. */
const ENTRE_REHECHOS_MS = 60_000

function setPlazaState(map: MapLibreMap, plazaId: string, state: Record<string, boolean>) {
  for (const source of FEATURE_SOURCES) map.setFeatureState({ source, id: plazaId }, state)
}

export default function MapView({
  plazas,
  puntosProximos,
  placeCounts,
  matchCounts,
  selectedPlazaId,
  onSelectPlaza,
  puntos,
  selectedPuntoId,
  claseFiltrada,
  onSelectPunto,
  padding,
  compact,
  realismo,
  onStatusChange,
  onMapInstance,
}: MapViewProps) {
  const sitioDeZonas = useRef<SitioDeZonas>({
    cajas: [],
    cajasDePuntos: [],
    alCambiar: () => {},
    proximamente: () => {},
  })
  const containerRef = useRef<HTMLDivElement>(null)
  /** Las zonas y los puntos en obra, una sola lista estable para que sus marcadores no se reinicien en cada pintado. */
  const enObra = useMemo(() => [...plazas, ...puntosProximos], [plazas, puntosProximos])
  const [map, setMap] = useState<MapLibreMap | null>(null)
  const [status, setStatus] = useState<MapStatus>({ state: 'loading' })
  const [hoveredPlazaId, setHoveredPlazaId] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)
  // Sobreviven al cambio de instancia: si ya hubo un mapa, cuántas veces se ha reintentado y dónde miraba.
  const funciono = useRef(false)
  const reintentos = useRef(0)
  const conAviso = useRef(0)
  const vista = useRef<JumpToOptions | null>(null)
  const rehecho = useRef(0)

  // Valores recientes para callbacks del mapa registrados una sola vez.
  const latest = useRef({
    onSelectPlaza,
    onStatusChange,
    onMapInstance,
    plazas,
    padding,
    compact,
    realismo,
  })
  useEffect(() => {
    latest.current = {
      onSelectPlaza,
      onStatusChange,
      onMapInstance,
      plazas,
      padding,
      compact,
      realismo,
    }
  })

  // ── Creación del mapa (una vez por intento: "Reintentar" incrementa `attempt`) ──────────────
  //
  // `attempt` no se lee aquí dentro: está en las dependencias **para** que el efecto se vuelva a
  // ejecutar, que es lo que rehace el mapa al pulsar "Reintentar". Sin él, el botón no haría nada.
  // biome-ignore lint/correctness/useExhaustiveDependencies: es el disparador del reintento, no un valor que el efecto consulte.
  useEffect(() => {
    const container = containerRef.current
    if (!container) return
    ensureMapRuntime()
    const update = (next: MapStatus) => {
      setStatus(next)
      latest.current.onStatusChange?.(next)
    }
    update({ state: 'loading' })

    const constraint = createCameraConstraint(
      ZIBATA_EXTENT.bbox,
      ZIBATA_EXTENT.boundary.coordinates[0],
    )
    let instance: MapLibreMap
    try {
      instance = new MapLibreMap({
        container,
        transformConstrain: constraint.constrain,
        style: buildMapStyle({
          tilesUrl: absoluteAssetUrl(MAP_ASSETS.tiles),
          plazaBuildingsUrl: absoluteAssetUrl(MAP_ASSETS.plazaBuildings),
          plazas: latest.current.plazas,
          boundary: ZIBATA_EXTENT.boundary,
          areaBbox: ZIBATA_EXTENT.areaBbox,
          center: ZIBATA_EXTENT.center,
          realismo: opcionesRealismo(
            latest.current.realismo === true,
            absoluteAssetUrl(MAP_ASSETS.realismo),
          ),
        }),
        ...initialCamera(latest.current.compact),
        minZoom: MAP_LIMITS.minZoom,
        maxZoom: MAP_LIMITS.maxZoom,
        maxPitch: MAP_LIMITS.maxPitch,
        attributionControl: false,
        // Etiquetas del propio MapLibre (atribución, teclado) en español, como el resto de la interfaz.
        locale: idiomaActivo === 'en' ? MAP_LOCALE_EN : MAP_LOCALE,
        canvasContextAttributes: { antialias: true },
        renderWorldCopies: false,
        fadeDuration: 180,
      })
    } catch (error) {
      update({
        state: 'error',
        reason: error instanceof GPUInitializationError ? 'webgl' : 'generic',
      })
      return
    }

    // El mapa no se aleja de Zibatá: la restricción ya está en la cámara (ver bounds.ts), así que ni a
    // mitad de un gesto se puede dejar a Zibatá fuera de la pantalla.
    constraint.attach(instance, () => latest.current.padding)
    // Alejamiento máximo e inclinación máxima: valen con y sin realismo, porque lo que cuidan (que Zibatá siga en
    // pantalla y que no se vea el horizonte vacío) no depende de lo que se dibuje.
    const stopLimits = installCameraLimits(
      instance,
      ZIBATA_EXTENT.boundary,
      constraint,
      () => latest.current.padding,
    )

    // Si el mapa 3D se usa: el primer gesto de la persona (arrastrar, girar, inclinar o acercar),
    // una vez por carga. Los movimientos de la propia guía no traen `originalEvent`.
    const GESTOS = ['dragstart', 'rotatestart', 'pitchstart', 'zoomstart'] as const
    const alPrimerGesto = (evento: { originalEvent?: unknown }) => {
      if (!evento.originalEvent) return
      registrar('mapa', 'explora')
      for (const nombre of GESTOS) instance.off(nombre, alPrimerGesto)
    }
    for (const nombre of GESTOS) instance.on(nombre, alPrimerGesto)

    instance.getCanvas().setAttribute('aria-label', t('app.mapLabel'))
    if (latest.current.realismo) {
      // El césped moteado se genera al vuelo. Se registra en cuanto carga el estilo, antes de que lleguen las teselas: si
      // solo se pidiera al faltar, las teselas que se procesan a la vez no lo encuentran y solo una conserva el moteado
      // (se veía en un triángulo y el resto del pasto plano). La petición queda como respaldo.
      // Las losas del pavimento peatonal siguen el mismo camino.
      const texturas: [string, () => ReturnType<typeof crearCesped>][] = [
        [CESPED_ID, crearCesped],
        [FRANJAS_ID, crearFranjas],
        [FRANJAS_FINAS_ID, crearFranjasFinas],
        [GRANO_ID, crearGrano],
        [TIERRA_ID, crearTierra],
        [CONCRETO_ID, crearConcreto],
        ...GIROS_DE_LOSAS.map((giro): [string, () => ReturnType<typeof crearLosas>] => [
          `${LOSAS_ID}-${giro}`,
          () => crearLosas(giro),
        ]),
      ]
      const ponerTexturas = () => {
        for (const [id, crear] of texturas)
          if (!instance.hasImage(id)) instance.addImage(id, crear(), { pixelRatio: 2 })
      }
      instance.once('style.load', ponerTexturas)
      instance.on('styleimagemissing', (evento) => {
        if (texturas.some(([id]) => id === evento.id)) ponerTexturas()
      })
      // Bruma blanca en lo lejano: con la cámara inclinada el fondo del mapa se pierde en un verde parejo, y una
      // niebla clara (varias capas con distinta transparencia) lo lee como nube. Va entre el lienzo y los marcadores.
      const bruma = document.createElement('div')
      bruma.className = styles.bruma ?? ''
      bruma.setAttribute('aria-hidden', 'true')
      instance.getCanvas().after(bruma)
      // MapLibre no sabe devolver las capas propias al recuperar la memoria gráfica, así que se rehace el mapa. Si
      // vuelve a pasar enseguida, el aparato no puede con ellas y se queda el sencillo, sin bucle.
      instance.on('webglcontextrestored', () => {
        if (Date.now() - rehecho.current < ENTRE_REHECHOS_MS) return
        rehecho.current = Date.now()
        setAttempt((n) => n + 1)
      })
      const aplicarBruma = () =>
        bruma.style.setProperty(
          '--bruma',
          String(Math.min(1, Math.max(0, (instance.getPitch() - 20) / 30))),
        )
      instance.on('pitch', aplicarBruma)
      aplicarBruma()
    }
    instance.addControl(new AttributionControl({ compact: true }), 'bottom-left')
    /**
     * MapLibre despliega la atribución compacta en cuanto el estilo trae sus créditos (no al añadir
     * el control), y la guía la quiere plegada: a la vista queda la ⓘ y el texto aparece al pulsarla.
     * Basta con plegarla la primera vez que se despliega; después, el control ya no la reabre y quien
     * quiera leerla la abre cuando quiera.
     */
    const collapseAttribution = () => {
      const attribution = instance.getContainer().querySelector('.maplibregl-ctrl-attrib')
      if (!attribution?.classList.contains('maplibregl-compact-show')) return
      attribution.classList.remove('maplibregl-compact-show')
      instance.off('styledata', collapseAttribution)
      instance.off('sourcedata', collapseAttribution)
    }
    instance.on('styledata', collapseAttribution)
    instance.on('sourcedata', collapseAttribution)
    collapseAttribution()
    // Vista inicial: las zonas comerciales encuadradas en el espacio que dejan libre los paneles. El
    // padding vive en el mapa y el encuadre solo añade su margen (igual que "Volver a la vista").
    instance.setPadding(latest.current.padding)
    resetCamera(instance, latest.current.plazas, latest.current.compact, 0)
    // Al rehacerse solo, el mapa vuelve a donde estaba y no a la vista inicial.
    if (vista.current) instance.jumpTo(vista.current)

    let loaded = false
    let baseFailed = false
    let reloj = 0
    let siguiente = 0
    const fallar = (reintentable: boolean) => {
      const espera = reintentable ? REINTENTOS_MS[reintentos.current] : undefined
      if (espera === undefined) {
        update({ state: 'error', reason: 'generic' })
        return
      }
      reintentos.current += 1
      update({ state: 'loading' })
      siguiente = window.setTimeout(() => setAttempt((n) => n + 1), espera)
    }
    const vigilar = () => {
      reloj = window.setTimeout(() => {
        if (loaded || baseFailed) return
        // En segundo plano el mapa no dibuja y no puede avisar de que cargó: el plazo empieza otra vez al mirarlo.
        if (document.hidden) document.addEventListener('visibilitychange', vigilar, { once: true })
        // Un mapa que nunca cargó ya esperó el plazo entero: repetirlo solo retrasaría el aviso.
        else fallar(funciono.current)
      }, MAP_LOAD_TIMEOUT_MS)
    }
    vigilar()
    instance.once('load', () => {
      loaded = true
      window.clearTimeout(reloj)
      if (!baseFailed) {
        // Si cargó tarde, ya no hay nada que reintentar.
        window.clearTimeout(siguiente)
        funciono.current = true
        reintentos.current = 0
        conAviso.current = 0
        update({ state: 'ready' })
      }
      if (latest.current.realismo) {
        // Edificios y árboles propios: un chunk aparte que el mapa de siempre no descarga. Si no
        // carga, no se ha ocultado nada nativo y el mapa sigue como estaba.
        void import('./realismo/install.ts')
          .then(({ installRealism }) =>
            installRealism(
              instance,
              absoluteAssetUrl(MAP_ASSETS.realismo),
              absoluteAssetUrl(MAP_ASSETS.plazaBuildings),
            ),
          )
          .catch((error) => console.error('[realismo]', error))
      }
    })
    instance.on('error', (event) => {
      console.error('[mapa]', event.error)
      // Sin la cartografía base (el TileJSON no se pudo leer) solo quedarían marcadores flotando: se
      // informa y se ofrece reintentar. Una tesela suelta o una capa secundaria (edificios de
      // plazas, tipografías) no bloquean el mapa, y por eso se mira que el error no traiga `tile`.
      const { sourceId, tile } = event as typeof event & { sourceId?: string; tile?: unknown }
      if (sourceId === SOURCE.base && !tile && !baseFailed) {
        baseFailed = true
        fallar(true)
      }
    })

    if (import.meta.env.DEV)
      (window as unknown as { __zibataMap?: MapLibreMap }).__zibataMap = instance

    setMap(instance)
    latest.current.onMapInstance?.(instance)
    return () => {
      window.clearTimeout(reloj)
      window.clearTimeout(siguiente)
      document.removeEventListener('visibilitychange', vigilar)
      // Solo se guarda la vista de un mapa que llegó a cargar: la de un intento fallido no dice nada.
      if (loaded)
        vista.current = {
          center: instance.getCenter(),
          zoom: instance.getZoom(),
          bearing: instance.getBearing(),
          pitch: instance.getPitch(),
          // El centro es el del hueco que dejaban los paneles: sin él, la vista vuelve corrida.
          padding: instance.getPadding(),
        }
      stopLimits()
      latest.current.onMapInstance?.(null)
      setMap(null)
      instance.remove()
    }
  }, [attempt])

  // Con el aviso puesto, volver a la pestaña o recuperar la red reintenta desde cero, y a la vista se sigue probando.
  useEffect(() => {
    if (status.state !== 'error' || status.reason !== 'generic') return
    const reintentar = () => {
      if (document.hidden) return
      reintentos.current = 0
      conAviso.current = 0
      setAttempt((n) => n + 1)
    }
    const espera = REINTENTOS_CON_AVISO_MS[conAviso.current]
    const reloj =
      espera === undefined
        ? 0
        : window.setTimeout(() => {
            if (document.hidden) return
            conAviso.current += 1
            setAttempt((n) => n + 1)
          }, espera)
    document.addEventListener('visibilitychange', reintentar)
    window.addEventListener('online', reintentar)
    return () => {
      window.clearTimeout(reloj)
      document.removeEventListener('visibilitychange', reintentar)
      window.removeEventListener('online', reintentar)
    }
  }, [status])

  // ── Interacción con plazas: hover y clic sobre edificios y sitios ───────────────────────────
  useEffect(() => {
    if (!map || status.state !== 'ready') return
    const canvas = map.getCanvas()
    const plazaFrom = (event: MapLayerMouseEvent) =>
      event.features?.[0]?.properties?.plazaId as string | undefined

    /*
     * Un marcador es un elemento del DOM encima del lienzo, no un dibujo del mapa, así que el clic
     * llega a los dos: al botón del marcador y, por debajo, al polígono que haya en ese píxel. Con
     * la etiqueta centrada sobre su propia plaza daba igual, porque los dos decían lo mismo. Desde
     * que la etiqueta sale hacia un lado de la gota, el píxel de debajo puede ser de la plaza vecina,
     * y entonces pulsar un nombre abría otro: se vio como un clic que abría la plaza equivocada.
     *
     * Lo que manda es lo que se pulsa, así que el mapa ignora lo que pase sobre un marcador.
     */
    const sobreUnMarcador = (event: MapLayerMouseEvent) => {
      const destino = event.originalEvent.target
      return destino instanceof Element && destino.closest('.maplibregl-marker') !== null
    }

    const onMove = (event: MapLayerMouseEvent) => {
      if (sobreUnMarcador(event)) return
      const plazaId = plazaFrom(event)
      canvas.style.cursor = plazaId ? 'pointer' : ''
      setHoveredPlazaId(plazaId ?? null)
    }
    const onLeave = () => {
      canvas.style.cursor = ''
      setHoveredPlazaId(null)
    }
    const onClick = (event: MapLayerMouseEvent) => {
      if (sobreUnMarcador(event)) return
      const plazaId = plazaFrom(event)
      if (plazaId) latest.current.onSelectPlaza(plazaId)
    }
    for (const layer of INTERACTIVE_PLAZA_LAYERS) {
      map.on('mousemove', layer, onMove)
      map.on('mouseleave', layer, onLeave)
      map.on('click', layer, onClick)
    }
    return () => {
      for (const layer of INTERACTIVE_PLAZA_LAYERS) {
        map.off('mousemove', layer, onMove)
        map.off('mouseleave', layer, onLeave)
        map.off('click', layer, onClick)
      }
    }
  }, [map, status.state])

  // ── feature-state: hover, selección y atenuado por filtros ──────────────────────────────────
  useEffect(() => {
    if (!map || status.state !== 'ready' || !hoveredPlazaId) return
    setPlazaState(map, hoveredPlazaId, { hover: true })
    return () => setPlazaState(map, hoveredPlazaId, { hover: false })
  }, [map, status.state, hoveredPlazaId])

  useEffect(() => {
    if (!map || status.state !== 'ready' || !selectedPlazaId) return
    setPlazaState(map, selectedPlazaId, { selected: true })
    return () => setPlazaState(map, selectedPlazaId, { selected: false })
  }, [map, status.state, selectedPlazaId])

  useEffect(() => {
    if (!map || status.state !== 'ready') return
    for (const plaza of plazas) {
      const dimmed = matchCounts !== null && (matchCounts.get(plaza.id) ?? 0) === 0
      setPlazaState(map, plaza.id, { dimmed })
    }
  }, [map, status.state, plazas, matchCounts])

  // ── Cámara ──────────────────────────────────────────────────────────────────────────────────
  // Selección y padding se resuelven juntos: una segunda animación cancelaría la primera.
  const previousSelection = useRef<string | null>(null)
  const paddingKey = `${padding.top}-${padding.right}-${padding.bottom}-${padding.left}`
  // biome-ignore lint/correctness/useExhaustiveDependencies: se reacciona a los valores del padding, no a la referencia del objeto.
  useEffect(() => {
    if (!map || status.state !== 'ready') return
    // La cámara va igual a una zona elegida que al punto de interés cuya ficha está abierta.
    const elegido = selectedPlazaId ?? selectedPuntoId
    const selectionChanged = previousSelection.current !== elegido
    previousSelection.current = elegido
    const destino = selectedPlazaId
      ? latest.current.plazas.find((p) => p.id === selectedPlazaId)?.coordinates
      : puntos.find((punto) => punto.id === selectedPuntoId)
    // Si el padding cambia mientras la cámara aún vuela hacia allí, se reencuadra en vez de cortar el vuelo.
    if (destino && (selectionChanged || map.isMoving()))
      focusPlaza(map, destino, latest.current.padding)
    else updatePadding(map, latest.current.padding)
  }, [map, status.state, selectedPlazaId, selectedPuntoId, paddingKey])

  return (
    <div className={styles.root}>
      <div ref={containerRef} className={styles.canvas} data-testid="map-canvas" />
      {status.state === 'error' && (
        <MapErrorMessage
          reason={status.reason}
          onRetry={status.reason === 'generic' ? () => setAttempt((n) => n + 1) : undefined}
        />
      )}
      {map && status.state === 'ready' && (
        <>
          <PlazaMarkers
            map={map}
            plazas={plazas}
            placeCounts={placeCounts}
            matchCounts={matchCounts}
            selectedPlazaId={selectedPlazaId}
            selectedPuntoId={selectedPuntoId}
            puntos={puntos}
            claseFiltrada={claseFiltrada}
            hoveredPlazaId={hoveredPlazaId}
            onHover={setHoveredPlazaId}
            onSelect={(plazaId) => {
              // Una zona elegida en el mapa (la misma elección también cuenta como filtro).
              registrar('mapa', plazaId)
              onSelectPlaza(plazaId)
            }}
            onColocado={(cajas) => {
              sitioDeZonas.current.cajas = cajas
              sitioDeZonas.current.alCambiar()
              sitioDeZonas.current.proximamente()
            }}
          />
          <PuntoMarkers
            map={map}
            puntos={puntos}
            matchCounts={matchCounts}
            selectedPuntoId={selectedPuntoId}
            selectedPlazaId={selectedPlazaId}
            zonas={sitioDeZonas}
            onSelect={onSelectPunto}
          />
          <ComingSoonMarkers map={map} plazas={enObra} zonas={sitioDeZonas} />
          <MapControls map={map} plazas={plazas} compact={compact} />
        </>
      )}
    </div>
  )
}
