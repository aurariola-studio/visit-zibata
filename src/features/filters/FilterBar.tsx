/** FilterBar: categorías, zona y las dos condiciones, cada familia con su propia forma. */
import { ChevronDown, Clock, Heart } from 'lucide-react'
import {
  type CSSProperties,
  Fragment,
  type KeyboardEvent,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react'
import { createPortal } from 'react-dom'
import { CategoryIcon } from '../../components/icons/CategoryIcon.tsx'
import { GROSOR } from '../../components/icons/grosor.ts'
import { COLOR_DE_CLASE, claseVars, ICONO_DE_CLASE } from '../../config/palette.ts'
import { CLASES_FILTRABLES, type ClaseDeLugar, type ClaseFiltrable } from '../../data/puntos.ts'
import { localized, t } from '../../i18n/index.ts'
import type { Category, Plaza, Sector } from '../../types/domain.ts'
import { CategoryChips } from '../plazas/CategoryChips.tsx'
import styles from './FilterBar.module.css'

/**
 * El embudo tachado de "quitar filtros", dibujado aquí porque no existe en el juego de iconos.
 *
 * El lado derecho del embudo se corta a media altura en vez de bajar hasta la boca: así el redondel
 * de la cruz ocupa ese hueco en lugar de montarse encima, y el conjunto se lee como un dibujo y no
 * como dos iconos pegados. Va a 19 px y no a los 15 del resto: son tres figuras y la más pequeña es
 * una cuarta parte del total, así que a 15 el redondel se cierra y la cruz queda en una mancha.
 */
function QuitarFiltros() {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      focusable="false"
      fill="none"
      stroke="currentColor"
      strokeWidth={GROSOR}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M2.9 3h18.2l-7.3 10.9" />
      <path d="M2.9 3 10 13.9v6.4l2.3 1.2" />
      <circle cx="17.3" cy="18.7" r="4" />
      <path d="m15.8 17.2 3 3M18.8 17.2l-3 3" />
    </svg>
  )
}

/** Lo que se puede elegir en el selector de lugares: de cada elección sale un único cambio de estado. */
export type EleccionDeLugar =
  | { tipo: 'todo' }
  | { tipo: 'zona'; id: string }
  | { tipo: 'punto'; placeId: string }
  | { tipo: 'clase'; clase: ClaseFiltrable }
  | { tipo: 'categoria'; id: string }

/** Un punto de interés para el selector: su negocio es lo que se abre. */
export interface PuntoDeLista {
  id: string
  placeId: string
  name: string
  clase: ClaseDeLugar
}

/** Una categoría de comercio, con el color de la clase que lleva. */
export interface ComercioDeLista {
  id: string
  label: string
  clase: ClaseDeLugar
}

/** Cada opción de la lista, con el encabezado de su grupo cuando es la primera del grupo. */
interface Opcion {
  clave: string
  nombre: string
  encabezado?: string
  eleccion: EleccionDeLugar
  clase: ClaseDeLugar | null
  elegida: boolean
}

interface FilterBarProps {
  /** Vacío cuando hay un solo sector con lugares: entonces no se dibuja la fila. */
  sectors?: readonly Sector[]
  sectorCounts?: ReadonlyMap<string, number>
  activeSectorId?: string | null
  onSectorChange?: (sectorId: string | null) => void
  sectorHref?: (sectorId: string | null) => string
  categories: readonly Category[]
  categoryCounts: ReadonlyMap<string, number>
  totalCount: number
  activeCategoryId: string | null
  onCategoryChange: (categoryId: string | null) => void
  categoryHref: (categoryId: string | null) => string
  plazas: readonly Plaza[]
  puntos: readonly PuntoDeLista[]
  selectedPlazaId: string | null
  selectedPuntoId: string | null
  activeClaseId: ClaseFiltrable | null
  onElegir: (eleccion: EleccionDeLugar) => void
  favoritesCount: number
  favoritesOnly: boolean
  onToggleFavorites: () => void
  /** Cuántos están abiertos en este momento, con los demás filtros ya aplicados. */
  openNowCount: number
  openNowOnly: boolean
  onToggleOpenNow: () => void
  filtersActive: boolean
  onClear: () => void
}

