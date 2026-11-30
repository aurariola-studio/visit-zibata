/** Pastillas de categoría con conteo, reutilizadas en la barra de filtros y dentro de cada plaza. */
import { ChevronLeft, ChevronRight, X } from 'lucide-react'
import { type MouseEvent, useCallback, useEffect, useRef, useState } from 'react'
import { CategoryIcon } from '../../components/icons/CategoryIcon.tsx'
import { localized, t } from '../../i18n/index.ts'
import type { Category } from '../../types/domain.ts'
import styles from './CategoryChips.module.css'

/** Lo mínimo que pinta una pastilla: sirve igual para una categoría que para un sector. */
type Chip = Pick<Category, 'id' | 'label' | 'icon'>

/**
 * La cápsula que abre el carril cuando se está dentro de un sector: el sector mismo, con una flecha que
 * dice que se viene de un nivel más alto. Elegida (ninguna categoría puesta) es el "Todo" del sector;
 * pulsarla sube al nivel de los sectores. Con una categoría puesta queda neutra, y pulsarla vuelve a
 * todo el sector.
 */
export interface LeadChip {
  label: string
  icon: string
  selected: boolean
  href: string
  /** Lo que lee un lector de pantalla además del nombre: a dónde lleva pulsarla. */
  hint: string
  onPress: () => void
}

interface CategoryChipsProps {
  categories: readonly Chip[]
  counts?: ReadonlyMap<string, number>
  totalCount?: number
  activeId: string | null
  onChange: (categoryId: string | null) => void
  /**
   * La dirección a la que lleva elegir una categoría (o `null`, quitarla) desde donde se está. Cada
   * cápsula es un enlace de verdad: tiene su página y se puede abrir aparte, copiar o rastrear.
   */
  hrefFor: (categoryId: string | null) => string
  label: string
  /** El texto de la pastilla que quita la selección. Por omisión, "Todo". */
  allLabel?: string
  /** Sin la pastilla "Todo": la cápsula de cabecera (o no tener ninguna elegida) ya significa todo. */
  hideAll?: boolean
  lead?: LeadChip
  /** La elegida lleva una ✕: pulsarla la quita, y que lo diga ella misma evita explicarlo. */
  clearMark?: boolean
  variant?: 'floating' | 'inline'
}

/**
 * Desplazamiento lateral utilizable con cualquier dispositivo: con el dedo o el trackpad basta el
 * gesto nativo, pero con ratón la rueda vertical no desplaza en horizontal y las pastillas de la
 * derecha quedaban fuera de alcance. Se añaden flechas (solo cuando sobra ancho) y se traduce la
 * rueda vertical a desplazamiento lateral. El teclado ya funcionaba: al tabular el navegador acerca
 * cada pastilla.
 */
function useHorizontalScroll(categories: readonly Chip[], counts: unknown) {
  const ref = useRef<HTMLDivElement>(null)
  const [overflow, setOverflow] = useState({ start: false, end: false })

  const sync = useCallback(() => {
    const element = ref.current
    if (!element) return
    const max = element.scrollWidth - element.clientWidth
    setOverflow({ start: element.scrollLeft > 1, end: element.scrollLeft < max - 1 })
  }, [])

  // biome-ignore lint/correctness/useExhaustiveDependencies: el ancho de la fila depende de las pastillas, aunque `sync` no las lea.
  useEffect(sync, [sync, categories, counts])

  useEffect(() => {
    const element = ref.current
    if (!element) return
    const onWheel = (event: WheelEvent) => {
      // Solo la rueda vertical pura: un gesto lateral del trackpad ya lo resuelve el navegador.
      if (event.deltaX !== 0 || event.deltaY === 0) return
      const max = element.scrollWidth - element.clientWidth
      if (max <= 0) return
      const next = Math.min(Math.max(element.scrollLeft + event.deltaY, 0), max)
      if (next === element.scrollLeft) return
      event.preventDefault()
      element.scrollLeft = next
    }
    element.addEventListener('wheel', onWheel, { passive: false })
    const observer = new ResizeObserver(sync)
    observer.observe(element)
    return () => {
      element.removeEventListener('wheel', onWheel)
      observer.disconnect()
    }
  }, [sync])

  const scrollBy = (direction: 1 | -1) => {
    const element = ref.current
    if (!element) return
    element.scrollBy({ left: direction * element.clientWidth * 0.8, behavior: 'smooth' })
  }

  return { ref, overflow, sync, scrollBy }
}

/**
 * Dentro de la guía se filtra sin recargar; con Ctrl, Cmd, Mayúsculas, Alt o el botón del medio, el
 * navegador abre la página de la categoría, que existe de verdad. Mismo gesto que el cambio de idioma.
 */
const alPulsar = (accion: () => void) => (event: MouseEvent<HTMLAnchorElement>) => {
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return
  event.preventDefault()
  accion()
}

