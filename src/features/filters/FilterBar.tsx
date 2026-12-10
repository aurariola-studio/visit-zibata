/** FilterBar: categorías, zona y las dos condiciones, cada familia con su propia forma. */
import { ChevronDown, ChevronLeft, ChevronRight, Clock, Heart } from 'lucide-react'
import { type CSSProperties, type KeyboardEvent, useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { CategoryIcon } from '../../components/icons/CategoryIcon.tsx'
import { GROSOR } from '../../components/icons/grosor.ts'
import { COLOR_DE_CLASE, claseVars, ICONO_DE_CLASE } from '../../config/palette.ts'
import {
  CATEGORIAS_DE_CLASE,
  CLASES_FILTRABLES,
  type ClaseDeLugar,
  type ClaseFiltrable,
} from '../../data/puntos.ts'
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

/** Un punto de interés para el selector: su negocio es lo que se abre. */
export interface PuntoDeLista {
  id: string
  placeId: string
  name: string
  clase: ClaseDeLugar
}

/** Los tipos que abren su lista de lugares. Súper y Bancos filtran por categoría y se eligen enteros. */
type ClaseConLista = Exclude<ClaseFiltrable, 'supermercado' | 'banco'>

/** Cada fila de la lista: o elige un lugar, o cambia de nivel (`null` es el primero). */
type Opcion = {
  clave: string
  nombre: string
  clase: ClaseDeLugar | null
  elegida: boolean
} & (
  | { eleccion: EleccionDeLugar; aNivel?: undefined }
  | { eleccion?: undefined; aNivel: ClaseConLista | null }
)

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
    arriba: false,
    bottom: 0,
    maxAlto: 0,
  })
  const [activo, setActivo] = useState(0)
  const [nivel, setNivel] = useState<ClaseConLista | null>(null)
  const tecladoRef = useRef(false)
  const hasSelection = filtersActive || selectedPlazaId !== null || selectedPuntoId !== null

  // Una zona o un punto elegidos: la cápsula lleva su nombre y el color de su tipo.
  const elegidoAparte =
    selectedPuntoId !== null
      ? puntos.find((punto) => punto.id === selectedPuntoId)
      : selectedPlazaId !== null
        ? plazas.find((plaza) => plaza.id === selectedPlazaId)
        : undefined
  const claseMostrada = elegidoAparte?.clase ?? activeClaseId
  const etiquetaZona =
    elegidoAparte?.name ??
    (activeClaseId ? t(`filters.grupo.${activeClaseId}`) : t('filters.allPlazas'))
  // El ícono de la cápsula lleva el color del tipo elegido; con todo Zibatá no lleva ninguno.
  const tonoDeZona = claseMostrada ? COLOR_DE_CLASE[claseMostrada] : null

  /*
   * La lista la dibuja la app y no el navegador.
   *
   * El desplegable nativo se ancla a la caja del `select`, que empieza después del alfiler y no mide
   * lo mismo que el texto: abría corrido a la derecha, se redimensionaba al aparecer y solo
   * respondía a los clics sobre su propio texto. Con una lista propia, el botón es toda la cápsula y
   * el ancho lo decide el CSS.
   *
   * Tiene dos niveles (propietario, 2026-12-10): primero los tipos de lugar y, al tocar uno, sus
   * lugares en la misma lista, con una fila para regresar. Con todo junto eran 26 filas.
   */
  const opcionesDe = (cual: ClaseConLista | null): Opcion[] => {
    if (cual === null) {
      const conAlgo = CLASES_FILTRABLES.filter(
        (clase) =>
          plazas.some((plaza) => plaza.clase === clase) ||
          puntos.some((punto) => punto.clase === clase),
      )
      return [
        {
          clave: 'todo',
          nombre: t('filters.allPlazas'),
          eleccion: { tipo: 'todo' },
          clase: null,
          elegida: claseMostrada === null,
        },
        ...conAlgo.map((clase): Opcion => {
          const fila = {
            clave: `clase-${clase}`,
            nombre: t(`filters.grupo.${clase}`),
            clase,
            elegida: claseMostrada === clase,
          }
          return CATEGORIAS_DE_CLASE[clase]
            ? { ...fila, eleccion: { tipo: 'clase', clase } }
            : { ...fila, aNivel: clase as ClaseConLista }
        }),
      ]
    }
    const lugares: Opcion[] = [
      ...plazas
        .filter((plaza) => plaza.clase === cual)
        .map(
          (plaza): Opcion => ({
            clave: plaza.id,
            nombre: plaza.name,
            eleccion: { tipo: 'zona', id: plaza.id },
            clase: null,
            elegida: selectedPlazaId === plaza.id,
          }),
        ),
      ...puntos
        .filter((punto) => punto.clase === cual)
        .map(
          (punto): Opcion => ({
            clave: punto.id,
            nombre: punto.name,
            eleccion: { tipo: 'punto', placeId: punto.placeId },
            clase: null,
            elegida: selectedPuntoId === punto.id,
          }),
        ),
    ].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'))
    return [
      {
        clave: 'volver',
        nombre: t(`filters.grupo.${cual}`),
        aNivel: null,
        clase: null,
        elegida: false,
      },
      {
        clave: `todos-${cual}`,
        nombre: t(`filters.todos.${cual}`),
        eleccion: { tipo: 'clase', clase: cual },
        clase: null,
        elegida: elegidoAparte === undefined && activeClaseId === cual,
      },
      ...lugares,
    ]
  }
  const opciones = opcionesDe(nivel)

  const abrir = (): void => {
    const caja = botonRef.current?.getBoundingClientRect()
    if (caja) {
      setPosicion({
        top: caja.bottom + 6,
        left: caja.left,
        // Hacia arriba si no cabe debajo: con la hoja abierta, la mitad de la pantalla está ocupada.
        arriba: caja.bottom + 6 + 320 > window.innerHeight,
        // Abriendo hacia arriba, el borde inferior va 6 px sobre el botón y el alto lo fija el
        // espacio que queda hasta el borde superior. Sin esto, la lista nacía bajo la pantalla.
        bottom: window.innerHeight - caja.top + 6,
        maxAlto: Math.max(0, caja.top - 14),
      })
    }
    setNivel(null)
    setActivo(
      Math.max(
        0,
        opcionesDe(null).findIndex((opcion) => opcion.elegida),
      ),
    )
    setAbierto(true)
  }
  const cerrar = (): void => {
    setAbierto(false)
    botonRef.current?.focus()
  }
  // Al entrar queda activa la fila elegida, o la primera bajo "volver"; al regresar, la fila por la que se entró.
  const irA = (destino: ClaseConLista | null): void => {
    const indice = opcionesDe(destino).findIndex((opcion) =>
      destino ? opcion.elegida : opcion.aNivel === nivel,
    )
    setActivo(indice >= 0 ? indice : 1)
    setNivel(destino)
  }
  const elegir = (indice: number): void => {
    const opcion = opciones[indice]
    if (!opcion) return
    if (!opcion.eleccion) {
      irA(opcion.aNivel)
      return
    }
    onElegir(opcion.eleccion)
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
    if (event.key === 'Escape' || (event.key === 'ArrowLeft' && nivel)) {
      event.preventDefault()
      if (nivel) irA(null)
      else cerrar()
      return
    }
    if (event.key === 'ArrowRight') {
      const destino = opciones[activo]?.aNivel
      if (destino) {
        event.preventDefault()
        irA(destino)
      }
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
        <div className={styles.zonaCaja} ref={cajaRef} data-zona>
          <button
            type="button"
            ref={botonRef}
            className={styles.zone}
            style={tonoDeZona ? ({ '--plaza-accent': tonoDeZona } as CSSProperties) : undefined}
            aria-haspopup="listbox"
            aria-expanded={abierto}
            aria-controls={listaId}
            // Con algo elegido, la etiqueta dice las dos cosas: para qué es el botón y qué tiene puesto.
            aria-label={
              claseMostrada ? `${t('filters.plaza')}, ${etiquetaZona}` : t('filters.plaza')
            }
            onClick={() => (abierto ? cerrar() : abrir())}
            onFocus={alEnfocar}
            onKeyDown={alTeclearBoton}
          >
            {claseMostrada ? (
              <span className={styles.icono} aria-hidden="true">
                <CategoryIcon name={ICONO_DE_CLASE[claseMostrada]} size={18} />
              </span>
            ) : (
              <span className={styles.mini} aria-hidden="true" />
            )}
            <span className={styles.valor}>{etiquetaZona}</span>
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
                  ...(posicion.arriba
                    ? { top: 'auto', bottom: posicion.bottom, maxHeight: posicion.maxAlto }
                    : { top: posicion.top }),
                }}
                aria-label={nivel ? t(`filters.grupo.${nivel}`) : t('filters.plaza')}
                aria-activedescendant={`${listaId}-${activo}`}
                onKeyDown={alTeclearLista}
              >
                {opciones.map((opcion, indice) => (
                  // biome-ignore lint/a11y/useKeyWithClickEvents: el teclado lo maneja la lista (aria-activedescendant), no cada opción
                  <div
                    key={opcion.clave}
                    id={`${listaId}-${indice}`}
                    role="option"
                    tabIndex={-1}
                    aria-selected={opcion.elegida}
                    aria-label={
                      opcion.eleccion
                        ? undefined
                        : `${opcion.nombre}, ${t(opcion.aNivel ? 'filters.verLista' : 'filters.volver')}`
                    }
                    data-activo={indice === activo}
                    data-volver={opcion.aNivel === null || undefined}
                    className={styles.opcion}
                    // Se elige al soltar (click), no al tocar: con el dedo, tocar una opción es casi siempre el comienzo de un
                    // desplazamiento, y elegirla ahí cerraba la lista antes de poder moverla. El click no llega si hubo desplazamiento.
                    // El mousedown solo evita que la lista pierda el foco (en pointerdown, WebKit se traga el click).
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => elegir(indice)}
                    onMouseEnter={() => setActivo(indice)}
                  >
                    {opcion.aNivel === null && (
                      <ChevronLeft aria-hidden="true" className={styles.flecha} />
                    )}
                    {opcion.clase && (
                      // Solo la silueta del ícono del pin, en el color del tipo: dice qué se va a ver antes de elegirlo.
                      <span
                        className={styles.marcaDeClase}
                        style={claseVars(opcion.clase) as CSSProperties}
                        aria-hidden="true"
                      >
                        <CategoryIcon name={ICONO_DE_CLASE[opcion.clase]} size={16} />
                      </span>
                    )}
                    <span>{opcion.nombre}</span>
                    {opcion.aNivel && <ChevronRight aria-hidden="true" className={styles.entra} />}
                  </div>
                ))}
              </div>,
              document.body,
            )}
        </div>

        <div className={styles.condiciones} data-condiciones>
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
    </div>
  )
}
