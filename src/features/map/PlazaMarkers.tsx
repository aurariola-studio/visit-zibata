/**
 * Marcadores HTML de plazas: botones accesibles (teclado y lector de pantalla) anclados al mapa.
 * Muestran nombre y número de lugares. Nunca se superponen: los de menor prioridad prueban a desplazar
 * la etiqueta a un lado o a elevarla con un tallo más largo, o se reducen a la cifra. Solo si aun así
 * no caben se ocultan hasta que el usuario se acerca.
 * Prioridad: plaza seleccionada y luego más lugares. Con un filtro puesto cuentan solo los que lo cumplen, y una zona
 * sin ninguno se coloca al final, sin nombre, y de lejos es círculo.
 */

import { type Map as MapLibreMap, Marker } from 'maplibre-gl'
import { type CSSProperties, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { CATEGORIAS_DE_CLASE, type ClaseDeLugar } from '../../data/puntos.ts'
import { t } from '../../i18n/index.ts'
import { despuesDePintar } from '../../lib/despuesDePintar.ts'
import type { Plaza } from '../../types/domain.ts'
import { cajaDePin, etapaConFiltro } from './colocarPuntos.ts'
import { useEscalaDelPin, vistaDelPin } from './escalaDelMapa.ts'
import { cajaDelMapa } from './internals.ts'
import { estiloDeClase, PinDeLugar, pintarPin } from './PinDeLugar.tsx'
import styles from './PlazaMarkers.module.css'
import {
  altoTotalDe,
  anchoEstimadoDe,
  type Etapa,
  etapaDe,
  medidasDe,
  PIN,
  pasoDe,
  pinesQueCaben,
  posicionDeId,
  saleLaInsignia,
  saleLaInsigniaDe,
  ZOOM_PIN,
  ZOOM_PIN_ZONA,
} from './pinDims.ts'

interface PlazaMarkersProps {
  map: MapLibreMap
  plazas: readonly Plaza[]
  placeCounts: ReadonlyMap<string, number>
  matchCounts: ReadonlyMap<string, number> | null
  selectedPlazaId: string | null
  /** El punto de interés elegido: con uno elegido, todas las zonas pasan a segundo plano. */
  selectedPuntoId: string | null
  hoveredPlazaId: string | null
  onHover: (plazaId: string | null) => void
  onSelect: (plazaId: string) => void
  /** Los puntos de interés: la etiqueta de una zona no los tapa, cede su nombre o sube antes. */
  puntos?: readonly { id: string; lat: number; lng: number }[]
  /** El tipo elegido en el selector. */
  claseFiltrada?: ClaseDeLugar | null
  /** Las cajas que ocupan las zonas tras cada reparto: los puntos de interés se colocan alrededor. */
  onColocado?: (cajas: Rect[]) => void
}

type Mode = 'full' | 'left' | 'compact' | 'dot' | 'hidden'
/** Niveles de elevación de la etiqueta (0 = junto al punto; cada nivel alarga el tallo). */
type Lift = 0 | 1 | 2
interface Placement {
  mode: Mode
  lift: Lift
  /** La etiqueta cuelga por debajo del punto en vez de apoyarse encima. */
  abajo?: boolean
  /** Se dibuja como círculo: la zona quedó fuera del presupuesto de pines de la vista lejana. */
  circulo?: boolean
}
interface Rect {
  left: number
  right: number
  top: number
  bottom: number
}

/** Por debajo de este zoom todas las plazas son un círculo (ver la escalera de `pinDims.ts`). */
export const COMPACT_BELOW_ZOOM = ZOOM_PIN
/** Entre dos marcadores: no se escala, es el aire mínimo de cualquier tamaño. */
const GAP = PIN.holgura

/**
 * Las dos bandas de apilamiento del mapa: todas las líneas por debajo de todas las gotas.
 *
 * Dentro de cada banda se ordena por cercanía (la coordenada Y en pantalla, que no pasa de unos
 * pocos miles) más los empujes de selección. La distancia entre bandas deja sitio de sobra para
 * esa suma sin que una banda alcance a la otra. `ComingSoonMarkers` usa las mismas.
 */
export const CAPA_TALLOS = 0
export const CAPA_ETIQUETAS = 20_000
const EDGE_RESERVED_RIGHT = 64

/** Cuánto se pisan dos sitios, en píxeles cuadrados. Cero si no se tocan. */
const solape = (a: Rect, b: Rect) =>
  Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) *
  Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top))

const overlaps = (a: Rect, b: Rect) =>
  a.left < b.right + GAP &&
  a.right > b.left - GAP &&
  a.top < b.bottom + GAP &&
  a.bottom > b.top - GAP