export function CategoryChips({
  categories,
  counts,
  totalCount,
  activeId,
  onChange,
  hrefFor,
  label,
  allLabel = t('filters.allCategories'),
  hideAll = false,
  lead,
  clearMark = false,
  variant = 'inline',
}: CategoryChipsProps) {
  const { ref, overflow, sync, scrollBy } = useHorizontalScroll(categories, counts)

  // Qué cápsulas hay y en qué orden: cambia al subir o bajar de nivel o de zona, no con las cuentas.
  const cuales = categories.map((category) => category.id).join()

  /*
   * Entrar o salir de un sector, y quitar una categoría, dejan el carril en su primera cápsula. Sin esto
   * heredaba el desplazamiento del nivel anterior y las primeras, que son las preferidas, quedaban fuera
   * de la pantalla. Elegir una categoría no lo mueve: la que se toca no se va de debajo del dedo.
   *
   * Y la elegida, a la vista. Con la dirección de una categoría lejana (Bar, la última), al elegirla
   * desde otra parte o si estaba cortada, el carril avanza solo lo necesario para enseñarla.
   *
   * Se vuelve a medir cuando la fila cambia de ancho, porque al cargar la tipografía las cápsulas
   * crecen y la elegida se queda más lejos de lo que se midió. Deja de hacerlo en cuanto quien mira
   * toca el carril: lo que desplazó a mano no se le deshace. Y a mano, sin `scrollIntoView`, que mueve
   * también la página; sin animación, porque es la posición de partida y no un gesto.
   */
  const filaVista = useRef(cuales)
  // biome-ignore lint/correctness/useExhaustiveDependencies: `ref` es estable.
  useEffect(() => {
    const carril = ref.current
    const fila = carril?.firstElementChild
    if (!carril || !fila) return
    const alinear = () => {
      const elegida = carril.querySelector<HTMLElement>('[aria-current="true"]')
      if (!elegida) return
      // Dejar libre el desvanecido de cada borde (36 px, `--desv` en el CSS) y un poco de aire.
      const izquierda = elegida.offsetLeft - 40
      const derecha = elegida.offsetLeft + elegida.offsetWidth + 40
      if (izquierda < carril.scrollLeft) carril.scrollLeft = Math.max(izquierda, 0)
      else if (derecha > carril.scrollLeft + carril.clientWidth)
        carril.scrollLeft = derecha - carril.clientWidth
    }
    if (activeId === null || filaVista.current !== cuales) carril.scrollLeft = 0
    filaVista.current = cuales
    alinear()
    const observer = new ResizeObserver(alinear)
    // La fila crece al cargar la tipografía; el carril se estrecha cuando se abre el panel.
    observer.observe(fila)
    observer.observe(carril)
    const soltar = () => observer.disconnect()
    const gestos = ['wheel', 'pointerdown', 'touchstart'] as const
    for (const gesto of gestos)
      carril.addEventListener(gesto, soltar, { once: true, passive: true })
    return () => {
      observer.disconnect()
      for (const gesto of gestos) carril.removeEventListener(gesto, soltar)
    }
  }, [activeId, cuales])

  return (
    <div className={styles.rail} data-variant={variant} data-cabecera={lead ? '' : undefined}>
      {/* Fuera del carril: queda fijo mientras las categorías se desplazan. */}
      {lead && (
        <div className={styles.lead}>
          <a
            className={styles.chip}
            href={lead.href}
            aria-current={lead.selected ? 'true' : undefined}
            aria-label={`${lead.label}. ${lead.hint}`}
            onClick={alPulsar(lead.onPress)}
          >
            <ChevronLeft aria-hidden="true" />
            <CategoryIcon name={lead.icon} size={16} />
            <span className={styles.leadNombre}>{lead.label}</span>
          </a>
        </div>
      )}
      <div className={styles.viewport}>
        <div
          ref={ref}
          className={styles.scroller}
          data-inicio={overflow.start ? undefined : ''}
          data-fin={overflow.end ? undefined : ''}
          onScroll={sync}
        >
          <ul className={styles.chips} aria-label={label}>
            {!hideAll && (
              <li>
                {/* El conteo va en su propio elemento: sin etiqueta accesible, NVDA lee "Todo19". */}
                <a
                  className={styles.chip}
                  href={hrefFor(null)}
                  aria-current={activeId === null ? 'true' : undefined}
                  aria-label={totalCount === undefined ? undefined : `${allLabel} ${totalCount}`}
                  onClick={alPulsar(() => onChange(null))}
                >
                  {allLabel}
                </a>
              </li>
            )}
            {categories.map((category) => {
              const count = counts?.get(category.id)
              const active = activeId === category.id
              return (
                <li key={category.id}>
                  <a
                    className={styles.chip}
                    href={hrefFor(active ? null : category.id)}
                    aria-current={active ? 'true' : undefined}
                    aria-label={
                      count === undefined ? undefined : `${localized(category.label)} ${count}`
                    }
                    onClick={alPulsar(() => onChange(active ? null : category.id))}
                  >
                    <CategoryIcon name={category.icon} size={16} />
                    {localized(category.label)}
                    {clearMark && active && <X aria-hidden="true" />}
                  </a>
                </li>
              )
            })}
          </ul>
        </div>
        {/* Atajos para ratón: no aportan nada a quien navega con teclado o dedo, así que no entran en el
          orden de tabulación ni se anuncian. */}
        <button
          type="button"
          className={styles.arrow}
          data-side="start"
          hidden={!overflow.start}
          tabIndex={-1}
          aria-hidden="true"
          onClick={() => scrollBy(-1)}
        >
          <ChevronLeft />
        </button>
        <button
          type="button"
          className={styles.arrow}
          data-side="end"
          hidden={!overflow.end}
          tabIndex={-1}
          aria-hidden="true"
          onClick={() => scrollBy(1)}
        >
          <ChevronRight />
        </button>
      </div>
    </div>
  )
}
