/**
 * Las seis miniaturas del tutorial.
 *
 * La búsqueda, la ficha, las estampillas y el contacto son las piezas de verdad, montadas en pequeño y
 * con datos de ejemplo. La búsqueda enseña los filtros y el texto; la ficha se desplaza hasta el final; el
 * formulario escribe el mensaje y responde. Las piezas quedan inertes: solo se miran. Las
 * animaciones se repiten y con movimiento reducido quedan quietas.
 */
import { lazy, Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { ProfileIcon } from '../../components/icons/ProfileIcon.tsx'
import { useCatalog } from '../../data/CatalogContext.tsx'
import { useMediaQuery } from '../../hooks/useMediaQuery.ts'
import { t } from '../../i18n/index.ts'
import { assetUrl } from '../../lib/assets.ts'
import type { Catalog, PlaceDetailData, PlaceSummary, Plaza } from '../../types/domain.ts'
import { SuggestForm } from '../about/SuggestForm.tsx'
import { FilterBar } from '../filters/FilterBar.tsx'
import { PlaceCard } from '../places/PlaceCard.tsx'
import { PlaceDetail } from '../places/PlaceDetail.tsx'
import { estampillaDe } from '../profile/estampillas.ts'
import type { Marks } from '../profile/useMarks.ts'
import { SearchBar } from '../search/SearchBar.tsx'
import styles from './StepDemo.module.css'

export type DemoKind = 'map' | 'search' | 'detail' | 'marks' | 'zibata' | 'suggest'

// Tu Zibatá casi nunca se abre y viaja aparte: aquí se pide solo al llegar a su paso.
// Si ese trozo no llega, se pierde la miniatura y no la guía.
const SellosDemo = lazy(() =>
  import('../profile/ProfileSheet.tsx')
    .then((module) => ({ default: module.SellosDemo }))
    .catch(() => ({ default: () => <></> })),
)

interface DemoData {
  place: PlaceSummary
  plaza: Plaza
  /** Los cuatro resultados de ejemplo del paso de buscar. */
  results: [PlaceSummary, PlaceSummary, PlaceSummary, PlaceSummary, PlaceSummary]
}

export function StepDemo({ kind }: { kind: DemoKind }) {
  const catalog = useCatalog()
  const demo = useMemo(() => buildDemo(catalog), [catalog])

  return (
    <div className={styles.demo} aria-hidden="true" inert>
      {kind === 'map' && <MapDemo />}
      {kind === 'search' && demo && <SearchDemo catalog={catalog} results={demo.results} />}
      {kind === 'detail' && demo && <DetailDemo place={demo.place} plaza={demo.plaza} />}
      {kind === 'marks' && demo && <DetailDemo place={demo.place} plaza={demo.plaza} marks />}
      {kind === 'zibata' && <ZibataDemo />}
      {kind === 'suggest' && <SuggestDemo />}
    </div>
  )
}

/**
 * Escribe un texto letra a letra y avisa cuando termina. Con movimiento reducido lo enseña entero
 * desde el principio, que es el estado final de la animación.
 */
function useTyping(text: string, speed: number, delay = 0): { shown: string; done: boolean } {
  const reduced = useMediaQuery('(prefers-reduced-motion: reduce)')
  const [count, setCount] = useState(reduced ? text.length : 0)

  useEffect(() => {
    if (reduced) {
      setCount(text.length)
      return
    }
    setCount(0)
    let index = 0
    let interval = 0
    const start = window.setTimeout(() => {
      interval = window.setInterval(() => {
        index += 1
        setCount(index)
        if (index >= text.length) window.clearInterval(interval)
      }, speed)
    }, delay)
    return () => {
      window.clearTimeout(start)
      window.clearInterval(interval)
    }
  }, [text, speed, delay, reduced])

  return { shown: text.slice(0, count), done: count >= text.length }
}

/** Un local de ejemplo con la forma de uno real, sin datos de ningún negocio. */
function buildDemo(catalog: Catalog): DemoData | null {
  const cafes = catalog.places.filter(
    (place) => catalog.categoryOfGiro.get(place.giros[0] ?? '')?.id === 'desayunos-y-cafe',
  )
  const base = cafes[0] ?? catalog.places[0]
  if (!base) return null
  const plaza = catalog.plazaById.get(base.plazaId)
  if (!plaza) return null
  // Si la plaza del guion no existe en el catálogo, se usa la del local base.
  const plazaId = (id: string) => (catalog.plazaById.has(id) ? id : base.plazaId)
  const horario = (abierto: boolean) => {
    const dia = abierto ? ['08:00-22:00'] : []
    return { mon: dia, tue: dia, wed: dia, thu: dia, fri: dia, sat: dia, sun: dia }
  }
  return {
    place: genericPlace(base, {
      id: 'demo-cafe',
      name: t('onboarding.demo.place1'),
      giros: base.giros,
      plazaId: base.plazaId,
      hours: horario(true),
    }),
    plaza,
    /*
     * Los resultados que se turnan al filtrar, en el orden del paso: sin filtros, cafés, zona, y
     * abierto ahora, y el que queda cuando se escribe. Así cada filtro no solo baja el número,
     * también cambia lo que se ve.
     */
    results: [
      genericPlace(base, {
        id: 'demo-italiana',
        name: t('onboarding.demo.place3'),
        giros: ['pizza', 'cocina-italiana'],
        plazaId: plazaId('xentric-zibata'),
        hours: horario(true),
      }),
      genericPlace(base, {
        id: 'demo-brunch',
        name: t('onboarding.demo.place2'),
        giros: ['brunch', 'cafeteria'],
        plazaId: plazaId('plaza-loop'),
        hours: horario(true),
      }),
      genericPlace(base, {
        id: 'demo-abuela',
        name: t('onboarding.demo.place4'),
        giros: ['desayunos', 'cafeteria'],
        plazaId: plazaId('xentric-anahuac'),
        hours: horario(false),
      }),
      genericPlace(base, {
        id: 'demo-dia',
        name: t('onboarding.demo.place5'),
        giros: ['desayunos', 'cafeteria'],
        plazaId: plazaId('xentric-anahuac'),
        hours: horario(true),
      }),
      genericPlace(base, {
        id: 'demo-ciudad',
        name: t('onboarding.demo.place6'),
        giros: ['cafeteria', 'panaderia'],
        plazaId: plazaId('xentric-anahuac'),
        hours: horario(true),
      }),
    ],
  }
}

function genericPlace(
  base: PlaceSummary,
  demo: {
    id: string
    name: string
    giros: string[]
    plazaId: string
    hours: PlaceSummary['hours']
  },
): PlaceSummary {
  const clone: PlaceSummary = {
    ...base,
    ...demo,
    slug: demo.id,
    location: null,
    photos: [],
    active: true,
  }
  delete clone.cierre
  delete clone.verification
  return clone
}

/** Lo del detalle de un lugar de la demostración: lo que la ficha real tomaría del catálogo. */
function detalleDemo(id: string): PlaceDetailData {
  return {
    id,
    description: { es: t('onboarding.demo.description'), en: t('onboarding.demo.description') },
    links: { website: 'https://example.com', instagram: 'https://instagram.com/' },
    phone: null,
    googleMapsUri: null,
    googlePlaceId: null,
  }
}

function MapDemo() {
  return (
    <div className={styles.map}>
      {/* Recorte del mapa real que ya usa la tarjeta social, sin la marca encima. */}
      <img
        className={styles.mapImage}
        src={assetUrl('tutorial/mapa.webp')}
        alt=""
        // Es el LCP de la primera visita y compite con el trozo del mapa por el ancho de banda.
        fetchPriority="high"
      />
      <span className={`${styles.capa} ${styles.arrastre}`}>
        <span className={styles.punto} />
      </span>
      <span className={`${styles.capa} ${styles.pinzaA}`}>
        <span className={styles.punto} />
      </span>
      <span className={`${styles.capa} ${styles.pinzaB}`}>
        <span className={styles.punto} />
      </span>
    </div>
  )
}

function SearchDemo({
  catalog,
  results,
}: {
  catalog: Catalog
  results: [PlaceSummary, PlaceSummary, PlaceSummary, PlaceSummary, PlaceSummary]
}) {
  const reduced = useMediaQuery('(prefers-reduced-motion: reduce)')
  const [cycle, setCycle] = useState(0)

  useEffect(() => {
    if (reduced) return
    const id = window.setInterval(() => setCycle((value) => value + 1), 10000)
    return () => window.clearInterval(id)
  }, [reduced])

  return <SearchAnimation key={cycle} catalog={catalog} results={results} reduced={reduced} />
}

function SearchAnimation({
  catalog,
  results,
  reduced,
}: {
  catalog: Catalog
  results: [PlaceSummary, PlaceSummary, PlaceSummary, PlaceSummary, PlaceSummary]
  reduced: boolean
}) {
  const [phase, setPhase] = useState(reduced ? 4 : 0)

  /*
   * Cada filtro baja el número de resultados y se queda a la vista un momento antes del siguiente:
   * sector, categoría, zona, abierto ahora y, al final, el texto escrito. Doce, seis, cuatro, tres, dos y
   * uno: los números se leen distintos, así que se ve qué hizo cada filtro.
   */
  useEffect(() => {
    if (reduced) {
      setPhase(4)
      return
    }
    const timers = [1000, 2300, 3700, 5100].map((ms, i) =>
      window.setTimeout(() => setPhase(i + 1), ms),
    )
    return () => {
      for (const timer of timers) window.clearTimeout(timer)
    }
  }, [reduced])

  const query = t('onboarding.demo.query')
  const { shown, done } = useTyping(query, 150, reduced ? 0 : 6300)
  const sector = catalog.sectors[0]
  // La categoría que se elige va primero, para que quede a la vista en la fila.
  const categories = catalog.categories
    .filter((category) => catalog.sectorOfCategory.get(category.id)?.id === sector?.id)
    .sort((a, b) => Number(b.id === 'desayunos-y-cafe') - Number(a.id === 'desayunos-y-cafe'))
  const categoryCounts = new Map(categories.map((category) => [category.id, 4]))
  const sectorCounts = new Map(catalog.sectors.map((each) => [each.id, 6]))
  const activeCategory = phase >= 2 ? (categories[0]?.id ?? null) : null
  const openNow = phase >= 4
  const selectedPlazaId =
    phase >= 3 ? (catalog.plazaById.get(results[2].plazaId)?.id ?? null) : null
  const count = done ? 1 : ([12, 6, 4, 3, 2][phase] ?? 12)
  // Cada filtro deja a la vista el resultado que le toca, y al escribir queda el que sobrevive.
  const shownPlace = done ? results[4] : (results[Math.max(0, phase - 1)] ?? results[0])

  return (
    <div className={styles.search}>
      <img className={styles.searchMap} src={assetUrl('tutorial/mapa.webp')} alt="" />
      <div className={styles.searchTop}>
        <div className={styles.searchBar}>
          <SearchBar value={shown} onChange={() => {}} />
        </div>
        <FilterBar
          sectors={catalog.sectors}
          sectorCounts={sectorCounts}
          activeSectorId={phase >= 1 ? (sector?.id ?? null) : null}
          onSectorChange={() => {}}
          sectorHref={() => '#'}
          categories={categories}
          categoryCounts={categoryCounts}
          totalCount={42}
          activeCategoryId={activeCategory}
          onCategoryChange={() => {}}
          categoryHref={() => '#'}
          plazas={catalog.plazas}
          puntos={[]}
          selectedPlazaId={selectedPlazaId}
          selectedPuntoId={null}
          activeClaseId={null}
          onElegir={() => {}}
          favoritesCount={0}
          favoritesOnly={false}
          onToggleFavorites={() => {}}
          openNowCount={5}
          openNowOnly={openNow}
          onToggleOpenNow={() => {}}
          filtersActive={phase >= 1}
          onClear={() => {}}
        />
      </div>
      <div className={styles.searchResults}>
        <p className={styles.searchCount}>{t('filters.results', { count })}</p>
        <div className={styles.searchList}>
          <PlaceCard place={shownPlace} onOpen={() => {}} showPlaza compact />
        </div>
      </div>
    </div>
  )
}

function DetailDemo({
  place,
  plaza,
  marks = false,
}: {
  place: PlaceSummary
  plaza: Plaza
  marks?: boolean
}) {
  const reduced = useMediaQuery('(prefers-reduced-motion: reduce)')
  const frameRef = useRef<HTMLDivElement>(null)
  const innerRef = useRef<HTMLDivElement>(null)
  const [ready, setReady] = useState(false)
  const [phase, setPhase] = useState(reduced ? 4 : 0)
  const visitado = marks && phase >= 2

  // Las marcas cuentan una historia corta, en bucle: Guardado, Visitado, las estrellas y el corazón. Las
  // estrellas solo existen con Visitado, y Guardado se queda puesto: nada lo quita.
  useEffect(() => {
    if (!marks) return
    if (reduced) {
      setPhase(4)
      return
    }
    let timers: number[] = []
    const start = () => {
      setPhase(0)
      timers = [1200, 3200, 5400, 7800].map((ms, i) => window.setTimeout(() => setPhase(i + 1), ms))
    }
    start()
    const loop = window.setInterval(start, 10000)
    return () => {
      for (const timer of timers) window.clearTimeout(timer)
      window.clearInterval(loop)
    }
  }, [marks, reduced])

  /*
   * La ficha real mide distinto en cada idioma y con cada dato. Se mide su alto y se desplaza
   * exactamente lo que sobra, para que el final también se vea. En las marcas, el desplazamiento
   * lleva hasta el bloque personal, y además se miden los cuatro puntos que toca el dedo: el marcador
   * y el corazón de arriba, la visita y la cuarta estrella. Así el dedo cae donde está cada control y no donde
   * supone una medida fija. La animación no arranca hasta que las medidas están puestas.
   */
  // biome-ignore lint/correctness/useExhaustiveDependencies: `visitado` no se lee dentro, pero las estrellas solo existen una vez visitado y hay que volver a medir cuando aparecen.
  useLayoutEffect(() => {
    const frame = frameRef.current
    const inner = innerRef.current
    if (!frame || !inner) return
    const medir = () => {
      if (marks) {
        /*
         * Los puntos se miden dentro de la ficha, en sus propias unidades: el dedo vive dentro de
         * la ficha y se mueve con ella, así que da igual el desplazamiento o la escala de la
         * miniatura. La escala se saca comparando el ancho dibujado con el de maquetación, y de
         * paso sirve durante la entrada de la tarjeta.
         */
        const caja = inner.getBoundingClientRect()
        const escala = caja.width / inner.offsetWidth || 1
        const centroDe = (el: Element | null, desvio = 0) => {
          if (!el) return null
          const r = el.getBoundingClientRect()
          return {
            x: Math.round((r.left - caja.left + r.width / 2) / escala) + desvio,
            y: Math.round((r.top - caja.top + r.height / 2) / escala) + desvio,
          }
        }
        const fila = inner.querySelector('[data-visitado]') as HTMLElement | null
        // En los botones de arriba el dedo toca la esquina: en el centro tapaba el icono entero.
        const arriba = (icono: string) =>
          centroDe(inner.querySelector(icono)?.closest('button') ?? null, 12)
        const guardado = arriba('svg.lucide-bookmark')
        const corazon = arriba('svg.lucide-heart')
        // Las estrellas solo existen una vez visitado: se vuelve a medir cuando aparecen.
        const estrellas = centroDe(inner.querySelectorAll('span[data-fill]')[3] ?? null)
        const visita = centroDe(fila?.querySelector('button') ?? null)
        const top = fila ? (fila.getBoundingClientRect().top - caja.top) / escala : 0
        frame.style.setProperty('--marks-scroll', `-${Math.ceil(Math.max(0, top - 42))}px`)
        for (const [nombre, punto] of [
          ['--tap-guardado', guardado],
          ['--tap-corazon', corazon],
          ['--tap-estrellas', estrellas],
          ['--tap-visita', visita],
        ] as const) {
          if (punto) frame.style.setProperty(nombre, `${punto.x}px ${punto.y}px`)
        }
        return
      }
      const visible = frame.clientHeight - 12
      const extra = Math.max(0, inner.getBoundingClientRect().height - visible)
      frame.style.setProperty('--ficha-scroll', `-${Math.ceil(extra / 0.9)}px`)
    }
    medir()
    setReady(true)
    // La letra llega después del primer trazado y puede mover un poco el contenido.
    document.fonts?.ready.then(medir)
    /*
     * La ficha entra deslizándose desde la derecha, y mientras dura el dedo quedaría a un lado.
     * Cuando el deslizamiento termina se vuelve a medir, ya con la ficha quieta.
     */
    inner.addEventListener('animationend', medir)
    const observer = new ResizeObserver(medir)
    observer.observe(frame)
    observer.observe(inner)
    return () => {
      inner.removeEventListener('animationend', medir)
      observer.disconnect()
    }
  }, [marks, visitado])

  const demo = marks
    ? {
        porVisitar: phase >= 1,
        visited: phase >= 2,
        rating: phase >= 3 ? 4 : null,
        favorite: phase >= 4,
        favorites: phase >= 4 ? 13 : 12,
        yours: phase >= 4,
      }
    : undefined

  return (
    <div
      className={styles.fichaFrame}
      data-marks={marks || undefined}
      data-ready={ready || undefined}
      ref={frameRef}
    >
      <div
        className={styles.fichaInner}
        data-marks={marks || undefined}
        data-ready={ready || undefined}
        ref={innerRef}
      >
        <PlaceDetail
          place={place}
          detail={detalleDemo(place.id)}
          plaza={plaza}
          onBack={() => {}}
          onClose={() => {}}
          focusOnMount={false}
          demo={demo}
        />
        {/* En las marcas el dedo va dentro de la ficha: así se mueve con ella y cae sobre su control. */}
        {marks && <span className={`${styles.finger} ${styles.marksFinger}`} />}
      </div>
      {!marks && <span className={`${styles.finger} ${styles.fichaFinger}`} />}
    </div>
  )
}

/**
 * Las estampillas de verdad, ganando una plaza cada vez. Las visitas son de ejemplo, un local
 * cualquiera de cada una de las primeras plazas con estampilla, y no salen de este dibujo.
 */
function ZibataDemo() {
  const catalog = useCatalog()
  const reduced = useMediaQuery('(prefers-reduced-motion: reduce)')
  const visitas = useMemo(
    () =>
      catalog.plazas
        .filter((plaza) => plaza.clase === 'plaza' && plaza.active && estampillaDe(plaza.id))
        .flatMap((plaza) => catalog.places.find((place) => place.plazaId === plaza.id)?.id ?? [])
        .slice(0, 3),
    [catalog],
  )
  // Empieza con una: sin ninguna, la hoja enseña un aviso que al ganar la primera movería todo.
  const [ganadas, setGanadas] = useState(reduced ? visitas.length : 1)

  useEffect(() => {
    if (reduced) {
      setGanadas(visitas.length)
      return
    }
    const id = window.setInterval(
      () => setGanadas((value) => (value % (visitas.length || 1)) + 1),
      2200,
    )
    return () => window.clearInterval(id)
  }, [reduced, visitas])

  const marks = useMemo<Marks>(
    () => ({
      favorites: new Set(),
      ratings: new Map(),
      visits: new Map(visitas.slice(0, ganadas).map((id) => [id, ['2026-01-01']])),
      porVisitar: new Set(),
      interactions: new Map(),
    }),
    [visitas, ganadas],
  )

  return (
    <div className={styles.fichaFrame}>
      <div className={styles.zibata}>
        <p className={styles.zibataTitulo}>
          <ProfileIcon />
          {t('profile.title')}
        </p>
        <Suspense fallback={null}>
          <SellosDemo marks={marks} />
        </Suspense>
      </div>
    </div>
  )
}

function SuggestDemo() {
  const reduced = useMediaQuery('(prefers-reduced-motion: reduce)')
  const [cycle, setCycle] = useState(0)

  useEffect(() => {
    if (reduced) return
    const id = window.setInterval(() => setCycle((value) => value + 1), 9000)
    return () => window.clearInterval(id)
  }, [reduced])

  return (
    <div className={styles.contactFrame}>
      <div className={styles.contactInner} key={cycle}>
        <SuggestForm demo />
      </div>
    </div>
  )
}