export function PlazaMarkers({
  map,
  plazas,
  placeCounts,
  matchCounts,
  selectedPlazaId,
  selectedPuntoId,
  hoveredPlazaId,
  onHover,
  onSelect,
  onColocado,
  puntos = [],
  claseFiltrada = null,
}: PlazaMarkersProps) {
  const alColocar = useRef(onColocado)
  alColocar.current = onColocado
  const activePlazas = useMemo(() => plazas.filter((plaza) => plaza.active), [plazas])
  const [elements, setElements] = useState<Map<string, HTMLElement>>(new Map())
  const [stemElements, setStemElements] = useState<Map<string, HTMLElement>>(new Map())
  const [modes, setModes] = useState<ReadonlyMap<string, Placement>>(new Map())
  const [focusedPlazaId, setFocusedPlazaId] = useState<string | null>(null)
  /** La etapa de cada zona: círculo de lejos, pin pequeño sin nombre ni globo, y pin completo. Pasan a completo escalonadas (ver `pinDims.ts`). */
  const [etapas, setEtapas] = useState<ReadonlyMap<string, Etapa>>(new Map())
  /** La escala con la que están pintados los pines ahora: el reparto cuenta con ella, que es la que miden las etiquetas del documento. */
  const escala = useEscalaDelPin(map)
  /** La plaza bajo el cursor, para el orden de capas, sin rehacer la colocación al pasar por encima. */
  const hoveredIdRef = useRef(hoveredPlazaId)
  hoveredIdRef.current = hoveredPlazaId
  const fullWidths = useRef(new Map<string, number>())
  /**
   * Cuántos anchos reales de etiqueta se han aprendido. La pasada extra tras cambiar de modo solo tiene
   * sentido mientras aparezcan anchos nuevos; sin este contador, dos plazas podían turnarse la etiqueta
   * (una cabe con el ancho estimado pero no con el real, la otra al revés) y el mapa se quedaba
   * recolocando marcadores en bucle, que es lo que se veía como animación trabada.
   */
  const widthsVersion = useRef(0)
  const relayout = useRef(() => {})

  /*
   * Dos marcadores por plaza, en el mismo punto: uno lleva el tallo y otro la etiqueta.
   *
   * Es lo que hace cumplir la regla de que la gota manda sobre la línea. MapLibre coloca cada
   * marcador con un `transform`, que crea contexto de apilamiento, así que el tallo y la etiqueta
   * que viven en el mismo marcador no se pueden ordenar por separado: el tallo de una plaza
   * cercana se pintaba encima de la gota de una lejana, y una línea tapando el objeto que señala
   * es exactamente al revés de lo que tiene que pasar.
   *
   * Separados, cada uno cae en su banda (CAPA_TALLOS y CAPA_ETIQUETAS) y dentro de su banda
   * siguen ordenándose por cercanía. El tallo que queda dentro del marcador de la etiqueta no
   * desaparece: se queda de separador, porque es su alto lo que sube la etiqueta sobre el punto,
   * y así el alto no se calcula en dos sitios que luego hay que mantener a la par.
   */
  useEffect(() => {
    const created = new Map<string, HTMLElement>()
    const createdStems = new Map<string, HTMLElement>()
    const markers = activePlazas.flatMap((plaza) => {
      const element = document.createElement('div')
      element.className = styles.anchor ?? ''
      // La banda se pone ya aquí y no solo al repartir: hasta la primera pasada del solucionador,
      // un marcador recién creado se quedaba sin z-index y podía pintarse por debajo de un tallo.
      element.style.zIndex = String(CAPA_ETIQUETAS)
      created.set(plaza.id, element)
      const stem = document.createElement('div')
      stem.className = styles.anchor ?? ''
      stem.style.zIndex = String(CAPA_TALLOS)
      createdStems.set(plaza.id, stem)
      const punto: [number, number] = [plaza.coordinates.lng, plaza.coordinates.lat]
      // El del tallo primero: con la misma z gana el último, y aquí el último tiene que ser la gota.
      return [
        new Marker({ element: stem, anchor: 'bottom', subpixelPositioning: true })
          .setLngLat(punto)
          .addTo(map),
        new Marker({ element, anchor: 'bottom', subpixelPositioning: true })
          .setLngLat(punto)
          .addTo(map),
      ]
    })
    setElements(created)
    setStemElements(createdStems)
    return () => {
      // Los que estaban fuera del documento vuelven antes, para que no quede su hueco.
      for (const element of [...created.values(), ...createdStems.values()])
        pintarPin(element, true)
      for (const marker of markers) marker.remove()
    }
  }, [map, activePlazas])

  // La colocación se recalcula al mover el mapa y también cuando cambian selección o conteos (búsqueda y
  // filtros cambian el ancho de las etiquetas y la prioridad).
  useEffect(() => {
    // Con filtro, una zona que no está en `matchCounts` tiene cero: no vale su total.
    const count = (id: string) =>
      matchCounts ? (matchCounts.get(id) ?? 0) : (placeCounts.get(id) ?? 0)
    const sinResultados = (id: string) =>
      matchCounts !== null && !matchCounts.get(id) && id !== selectedPlazaId
    const priority = [...activePlazas]
      .sort((a, b) => {
        if (a.id === selectedPlazaId) return -1
        if (b.id === selectedPlazaId) return 1
        return count(b.id) - count(a.id)
      })
      .map((plaza) => plaza.id)
    // La zona con más locales pasa a completa primero: su posición es su lugar en la lista, de 0 (la que más tiene) a 1.
    const porLocales = [...activePlazas].sort(
      (a, b) => count(b.id) - count(a.id) || (a.id < b.id ? -1 : 1),
    )
    const posicion = new Map(
      porLocales.map((plaza, i) => [
        plaza.id,
        porLocales.length > 1 ? i / (porLocales.length - 1) : 0,
      ]),
    )
    let frame = 0
    const layout = () => {
      frame = 0
      const zoom = vistaDelPin(map).zoomDeEtapas
      /** Las medidas de este reparto: las de `pinDims.ts` por la escala. */
      const completo = medidasDe('completo', escala)
      const MARKER_HEIGHT = altoTotalDe(completo)
      const PIN_WIDTH = completo.cuerpo
      const LIFT_STEP = pasoDe(completo)
      const sale = saleLaInsignia(escala)
      // Muy lejos son todas círculo; con filtro no, porque las que tienen resultados compiten por los pines que caben.
      const allCompact = !matchCounts && etapaDe(zoom, undefined, ZOOM_PIN_ZONA) === 'circulo'
      /** Las zonas que de lejos pueden ser pin; null cuando no hay presupuesto (ya todas con nombre y globo, o todas círculo). */
      let conPin: Set<string> | null = null
      const etapaDeZona = (id: string) =>
        etapaConFiltro(
          etapaDe(zoom, posicion.get(id), ZOOM_PIN_ZONA),
          matchCounts ? !sinResultados(id) : undefined,
        )
      const container = cajaDelMapa(map)
      // Margen derecho reservado a los controles del mapa; superior e inferior, a la barra de búsqueda y
      // filtros y a la hoja (el padding del mapa): una etiqueta tapada no se puede pulsar ni leer. Con el
      // zoom mínimo (móvil en horizontal) no todas las plazas caben entre ambas.
      const { top = 0, bottom = 0 } = map.getPadding()
      const topBar = container.top + top
      const bottomBar = container.bottom - bottom
      const insideView = (rect: Rect) =>
        rect.left >= container.left + 8 &&
        rect.right <= container.right - EDGE_RESERVED_RIGHT &&
        rect.top >= topBar &&
        rect.bottom <= bottomBar
      /** Dentro del mapa de verdad, sin descontar lo que tapan las barras y la hoja: es lo que se ve en pantalla. */
      const enPantalla = (rect: Rect) =>
        rect.left >= container.left + 8 &&
        rect.right <= container.right - EDGE_RESERVED_RIGHT &&
        rect.top >= container.top &&
        rect.bottom <= container.bottom
      const placed = new Map<string, Rect>()
      /** Plazas reducidas a un punto: un punto puede rozar una etiqueta, pero no a otro punto. */
      const dots = new Set<string>()
      // Puntos colocados sin hueco limpio: van por delante para poder pulsarse.
      const forzados = new Set<string>()
      const next = new Map<string, Placement>()
      /*
       * Los puntos de interés con su pin sin nombre: la etiqueta de una zona no se pone encima. Si la tapara, el punto se
       * escondía (a media distancia no hay círculo al que bajar); así la zona cede su nombre o sube de nivel, que es lo que
       * se ve con las alturas. Un punto que de lejos es círculo no cuenta: ahí el círculo es el que cede.
       */
      const obstaculos: Rect[] = puntos.flatMap((punto) => {
        // Con filtro, un punto sin resultados no le quita el nombre a nadie.
        if (matchCounts && !matchCounts.get(punto.id)) return []
        const etapa = etapaConFiltro(
          etapaDe(zoom, posicionDeId(punto.id)),
          matchCounts ? true : undefined,
        )
        if (etapa === 'circulo') return []
        const { x, y } = map.project([punto.lng, punto.lat])
        return [cajaDePin(container.left + x, container.top + y, etapa, escala)]
      })
      const collides = (rect: Rect, onlyDots = false) =>
        (!onlyDots && obstaculos.some((otro) => overlaps(rect, otro))) ||
        [...placed].some(([id, other]) => (!onlyDots || dots.has(id)) && overlaps(rect, other))
      /*
       * Un sitio está libre si cabe en la vista y no pisa a nadie. También el punto, que antes solo
       * se comparaba contra otros puntos.
       *
       * Esa excepción tenía un costo que se vio al crecer la barra de filtros: un punto podía quedar
       * bajo la insignia de la vecina y entonces no se podía pulsar, aunque se viera. Pero quitarla a
       * secas rompe algo más importante, que `map.spec.ts` fija: **todas las plazas activas tienen
       * que estar representadas en la vista inicial**.
       *
       * Así que se cumplen las dos: el punto prefiere un sitio limpio y, si no hay ninguno, se coloca
       * igual (`forzados`) y se dibuja por encima. Antes de eso, eso sí, la etiqueta que estorba cede
       * su nombre: ver `cedeElNombre` más abajo.
       */
      const free =
        (_kind: 'named' | 'compact' | 'dot') =>
        ([, rect]: [Placement, Rect]) =>
          insideView(rect) && !collides(rect)

      // Posibles colocaciones de cada marcador, según su punto en pantalla y el ancho de su etiqueta.
      const options = new Map<
        string,
        (kind: 'named' | 'compact' | 'dot', lift: Lift) => [Placement, Rect][]
      >()
      const anchors = new Map<string, { x: number; y: number }>()
      for (const id of priority) {
        const element = elements.get(id)
        const button = element?.firstElementChild as HTMLElement | null | undefined
        const plaza = activePlazas.find((otra) => otra.id === id)
        if (!element || !button || !plaza) continue
        const label = button.firstElementChild as HTMLElement | null
        const currentMode = button.dataset.mode
        if (
          label &&
          currentMode !== 'compact' &&
          currentMode !== 'dot' &&
          currentMode !== 'hidden' &&
          // Ya medida, en movimiento no se vuelve a preguntar: su ancho no cambia y leerlo obliga a maquetar.
          (!map.isMoving() || !fullWidths.current.get(id))
        ) {
          const width = label.offsetWidth
          // Se guarda sin escala (la etiqueta se mide con la que tiene ahora) y con una tolerancia, para que el redondeo no cuente como ancho nuevo.
          const sinEscala = width / escala
          if (
            Math.abs((fullWidths.current.get(id) ?? Number.NEGATIVE_INFINITY) - sinEscala) > 0.5
          ) {
            fullWidths.current.set(id, sinEscala)
            widthsVersion.current += 1
          }
        }
        // El punto de la zona en la ventana se calcula, no se lee del marcador: leerlo obliga a maquetar en cada cuadro.
        const punto = map.project([plaza.coordinates.lng, plaza.coordinates.lat])
        const anchorX = container.left + punto.x
        // Sin nombre (pin y punto) cuenta lo que mide su etapa; con nombre, siempre el completo.
        const sinNombre = medidasDe(etapaDeZona(id), escala)
        const saleSinNombre = saleLaInsigniaDe(etapaDeZona(id), escala)
        // Vale igual para el que cuelga hacia abajo: es el punto, no el borde del contenedor.
        const anchorY = container.top + punto.y
        anchors.set(id, { x: anchorX, y: anchorY })
        const width = (fullWidths.current.get(id) ?? anchoEstimadoDe(plaza.name)) * escala
        // El globo del número se sale del cuerpo por la derecha y por arriba: cuenta en el sitio que ocupa el marcador.
        const rect = (left: number, right: number, lift: Lift): Rect => ({
          left,
          right: right + sale.derecha,
          top: anchorY - MARKER_HEIGHT - lift * LIFT_STEP - sale.arriba,
          bottom: anchorY - lift * LIFT_STEP,
        })
        const abajoRect = (left: number, right: number, lift: Lift): Rect => ({
          left,
          right: right + sale.derecha,
          top: anchorY + lift * LIFT_STEP,
          bottom: anchorY + MARKER_HEIGHT + lift * LIFT_STEP,
        })
        // El pin sin nombre, con las medidas de su etapa (en la intermedia es el pequeño, sin globo).
        const rectSinNombre = (left: number, right: number, lift: Lift): Rect => ({
          left,
          right: right + saleSinNombre.derecha,
          top: anchorY - altoTotalDe(sinNombre) - lift * pasoDe(sinNombre) - saleSinNombre.arriba,
          bottom: anchorY - lift * pasoDe(sinNombre),
        })
        // De lejos el marcador es un círculo centrado en el punto, dentro de su área de toque, y no hay elevación.
        const circuloRect = (): Rect => ({
          left: anchorX - completo.toque / 2,
          right: anchorX + completo.toque / 2,
          top: anchorY - completo.toque / 2,
          bottom: anchorY + completo.toque / 2,
        })
        /*
         * Hacia qué lado conviene sacar la cinta.
         *
         * Con la gota anclada, una etiqueta ya no se reparte a los dos lados del punto: ocupa entero
         * uno de ellos. Y el solucionador es glotón, así que el primero que pide sitio se queda con
         * él: si todos piden hacia la derecha, el de más a la izquierda tapa a sus cuatro vecinos y
         * ellos acaban de punto, aunque del otro lado hubiera sitio de sobra para todos.
         *
         * Por eso cada marcador prueba primero el lado donde tiene menos vecinos cerca, contando solo
         * los que están al alcance de su cinta y a una altura parecida. No garantiza el reparto
         * óptimo (eso ya no es un problema de colocar etiquetas, es de empaquetado), pero quita el
         * caso que se daba siempre: una fila de plazas vecinas estorbándose todas en la misma
         * dirección.
         */
        const ordenarPorHueco = (
          propio: string,
          x: number,
          y: number,
          opciones: [Placement, Rect][],
        ): [Placement, Rect][] => {
          let haciaLaDerecha = 0
          for (const [otro, punto] of anchors) {
            if (otro === propio) continue
            if (Math.abs(punto.y - y) > LIFT_STEP) continue
            if (Math.abs(punto.x - x) > width) continue
            haciaLaDerecha += punto.x > x ? 1 : -1
          }
          return haciaLaDerecha > 0 ? [...opciones].reverse() : opciones
        }

        options.set(id, (kind, lift) =>
          kind === 'dot'
            ? [
                /*
                 * El punto ocupa exactamente lo mismo que la gota plegada, porque es la gota plegada.
                 *
                 * Antes era un círculo de 12 px centrado sobre el punto de la plaza, y por eso tenía
                 * su propia caja, más pequeña y corrida hacia abajo. Con la gota eso dejó de ser
                 * cierto: una gota girada 45 grados pinta 41 px de alto, su caja medía 34 y además
                 * bajaba 17, así que el solucionador la creía 14 px más arriba de donde estaba y dos
                 * marcadores podían solaparse sin que él lo supiera. El de encima se quedaba con las
                 * pulsaciones del de debajo.
                 *
                 * Lo que distingue al punto ya no es su forma ni su sitio: es que puede colocarse sin
                 * hueco limpio cuando no queda otra.
                 */
                allCompact || (conPin !== null && !conPin.has(id))
                  ? [{ mode: 'dot', lift: 0, circulo: true }, circuloRect()]
                  : [
                      { mode: 'dot', lift },
                      rectSinNombre(
                        anchorX - sinNombre.cuerpo / 2,
                        anchorX + sinNombre.cuerpo / 2,
                        lift,
                      ),
                    ],
              ]
            : kind === 'compact'
              ? [
                  allCompact
                    ? [{ mode: 'compact', lift: 0 }, circuloRect()]
                    : [
                        { mode: 'compact', lift },
                        rectSinNombre(
                          anchorX - sinNombre.cuerpo / 2,
                          anchorX + sinNombre.cuerpo / 2,
                          lift,
                        ),
                      ],
                ]
              : [
                  ...ordenarPorHueco(id, anchorX, anchorY, [
                    // La gota se queda sobre el punto en los dos: lo que cambia es hacia dónde sale la cinta.
                    [
                      { mode: 'full', lift },
                      rect(anchorX - PIN_WIDTH / 2, anchorX - PIN_WIDTH / 2 + width, lift),
                    ],
                    [
                      { mode: 'left', lift },
                      rect(anchorX + PIN_WIDTH / 2 - width, anchorX + PIN_WIDTH / 2, lift),
                    ],
                  ]),
                  /*
                   * Y si arriba no cabe, la etiqueta cuelga por debajo del punto.
                   *
                   * Con la gota anclada la etiqueta ocupa entero uno de los dos lados, así que donde
                   * hay plazas vecinas se quitan sitio unas a otras y acaban sin nombre. Colgar
                   * hacia abajo abre una banda que antes no se usaba, y el tallo sigue diciendo a
                   * qué punto pertenece: lo único que cambia es de qué lado del punto nace.
                   *
                   * Va después de las dos de arriba a propósito: una etiqueta encima del punto es la
                   * convención de cualquier mapa, y esto es el plan B.
                   */
                  ...ordenarPorHueco(id, anchorX, anchorY, [
                    [
                      { mode: 'full', lift, abajo: true },
                      abajoRect(anchorX - PIN_WIDTH / 2, anchorX - PIN_WIDTH / 2 + width, lift),
                    ],
                    [
                      { mode: 'left', lift, abajo: true },
                      abajoRect(anchorX + PIN_WIDTH / 2 - width, anchorX + PIN_WIDTH / 2, lift),
                    ],
                  ]),
                ],
        )
      }

      // Pasadas de mayor a menor calidad: que todas las plazas se vean pesa más que mostrar el nombre,
      // y ambas cosas más que mantener la etiqueta junto al punto. La última deja un punto pulsable:
      // ninguna plaza desaparece del mapa por falta de sitio.
      const passes: ['named' | 'compact' | 'dot', Lift[]][] = [
        ['named', [0]],
        ['compact', [0]],
        ['named', [1]],
        ['compact', [1, 2]],
        ['dot', [0, 1, 2]],
      ]
      // De lejos (pin pequeño, sin nombre) solo caben los pines del presupuesto: el resto queda como círculo, siempre a la vista.
      if (!allCompact && priority.some((id) => etapaDeZona(id) !== 'completo')) {
        const area =
          (container.right - EDGE_RESERVED_RIGHT - (container.left + 8)) * (bottomBar - topBar)
        const areaDeUnPin = PIN_WIDTH * 1.25 * (completo.cuerpo + completo.pico)
        // Solo cuentan las zonas cuyo pin cabe entero en la vista: si las más grandes salieron de pantalla o quedan a medias en el borde, no
        // gastan los pines de las demás.
        const aLaVista = priority.filter((id) => {
          const ancla = anchors.get(id)
          return (
            !sinResultados(id) &&
            ancla !== undefined &&
            ancla.x - PIN_WIDTH / 2 >= container.left + 8 &&
            ancla.x + PIN_WIDTH / 2 <= container.right - EDGE_RESERVED_RIGHT &&
            ancla.y - MARKER_HEIGHT >= topBar &&
            ancla.y <= bottomBar
          )
        })
        conPin = new Set(aLaVista.slice(0, pinesQueCaben(area, areaDeUnPin)))
        if (selectedPlazaId) conPin.add(selectedPlazaId)
      }
      // Primero se coloca entero lo que tiene resultados; el resto se acomoda en lo que queda. Sin filtro, todo es lo primero.
      const turnos = [priority.filter((id) => !sinResultados(id)), priority.filter(sinResultados)]
      for (const [grupo, kind, lifts] of turnos.flatMap((grupo) =>
        passes.map(([kind, lifts]) => [grupo, kind, lifts] as const),
      )) {
        for (const id of grupo) {
          const optionsFor = options.get(id)
          if (!optionsFor || next.has(id)) continue
          if (kind === 'compact' && conPin && !conPin.has(id) && etapaDeZona(id) !== 'completo')
            continue
          const selected = id === selectedPlazaId
          // La plaza seleccionada siempre lleva su nombre; las demás, solo con zoom suficiente.
          const llevaNombre = etapaDeZona(id) === 'completo' && !sinResultados(id)
          if (kind === 'named' ? !llevaNombre && !selected : selected) continue
          // Un punto tapado por la hoja no se señala con una etiqueta elevada: se agrupa con una visible.
          const covered = (anchors.get(id)?.y ?? 0) > bottomBar
          const fitting = covered
            ? undefined
            : lifts.flatMap((lift) => optionsFor(kind, lift)).find(free(kind))
          if (fitting) {
            next.set(id, fitting[0])
            placed.set(id, fitting[1])
            if (kind === 'dot') dots.add(id)
          } else if (kind === 'dot' && !covered) {
            /*
             * Última pasada y sin hueco limpio. Antes de meter el punto encima de lo que haya, las
             * etiquetas que estorban ceden su nombre y se quedan en gota sola.
             *
             * Esto no es una preferencia estética, es la prioridad que ya estaba escrita arriba: que
             * todas las plazas se vean pesa más que mostrar el nombre. Y desde que la cinta sale
             * entera hacia un lado, un punto colocado encima ya no roza una esquina de la etiqueta:
             * puede caerle en mitad del cuerpo y robarle las pulsaciones, así que ahí no se ven las
             * dos, se ve una. Cediendo el nombre se ven las dos y las dos se pueden pulsar.
             */
            const estorbo = optionsFor('dot', 0)[0] as [Placement, Rect]
            // Una zona sin resultados no le quita el nombre a nadie.
            for (const [otro, suRect] of sinResultados(id) ? [] : [...placed]) {
              const suyo = next.get(otro)
              if (!suyo || (suyo.mode !== 'full' && suyo.mode !== 'left')) continue
              if (!overlaps(estorbo[1], suRect)) continue
              const encogido = options.get(otro)?.('compact', suyo.lift)[0]
              if (!encogido) continue
              next.set(otro, encogido[0])
              placed.set(otro, encogido[1])
            }
            // Con el sitio liberado casi siempre hay hueco limpio; si no, entra igual y por delante.
            const limpio = optionsFor('dot', 0).find(free('dot'))
            /*
             * Y si ni así: el nivel que menos pise, no siempre el de abajo.
             *
             * Forzar todas las gotas al nivel 0 las amontonaba unas sobre otras en el único rincón
             * donde esto pasa, y entonces la de encima se queda con las pulsaciones de las de debajo.
             * Repartiéndolas por niveles el montón se deshace: cada una sube hasta donde estorba
             * menos, y el tallo sigue diciendo a qué punto pertenece.
             */
            const niveles = ([0, 1, 2] as Lift[]).map(
              (nivel) => optionsFor('dot', nivel)[0] as [Placement, Rect],
            )
            const menosPisada = (opciones: [Placement, Rect][]) =>
              opciones
                .map(
                  (opcion) =>
                    [
                      opcion,
                      [...placed].reduce((suma, [, otra]) => suma + solape(opcion[1], otra), 0),
                    ] as const,
                )
                .sort((a, b) => a[1] - b[1])[0]?.[0]
            // Primero lo que cabe donde no tapan las barras ni la hoja; si no hay nada, lo que al menos se ve en pantalla.
            const apilado =
              menosPisada(niveles.filter(([, caja]) => insideView(caja))) ??
              menosPisada(niveles.filter(([, caja]) => enPantalla(caja)))
            /*
             * Y si no cabe ni apilada dentro del mapa, se oculta: forzarla fuera de la pantalla la dejaba con
             * foco de teclado sin que nadie la viera (y sin que el mapa se moviera hasta ella). Al acercarse
             * vuelve a haber sitio, y la que tiene el foco nunca se oculta (ver `focusedPlazaId` abajo).
             */
            const colocada = limpio ?? apilado
            if (colocada) {
              const [placement, rect] = colocada
              next.set(id, placement)
              placed.set(id, rect)
              dots.add(id)
              if (!limpio && !sinResultados(id)) forzados.add(id)
            }
          } else if (selected) {
            // Va primera: solo no cabe fuera de la vista; se coloca igualmente.
            const [placement, rect] = optionsFor('named', 0)[0] as [Placement, Rect]
            next.set(id, placement)
            placed.set(id, rect)
          }
        }
      }

      // Sin superponer botones (cada uno conserva su área táctil): lo que no cabe se oculta y se agrupa.
      for (const id of priority) {
        if (options.has(id) && !next.has(id)) next.set(id, { mode: 'hidden', lift: 0 })
      }

      // Quien está más abajo en pantalla está más cerca del observador: va por encima. Sin esto el tallo
      // de una plaza lejana podía cruzar por encima de la etiqueta de una plaza que tiene delante.
      // La cercanía ordena dentro de cada banda; entre bandas manda siempre la gota sobre la línea.
      for (const [id, anchor] of anchors) {
        const element = elements.get(id)
        if (!element) continue
        const front = id === selectedPlazaId || id === hoveredIdRef.current
        const abajo = next.get(id)?.abajo === true
        const cercania = Math.round(anchor.y)
        if (abajo) element.dataset.abajo = 'true'
        else delete element.dataset.abajo
        element.style.zIndex = String(
          CAPA_ETIQUETAS + cercania + (forzados.has(id) ? 5_000 : 0) + (front ? 10_000 : 0),
        )
        const stem = stemElements.get(id)
        if (!stem) continue
        if (abajo) stem.dataset.abajo = 'true'
        else delete stem.dataset.abajo
        stem.style.zIndex = String(CAPA_TALLOS + cercania)
      }

      // Con filtros, una zona sin resultados solo está atenuada: no le quita el sitio a un punto que sí los tiene.
      alColocar.current?.(
        [...placed]
          .filter(([id]) => !matchCounts || matchCounts.get(id) || id === selectedPlazaId)
          .map(([, caja]) => caja),
      )

      const siguientesEtapas = new Map(priority.map((id) => [id, etapaDeZona(id)]))
      setEtapas((antes) =>
        antes.size === siguientesEtapas.size &&
        [...siguientesEtapas].every(([id, etapa]) => antes.get(id) === etapa)
          ? antes
          : siguientesEtapas,
      )
      setModes((previous) =>
        previous.size === next.size &&
        [...next].every(([id, placement]) => {
          const before = previous.get(id)
          return (
            before?.mode === placement.mode &&
            before.lift === placement.lift &&
            before.circulo === placement.circulo
          )
        })
          ? previous
          : next,
      )
    }
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(layout)
    }
    const cancelar = despuesDePintar(schedule)
    relayout.current = schedule
    map.on('move', schedule)
    map.on('resize', schedule)
    return () => {
      cancelar()
      relayout.current = () => {}
      map.off('move', schedule)
      map.off('resize', schedule)
      if (frame) cancelAnimationFrame(frame)
    }
  }, [
    map,
    elements,
    stemElements,
    selectedPlazaId,
    activePlazas,
    matchCounts,
    placeCounts,
    puntos,
    escala,
  ])

  // Tras un render que cambia modos, las etiquetas con nombre ya se pueden medir: otra pasada sustituye los
  // anchos estimados por los reales. Solo se repite mientras se aprendan anchos nuevos; en cuanto la pasada
  // no descubre ninguno, se para (si no, dos plazas pueden turnarse la etiqueta indefinidamente).
  const relayoutedAt = useRef(-1)
  // biome-ignore lint/correctness/useExhaustiveDependencies: se reacciona a cada cambio de modos.
  useEffect(() => {
    if (relayoutedAt.current === widthsVersion.current) return
    relayoutedAt.current = widthsVersion.current
    relayout.current()
  }, [modes])

  // Una zona oculta, o un tallo sin alto, sale del documento. Se mira lo que acaba de quedar escrito, después de cada render.
  useLayoutEffect(() => {
    for (const contenedor of [...elements.values(), ...stemElements.values()]) {
      const pieza = contenedor.firstElementChild as HTMLElement | null
      const vacia =
        pieza?.dataset.mode === 'hidden' ||
        (pieza?.tagName === 'SPAN' && pieza.dataset.lift === '0')
      pintarPin(contenedor, !vacia)
    }
  })

  return (
    <>
      {activePlazas.map((plaza) => {
        const element = elements.get(plaza.id)
        if (!element) return null
        const total = placeCounts.get(plaza.id) ?? 0
        const count = matchCounts?.get(plaza.id) ?? (matchCounts ? 0 : total)
        // Atenuada por cualquier filtro: sin resultados, o hay otra zona o un punto elegido y esta queda de fondo.
        const dimmed =
          (matchCounts !== null && count === 0) ||
          selectedPuntoId !== null ||
          (selectedPlazaId !== null && plaza.id !== selectedPlazaId)
        const selected = plaza.id === selectedPlazaId
        const state = selected
          ? 'selected'
          : plaza.id === hoveredPlazaId
            ? 'hover'
            : dimmed
              ? 'dimmed'
              : 'idle'
        const placement = modes.get(plaza.id)
        const layoutMode = placement?.mode
        // El marcador con foco de teclado nunca se oculta: lo perdería (p. ej. al devolverlo tras cerrar el
        // panel mientras la cámara se mueve) y el lector de pantalla quedaría sin contexto.
        const mode: Mode =
          selected && (layoutMode === 'compact' || layoutMode === 'hidden' || !layoutMode)
            ? 'full'
            : layoutMode === 'hidden' && plaza.id === focusedPlazaId
              ? 'dot'
              : (layoutMode ?? 'compact')
        const lift = mode === 'hidden' ? 0 : (placement?.lift ?? 0)
        const sinNombre = mode === 'compact' || mode === 'dot'
        const etapa = placement?.circulo ? 'circulo' : (etapas.get(plaza.id) ?? 'completo')
        const circulo = etapa === 'circulo' && sinNombre
        // Con nombre es siempre el completo; sin él, el de su etapa.
        const etapaDelMarcador: Etapa = sinNombre ? etapa : 'completo'
        // Con Súper o Bancos, la zona que guarda un resultado sin pin propio se pinta de ese tipo: ahí hay uno.
        const claseDelPin =
          claseFiltrada && CATEGORIAS_DE_CLASE[claseFiltrada] && matchCounts?.get(plaza.id)
            ? claseFiltrada
            : plaza.clase
        const toneStyle = estiloDeClase(claseDelPin, etapaDelMarcador, escala) as CSSProperties
        const etiqueta = createPortal(
          <>
            <button
              type="button"
              className={styles.marker}
              style={toneStyle}
              data-state={state}
              data-mode={mode}
              data-lift={lift}
              data-lejos={circulo || undefined}
              tabIndex={mode === 'hidden' ? -1 : 0}
              aria-hidden={mode === 'hidden' ? true : undefined}
              aria-pressed={selected}
              aria-label={t('plaza.select', {
                name: plaza.name,
                clase: t(`clase.${plaza.clase}`),
                places: t('places.count', { count }),
              })}
              onMouseEnter={() => onHover(plaza.id)}
              onMouseLeave={() => onHover(null)}
              onFocus={() => {
                setFocusedPlazaId(plaza.id)
                onHover(plaza.id)
              }}
              onBlur={() => {
                setFocusedPlazaId(null)
                onHover(null)
              }}
              onClick={() => onSelect(plaza.id)}
            >
              <span className={styles.label}>
                <PinDeLugar
                  clase={claseDelPin}
                  nombre={mode === 'full' || mode === 'left' ? plaza.name : undefined}
                  lado={mode === 'left' ? 'izquierda' : 'derecha'}
                  numero={count || undefined}
                  circulo={circulo}
                  etapa={etapaDelMarcador}
                  escala={escala}
                />
              </span>
            </button>
            {/*
             * El tallo va fuera del botón: el área pulsable es solo la etiqueta.
             *
             * Este de aquí no se pinta, solo ocupa: es su alto el que sube la etiqueta sobre el
             * punto. El que se ve vive en el marcador de al lado, en la capa de los tallos, y
             * comparte clase y `data-lift` con este para que los dos midan igual siempre.
             */}
            <span
              className={styles.stem}
              data-lift={lift}
              data-fantasma="true"
              aria-hidden="true"
            />
          </>,
          element,
          plaza.id,
        )
        const tallo = stemElements.get(plaza.id)
        return tallo
          ? [
              etiqueta,
              createPortal(
                <span
                  className={styles.stem}
                  style={toneStyle}
                  data-state={state}
                  data-lift={lift}
                  data-mode={mode}
                  aria-hidden="true"
                />,
                tallo,
                `${plaza.id}-tallo`,
              ),
            ]
          : etiqueta
      })}
    </>
  )
}