export function FilterBar({
  sectors = [],
  sectorCounts,
  activeSectorId = null,
  onSectorChange,
  sectorHref,
  categories,
  categoryCounts,
  totalCount,
  activeCategoryId,
  onCategoryChange,
  categoryHref,
  plazas,
  puntos,
  selectedPlazaId,
  selectedPuntoId,
  activeClaseId,
  onElegir,
  favoritesCount,
  favoritesOnly,
  onToggleFavorites,
  openNowCount,
  openNowOnly,
  onToggleOpenNow,
  filtersActive,
  onClear,
}: FilterBarProps) {
  const listaId = useId()
  const botonRef = useRef<HTMLButtonElement>(null)
  const listaRef = useRef<HTMLDivElement>(null)
  const cajaRef = useRef<HTMLDivElement>(null)
  const [abierto, setAbierto] = useState(false)
  const [posicion, setPosicion] = useState({
    top: 0,
    left: 0,
    width: 0,
    arriba: false,
    bottom: 0,
    maxAlto: 0,
  })
  const [activo, setActivo] = useState(0)
  const tecladoRef = useRef(false)
  const hasSelection = filtersActive || selectedPlazaId !== null || selectedPuntoId !== null

  /*
   * La lista la dibuja la app y no el navegador.
   *
   * El desplegable nativo se ancla a la caja del `select`, que empieza después del alfiler y no mide
   * lo mismo que el texto: abría corrido a la derecha, se redimensionaba al aparecer y solo
   * respondía a los clics sobre su propio texto. Con una lista propia, el botón es toda la cápsula y
   * el ancho lo decide el CSS.
   *
   * Es una lista plana de opciones, con un encabezado delante de la primera de cada grupo: los
   * encabezados no son opciones (el teclado los salta y el lector los anuncia aparte), pero las
   * opciones siguen numeradas seguidas, que es lo que usa `aria-activedescendant`.
   */
  const opciones = useMemo(() => {
    const lista: Opcion[] = [
      {
        clave: 'todo',
        nombre: t('filters.allPlazas'),
        eleccion: { tipo: 'todo' },
        clase: null,
        elegida: selectedPlazaId === null && selectedPuntoId === null && activeClaseId === null,
      },
    ]
    // Solo los tipos de lugar (2026-12-09): con cada zona, cada punto y cada comercio eran 26 filas y había que desplazarse.
    for (const clase of CLASES_FILTRABLES) {
      if (
        !plazas.some((plaza) => plaza.clase === clase) &&
        !puntos.some((punto) => punto.clase === clase)
      )
        continue
      lista.push({
        clave: `clase-${clase}`,
        nombre: t(`filters.grupo.${clase}`),
        eleccion: { tipo: 'clase', clase },
        clase,
        elegida: activeClaseId === clase && selectedPlazaId === null && selectedPuntoId === null,
      })
    }
    return lista
  }, [plazas, puntos, selectedPlazaId, selectedPuntoId, activeClaseId])
  const indiceElegido = Math.max(
    0,
    opciones.findIndex((opcion) => opcion.elegida),
  )
  const opcionElegida = opciones[indiceElegido]
  // Una zona o un punto elegidos en el mapa no están en la lista (solo hay tipos): la cápsula lleva su nombre y el color de su clase.
  const elegidoAparte =
    selectedPuntoId !== null
      ? puntos.find((punto) => punto.id === selectedPuntoId)
      : selectedPlazaId !== null
        ? plazas.find((plaza) => plaza.id === selectedPlazaId)
        : undefined
  const etiquetaZona = elegidoAparte?.name ?? opcionElegida?.nombre ?? t('filters.allPlazas')
  // El alfiler de la cápsula lleva el color de la clase de lo elegido; con todo Zibatá no lleva ninguno.
  const claseMostrada = elegidoAparte?.clase ?? opcionElegida?.clase ?? null
  const tonoDeZona = claseMostrada ? COLOR_DE_CLASE[claseMostrada] : null
  const hayEleccion = elegidoAparte !== undefined || opcionElegida?.eleccion.tipo !== 'todo'

  const abrir = (): void => {
    const caja = botonRef.current?.getBoundingClientRect()
    if (caja) {
      setPosicion({
        top: caja.bottom + 6,
        left: caja.left,
        width: caja.width,
        // Hacia arriba si no cabe debajo: con la hoja abierta, la mitad de la pantalla está ocupada.
        arriba: caja.bottom + 6 + 320 > window.innerHeight,
        // Abriendo hacia arriba, el borde inferior va 6 px sobre el botón y el alto lo fija el
        // espacio que queda hasta el borde superior. Sin esto, la lista nacía bajo la pantalla.
        bottom: window.innerHeight - caja.top + 6,
        maxAlto: Math.max(0, caja.top - 14),
      })
    }
    setActivo(indiceElegido)
    setAbierto(true)
  }
  const cerrar = (): void => {
    setAbierto(false)
    botonRef.current?.focus()
  }
  const elegir = (indice: number): void => {
    const opcion = opciones[indice]
    if (opcion) onElegir(opcion.eleccion)
    setAbierto(false)
    botonRef.current?.focus()
  }

  // Un clic fuera cierra la lista; el foco no se mueve porque no lo tenía.
  useEffect(() => {
    if (!abierto) return
    const fuera = (event: PointerEvent): void => {
      const destino = event.target as Node
      // La lista vive fuera de la cápsula (en un portal) para poder dibujarse sobre la hoja.
      if (!cajaRef.current?.contains(destino) && !listaRef.current?.contains(destino)) {
        setAbierto(false)
      }
    }
    document.addEventListener('pointerdown', fuera)
    return () => document.removeEventListener('pointerdown', fuera)
  }, [abierto])

  // Al abrir, el foco pasa a la lista y la opción elegida queda a la vista sin mover la página.
  useEffect(() => {
    if (!abierto) return
    const lista = listaRef.current
    if (!lista) return
    lista.focus({ preventScroll: true })
    const opcion = document.getElementById(`${listaId}-${activo}`)
    if (opcion instanceof HTMLElement) {
      // En jsdom no existe; en el navegador deja la opción elegida a la vista dentro de la lista.
      if (typeof opcion.scrollIntoView === 'function') {
        opcion.scrollIntoView({ block: 'nearest', inline: 'nearest' })
      }
    }
  }, [abierto, activo, listaId])

  /*
   * El aro de foco se pinta solo si el último gesto fue el teclado. Sin esto, el foco que devuelve la
   * lista al cerrarse enciende el aro del sistema aunque se haya usado el ratón, y la cápsula se
   * queda con un filete que las demás no llevan.
   */
  useEffect(() => {
    const tecla = (): void => {
      tecladoRef.current = true
    }
    const puntero = (): void => {
      tecladoRef.current = false
    }
    window.addEventListener('keydown', tecla, true)
    window.addEventListener('pointerdown', puntero, true)
    return () => {
      window.removeEventListener('keydown', tecla, true)
      window.removeEventListener('pointerdown', puntero, true)
    }
  }, [])

  const alEnfocar = (): void => {
    if (tecladoRef.current) botonRef.current?.setAttribute('data-teclado', 'si')
    else botonRef.current?.removeAttribute('data-teclado')
  }

  const alTeclearBoton = (event: KeyboardEvent<HTMLButtonElement>): void => {
    if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(event.key)) {
      event.preventDefault()
      abrir()
    }
  }

  const alTeclearLista = (event: KeyboardEvent<HTMLDivElement>): void => {
    const total = opciones.length
    if (event.key === 'Escape') {
      event.preventDefault()
      cerrar()
      return
    }
    if (event.key === 'Tab') {
      setAbierto(false)
      return
    }
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      const paso = event.key === 'ArrowDown' ? 1 : -1
      setActivo((actual) => (actual + paso + total) % total)
      return
    }
    if (event.key === 'Home' || event.key === 'End') {
      event.preventDefault()
      setActivo(event.key === 'Home' ? 0 : total - 1)
      return
    }
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      elegir(activo)
    }
  }

  /*
   * Con dos o más sectores, el carril es uno solo y baja de nivel: arriba, los sectores; al elegir uno,
   * sus categorías, con el sector mismo a la izquierda. Ese sector es el "Todo" del nivel, y por eso ahí
   * no hay pastilla "Todo". Con un solo sector (hoy) no hay nada que subir y el carril es el de siempre.
   */
  const sector =
    onSectorChange && sectorHref && activeSectorId
      ? sectors.find((candidate) => candidate.id === activeSectorId)
      : undefined
  const porSectores = sectors.length > 0 && onSectorChange && sectorHref
  // Quitar la categoría dentro de un sector deja el sector, no la portada.
  const quitaAlSector = (id: string | null) => id === null && sector !== undefined

  return (
    <div className={styles.bar}>
      {porSectores && !sector ? (
        <CategoryChips
          categories={sectors}
          counts={sectorCounts}
          activeId={null}
          onChange={(id) => onSectorChange(id)}
          hrefFor={sectorHref}
          label={t('filters.sectors')}
          hideAll
          variant="floating"
        />
      ) : (
        <CategoryChips
          categories={categories}
          counts={categoryCounts}
          totalCount={totalCount}
          activeId={activeCategoryId}
          onChange={(id) =>
            quitaAlSector(id) ? onSectorChange?.(activeSectorId) : onCategoryChange(id)
          }
          hrefFor={(id) =>
            quitaAlSector(id) && sectorHref ? sectorHref(activeSectorId) : categoryHref(id)
          }
          label={t('filters.categories')}
          hideAll={sector !== undefined}
          clearMark={sector !== undefined}
          lead={
            sector && onSectorChange && sectorHref
              ? {
                  label: localized(sector.label),
                  icon: sector.icon,
                  selected: activeCategoryId === null,
                  href: activeCategoryId === null ? sectorHref(null) : sectorHref(sector.id),
                  hint:
                    activeCategoryId === null ? t('filters.sectorBack') : t('filters.sectorAll'),
                  onPress: () => onSectorChange(activeCategoryId === null ? null : sector.id),
                }
              : undefined
          }
          variant="floating"
        />
      )}
      <div className={styles.row}>
        {/*
         * La zona: un campo, y dentro el mismo alfiler que marca esa zona en el mapa, en miniatura y
         * con su color. No un icono de ubicación de catálogo: la pieza que vas a buscar con los ojos.
         */}
        <div className={styles.zonaCaja} ref={cajaRef}>
          <button
            type="button"
            ref={botonRef}
            className={styles.zone}
            data-active={hayEleccion}
            style={tonoDeZona ? ({ '--plaza-accent': tonoDeZona } as CSSProperties) : undefined}
            aria-haspopup="listbox"
            aria-expanded={abierto}
            aria-controls={listaId}
            aria-label={t('filters.plaza')}
            onClick={() => (abierto ? cerrar() : abrir())}
            onFocus={alEnfocar}
            onKeyDown={alTeclearBoton}
          >
            <span className={styles.mini} aria-hidden="true" />
            <span className={styles.valor}>
              <span className={styles.elegida}>{etiquetaZona}</span>
              {/*
               * Todos los nombres, invisibles y en la misma casilla: la cápsula mide siempre como el más
               * largo, y la lista, como ella. Van en un atributo para no meter once zonas en su texto.
               */}
              {opciones.map((opcion) => (
                <span
                  key={opcion.clave}
                  className={styles.reserva}
                  data-nombre={opcion.nombre}
                  aria-hidden="true"
                />
              ))}
            </span>
            <ChevronDown aria-hidden="true" className={styles.chevron} />
          </button>
          {abierto &&
            createPortal(
              <div
                id={listaId}
                ref={listaRef}
                role="listbox"
                tabIndex={-1}
                className={styles.lista}
                style={{
                  position: 'fixed',
                  left: posicion.left,
                  width: posicion.width,
                  ...(posicion.arriba
                    ? { top: 'auto', bottom: posicion.bottom, maxHeight: posicion.maxAlto }
                    : { top: posicion.top }),
                }}
                aria-label={t('filters.plaza')}
                aria-activedescendant={`${listaId}-${activo}`}
                onKeyDown={alTeclearLista}
              >
                {opciones.map((opcion, indice) => (
                  <Fragment key={opcion.clave}>
                    {opcion.encabezado && (
                      <div role="presentation" className={styles.grupo}>
                        {opcion.encabezado}
                      </div>
                    )}
                    {/* biome-ignore lint/a11y/useKeyWithClickEvents: el teclado lo maneja la lista (aria-activedescendant), no cada opción */}
                    <div
                      id={`${listaId}-${indice}`}
                      role="option"
                      tabIndex={-1}
                      aria-selected={opcion.elegida}
                      data-activo={indice === activo}
                      className={styles.opcion}
                      // Se elige al soltar (click), no al tocar: con el dedo, tocar una opción es casi siempre el comienzo de un
                      // desplazamiento, y elegirla ahí cerraba la lista antes de poder moverla. El click no llega si hubo desplazamiento.
                      // El mousedown solo evita que la lista pierda el foco (en pointerdown, WebKit se traga el click).
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={() => elegir(indice)}
                      onMouseEnter={() => setActivo(indice)}
                    >
                      {opcion.clase ? (
                        // Solo la silueta del ícono del pin, en el color del tipo: dice qué se va a ver antes de elegirlo.
                        <span
                          className={styles.marcaDeClase}
                          style={claseVars(opcion.clase) as CSSProperties}
                          aria-hidden="true"
                        >
                          <CategoryIcon name={ICONO_DE_CLASE[opcion.clase]} size={16} />
                        </span>
                      ) : (
                        // "Toda Zibatá" no es un tipo: deja el hueco del ícono para que su texto quede alineado con los demás.
                        <span
                          className={styles.marcaDeClase}
                          style={{ width: 16, height: 16 }}
                          aria-hidden="true"
                        />
                      )}
                      <span>{opcion.nombre}</span>
                    </div>
                  </Fragment>
                ))}
              </div>,
              document.body,
            )}
        </div>

        {/*
         * Las dos condiciones: interruptores desnudos, y la cuenta como texto suelto al lado.
         *
         * El interruptor es la forma de un sí o no y se lee como tal sin que nadie lo explique: una
         * vía y una perilla que se mueve. Tuvo rótulo y pastilla, y las dos se van juntas, porque
         * eran la misma pieza: un interruptor con texto al lado necesita algo que los una, y ese
         * algo era la caja que este catálogo quita.
         *
         * El nombre no desaparece, cambia de sitio. Va en `aria-label` con la cuenta dentro, así que
         * un lector dice "Abierto ahora, 23, interruptor" aunque en pantalla solo haya un reloj. El
         * costo queda escrito en el catálogo: sin rótulo, el reloj y el corazón se sostienen solos.
         *
         * La cuenta tampoco se ve, y es deliberado. Estuvo al lado, suelta y sin fondo, y no decía
         * nada que hiciera falta: el selector de zona nunca la ha llevado y no se echa en falta,
         * porque lo que importa de un filtro es si está puesto, no cuántos deja. Lo que sí se ve,
         * en la fila de abajo, es el número de resultados.
         *
         * `role="switch"` y no `aria-pressed`: lo primero es un ajuste que queda puesto, que es lo
         * que esto es, y lo segundo es un botón que se queda hundido.
         *
         * Cada uno solo aparece si puede dar resultados: a las cuatro de la mañana no hay abiertos y
         * la fila se queda con una sola condición, que sigue leyéndose bien.
         */}
        {(openNowCount > 0 || openNowOnly) && (
          <button
            type="button"
            className={styles.interruptor}
            role="switch"
            aria-checked={openNowOnly}
            aria-label={`${t('filters.openNow')}, ${openNowCount}`}
            onClick={onToggleOpenNow}
          >
            <span className={styles.via}>
              <span className={styles.perilla}>
                <Clock aria-hidden="true" />
              </span>
            </span>
          </button>
        )}

        {(favoritesCount > 0 || favoritesOnly) && (
          <button
            type="button"
            className={styles.interruptor}
            role="switch"
            aria-checked={favoritesOnly}
            aria-label={`${t('favorites.filter')}, ${favoritesCount}`}
            onClick={onToggleFavorites}
          >
            <span className={styles.via}>
              <span className={styles.perilla}>
                <Heart aria-hidden="true" fill={favoritesOnly ? 'currentColor' : 'none'} />
              </span>
            </span>
          </button>
        )}

        {/*
         * La salida: lo único de la fila que ejecuta, y por eso lo único en tinta.
         *
         * Sin cifra. La llevó una versión y no se entendía: contaba filtros puestos, pero el control
         * no dice en ningún momento que cuente filtros, y con el embudo tachado el dibujo ya dice lo
         * que hace. Además los filtros puestos se ven en la misma fila, a dos centímetros.
         */}
        {hasSelection && (
          <button type="button" className={styles.clear} onClick={onClear}>
            <span className="visually-hidden">{t('filters.clear')}</span>
            <QuitarFiltros />
          </button>
        )}
      </div>
    </div>
  )
}
