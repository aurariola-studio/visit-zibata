/**
 * La hoja de "Tu Zibatá": cuatro hojas que se pasan con una fila de pestañas y caben en una pantalla.
 *
 *  - Sellos: tu paso por la guía, con las plazas y parques que ya estrenaste como sellos y el resto en gris.
 *  - Podio: tus tres de siempre, como escalones sobre un suelo, con el pastel de su sector.
 *  - Gustos: los sectores que te gustan (favoritos y 4 o 5 estrellas), con el pastel de su sector y los tipos
 *    más repetidos; los demás sectores, como casillas punteadas.
 *  - Lugares: lo que ya visitaste y lo que quieres visitar, por sector.
 *
 * La cabecera y las pestañas no se mueven; el contenido de cada hoja está medido para no necesitar
 * scroll en ningún tamaño de la matriz de pruebas. El orden del podio es interno: en pantalla solo se
 * ve el lugar y sus datos. Las estrellas son tuyas y solo aquí cuentan para ese orden.
 *
 * Vive aparte del botón porque casi nunca se abre: así no viaja en el arranque de la guía.
 */

import { Bookmark, Clock, Heart, MapPin, ThumbsUp, Trophy, X } from 'lucide-react'
import { type CSSProperties, useEffect, useId, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { CategoryIcon } from '../../components/icons/CategoryIcon.tsx'
import { COLOR_DE_CLASE, ICONO_DE_CLASE } from '../../config/palette.ts'
import { sectorVars } from '../../config/sectorColors.ts'
import { useCatalog } from '../../data/CatalogContext.tsx'
import { markedPlace } from '../../data/catalog.ts'
import { type ClaseDeLugar, esPunto } from '../../data/puntos.ts'
import { formatNumber, localized, t, useLocale } from '../../i18n/index.ts'
import { ubicacionDePunto } from '../../lib/cercania.ts'
import { alPulsarEnlace } from '../../lib/navegacion.ts'
import { type InfoTopic, rutaDeInfo, rutaDeLugar } from '../../lib/url-state.ts'
import type { Catalog, Category, PlaceSummary, Plaza, Sector } from '../../types/domain.ts'
import { placeIconName } from '../places/placeIcon.ts'
import { byAffinity, sectorAffinity } from '../ranking/rankPlaces.ts'
import { ESTAMPILLA_ALTO, ESTAMPILLA_ANCHO, estampillaDe } from './estampillas.ts'
import styles from './ProfileSheet.module.css'
import { GIROS, Sello } from './Sello.tsx'
import type { Marks } from './useMarks.ts'
import { useMarks } from './useMarks.ts'

/** El sello postal de la pestaña: el trazo de `postage-stamp` de la librería de íconos, que esta versión de Lucide no trae. */
function IconoSello() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M4.25 3.25h1.19a.75.75 0 0 0 1.5 0h2.37a.75.75 0 0 0 1.5 0h2.38a.75.75 0 0 0 1.5 0h2.37a.75.75 0 0 0 1.5 0h1.19v1a.75.75 0 0 0 0 1.5v2a.75.75 0 0 0 0 1.5v2a.75.75 0 0 0 0 1.5v2a.75.75 0 0 0 0 1.5v2a.75.75 0 0 0 0 1.5v1h-1.19a.75.75 0 0 0-1.5 0h-2.37a.75.75 0 0 0-1.5 0h-2.38a.75.75 0 0 0-1.5 0H6.94a.75.75 0 0 0-1.5 0H4.25v-1a.75.75 0 0 0 0-1.5v-2a.75.75 0 0 0 0-1.5v-2a.75.75 0 0 0 0-1.5v-2a.75.75 0 0 0 0-1.5v-2a.75.75 0 0 0 0-1.5Z" />
      <rect width="9" height="8.5" x="7.5" y="6.5" rx="1" />
      <path d="M8.5 17.75h7" />
    </svg>
  )
}

/** Las hojas, en el orden en que se pasan. Solo la activa enseña su nombre; las demás, el ícono. */
const HOJAS = [
  { id: 'sellos', label: 'profile.tabStamps', Icono: IconoSello },
  { id: 'podio', label: 'profile.tabPodium', Icono: Trophy },
  { id: 'gustos', label: 'profile.tabTastes', Icono: ThumbsUp },
  { id: 'lugares', label: 'profile.tabPlaces', Icono: MapPin },
] as const

type HojaId = (typeof HOJAS)[number]['id']

/** Las páginas de la guía, también aquí: en un teléfono esta hoja es el camino más corto. */
const LINKS = [
  { topic: 'acerca', label: 'about.openShort' },
  { topic: 'privacidad', label: 'about.privacy' },
  { topic: 'sugerir', label: 'about.fix' },
  { topic: 'tutorial', label: 'about.tutorial' },
] as const

/** Cuántos lugares caben en el podio y cuántos gustos se enseñan. */
const TOP = 3
/** Cuántos tipos se nombran en cada sector que te gusta; el resto se cuenta. */
const TIPOS_POR_SECTOR = 3
/** Lugares sin nada: cuántos sectores se asoman y cuántos huecos se piden por sector. La cuadrícula recorta a una fila (3 a 5 columnas según el ancho). */
const SECTORES_VACIOS = 3
const HUECOS_POR_SECTOR = ['a', 'b', 'c', 'd', 'e']
/** Los puestos fijos del podio, para dibujar también los que faltan. */
const PUESTOS = Array.from({ length: TOP }, (_, indice) => indice + 1)

/** Los tipos que dan sello, en el orden en que se enseñan. Escuelas, deporte y comercios no dan sello. */
const CLASES_CON_SELLO = ['plaza', 'parque'] as const satisfies readonly ClaseDeLugar[]
type ClaseConSello = (typeof CLASES_CON_SELLO)[number]

/** Un sello: una plaza o un parque, con el color de su tipo y su borde, si ya lo ganaste y si aún no abrió. */
interface Zone {
  plaza: Plaza
  clase: ClaseConSello
  visited: boolean
  places: number
  upcoming: boolean
}

/** Un lugar de los tuyos, con todo lo que decide su puesto y lo que se enseña en su tarjeta. */
interface Ranked {
  place: PlaceSummary
  sectorId: string | undefined
  rating: number
  favorite: boolean
  opens: number
  last: string
  plazaVisits: number
}

/** Un lugar de la hoja Lugares: visitado, guardado, o las dos cosas. */
interface Lugar {
  place: PlaceSummary
  visitado: boolean
  guardado: boolean
  favorite: boolean
}

interface GrupoDeSector {
  id: string
  label: string
  lugares: Lugar[]
}

interface Journey {
  visitedPlaces: number
  zones: Zone[]
  zonesVisited: number
  /** Cuántos sellos se han ganado de cada tipo, y cuántos hay abiertos, para la línea de progreso. */
  ganadas: Record<ClaseConSello, number>
  abiertas: number
  mine: Ranked[]
  tastes: { sector: Sector; count: number; categorias: Category[] }[]
  lugares: GrupoDeSector[]
}

/** La zona de un local, o su calle si es un punto de interés. */
function dondeEsta(plaza: Plaza | undefined, catalog: Catalog, idioma: 'es' | 'en') {
  if (!plaza || !esPunto(plaza)) return plaza?.name
  return ubicacionDePunto(plaza, catalog, idioma) ?? undefined
}

/**
 * El orden de tus tres, en cascada: primero lo que dijiste a propósito (las estrellas), luego el
 * corazón, después lo que miraste, y al final los desempates.
 */
function byMine(a: Ranked, b: Ranked): number {
  return (
    b.rating - a.rating ||
    Number(b.favorite) - Number(a.favorite) ||
    b.opens - a.opens ||
    b.last.localeCompare(a.last) ||
    b.plazaVisits - a.plazaVisits ||
    a.place.name.localeCompare(b.place.name, 'es')
  )
}

/** Lo que llevas hecho, leído del catálogo vigente: lo que ya no existe no cuenta. */
function useJourney(marks: Marks): Journey {
  const catalog = useCatalog()
  return useMemo(() => {
    const find = (id: string) => catalog.placeById.get(id)
    const exists = (place: PlaceSummary | undefined): place is PlaceSummary => Boolean(place)
    const sectorDe = (giro: string | undefined) =>
      catalog.sectorOfCategory.get(catalog.categoryOfGiro.get(giro ?? '')?.id ?? '')?.id
    const sectorDelLocal = (place: PlaceSummary) => sectorDe(place.giros[0])
    const visited = [...marks.visits.keys()].map(find).filter(exists)

    // El sello depende solo de la clase del lugar (plaza o parque), nunca de cuántos locales tenga. Un parque es un
    // punto con su propio local: visitarlo gana su sello igual que visitar un local de una plaza.
    const visitedZones = new Set(visited.map((place) => place.plazaId))
    const conSello = [...catalog.plazas, ...catalog.puntos].filter((plaza): plaza is Plaza =>
      CLASES_CON_SELLO.some((clase) => clase === plaza.clase),
    )
    const ordenadas = CLASES_CON_SELLO.flatMap((clase) =>
      conSello.filter((plaza) => plaza.clase === clase),
    )
    const zones: Zone[] = ordenadas.map((plaza) => ({
      plaza,
      clase: plaza.clase as ClaseConSello,
      visited: plaza.active && visitedZones.has(plaza.id),
      places: visited.filter((place) => place.plazaId === plaza.id).length,
      // Las que aún no abrieron se enseñan detrás, apagadas: así la hoja dice lo que viene.
      upcoming: !plaza.active,
    }))
    const ganadas = { plaza: 0, parque: 0 }
    for (const zone of zones) if (zone.visited) ganadas[zone.clase] += 1

    // Cuántos locales de cada plaza llevas visitados: el penúltimo desempate.
    const plazaVisits = new Map<string, number>()
    for (const place of visited)
      plazaVisits.set(place.plazaId, (plazaVisits.get(place.plazaId) ?? 0) + 1)

    // Solo cuenta lo que marcas a propósito: abrir una ficha es curiosidad, no que sea de tus tres.
    // Las aperturas quedan solo para desempatar entre lugares ya marcados.
    const marked = [
      ...new Set([...marks.favorites, ...marks.ratings.keys(), ...marks.visits.keys()]),
    ]
      .map(find)
      .filter(exists)

    const mine = marked
      .map((place) => ({
        place,
        sectorId: sectorDelLocal(place),
        rating: marks.ratings.get(place.id) ?? 0,
        favorite: marks.favorites.has(place.id),
        opens: marks.interactions.get(place.id)?.opens ?? 0,
        last: marks.visits.get(place.id)?.at(-1) ?? '',
        plazaVisits: plazaVisits.get(place.plazaId) ?? 0,
      }))
      .sort(byMine)
      .slice(0, TOP)

    /*
     * Para los gustos solo cuentan las marcas que pones a propósito: abrir una ficha es curiosidad, no
     * gusto. Se reusa el mismo cálculo que ordena las pastillas de categoría, con las aperturas vacías.
     */
    const signals = {
      favorites: marks.favorites,
      ratings: marks.ratings,
      interactions: new Map(),
      visits: marks.visits,
      // Querer ir no es gustar: Gustos no cuenta lo guardado.
      porVisitar: new Set<string>(),
    }
    /*
     * Gusto = favorito o 4 y 5 estrellas, un voto por local y en el sector de su primer giro. Haber ido no
     * es gustar (eso ya lo dice Lugares). Se cuenta por sector y no por categoría: con 75 categorías,
     * 20 favoritos casi nunca repiten ninguna, pero sí repiten sector.
     */
    const queGustan = marked.filter(
      (place) => marks.favorites.has(place.id) || (marks.ratings.get(place.id) ?? 0) >= 4,
    )
    const tastes = catalog.sectors
      .map((sector, orden) => {
        const suyos = queGustan.filter((place) => sectorDelLocal(place) === sector.id)
        const porCategoria = new Map<string, number>()
        for (const place of suyos) {
          const id = catalog.categoryOfGiro.get(place.giros[0] ?? '')?.id
          if (id) porCategoria.set(id, (porCategoria.get(id) ?? 0) + 1)
        }
        const categorias = [...porCategoria]
          .sort((a, b) => b[1] - a[1])
          .flatMap(([id]) => catalog.categoryById.get(id) ?? [])
        return { sector, count: suyos.length, categorias, orden }
      })
      .sort((a, b) => b.count - a.count || a.orden - b.orden)

    /*
     * Lugares: lo visitado y lo que falta, por sector. Los sectores van en el mismo orden que en la guía
     * (primero lo que más eliges); dentro de cada uno, lo visitado antes que lo punteado.
     */
    const lugares = new Map<string, Lugar[]>()
    const quieres = [...marks.porVisitar].map(find).filter(exists)
    for (const place of [...visited, ...quieres.filter((p) => !marks.visits.has(p.id))]) {
      const sector = sectorDelLocal(place) ?? ''
      const lista = lugares.get(sector) ?? []
      lista.push({
        place,
        visitado: marks.visits.has(place.id),
        guardado: marks.porVisitar.has(place.id),
        favorite: marks.favorites.has(place.id),
      })
      lugares.set(sector, lista)
    }
    const afinidadDeSector = sectorAffinity(
      signals,
      (id) => markedPlace(catalog, id),
      Date.now(),
      (giro) => sectorDe(giro),
    )
    const sectores = byAffinity(
      [...lugares.keys()].map((id) => ({ id })),
      afinidadDeSector,
    )
    const grupos = sectores.map(({ id }) => {
      const sector = catalog.sectorById.get(id)
      return {
        id,
        label: sector ? localized(sector.label) : t('profile.otherSector'),
        lugares: [...(lugares.get(id) ?? [])].sort(
          (a, b) =>
            Number(b.visitado) - Number(a.visitado) ||
            a.place.name.localeCompare(b.place.name, 'es'),
        ),
      }
    })

    return {
      visitedPlaces: visited.length,
      zones,
      zonesVisited: zones.filter((zone) => zone.visited).length,
      ganadas,
      abiertas: zones.filter((zone) => !zone.upcoming).length,
      mine,
      tastes,
      lugares: grupos,
    }
  }, [catalog, marks])
}

/**
 * El nombre corto de la zona para el sello: "Plaza Luna" se lee "Luna". El nombre completo no se
 * pierde: el mapa y el resto de la guía lo llevan entero, y aquí va en el nombre accesible.
 */
function shortZoneName(name: string): string {
  return name.replace(/^(Plaza|Parque)\s+/i, '')
}

/** La ilustración del lugar dentro de su sello; si aún no tiene, el ícono de su tipo ocupa ese lugar. */
function Ilustracion({ plaza, clase }: { plaza: Plaza; clase: ClaseConSello }) {
  const src = estampillaDe(plaza.id)
  if (!src)
    return (
      <span className={styles.zoneIcon} aria-hidden="true">
        <CategoryIcon name={ICONO_DE_CLASE[clase]} size={24} />
      </span>
    )
  return (
    <img
      className={styles.zoneArt}
      src={src}
      alt=""
      width={ESTAMPILLA_ANCHO}
      height={ESTAMPILLA_ALTO}
      loading="lazy"
      decoding="async"
    />
  )
}

function Sellos({ journey }: { journey: Journey }) {
  const catalog = useCatalog()
  return (
    <>
      {journey.visitedPlaces === 0 && (
        <p className={styles.summary}>
          {t('profile.noVisits', { total: journey.abiertas, places: catalog.places.length })}
        </p>
      )}
      {/* Los sellos son un cuadro, no controles: aquí se mira lo que llevas. Un bloque por tipo; si no caben, esta caja se desplaza. */}
      {/* biome-ignore lint/a11y/noNoninteractiveTabindex: la caja se desplaza cuando los sellos no caben, y con el teclado solo se llega si recibe el foco. */}
      <div className={styles.zonesScroll} tabIndex={0}>
        {CLASES_CON_SELLO.map((clase) => {
          const deLaClase = journey.zones.filter((zone) => zone.clase === clase)
          const abiertas = deLaClase.filter((zone) => !zone.upcoming)
          // Un tipo sin ningún sello en la guía no lleva bloque.
          if (deLaClase.length === 0) return null
          return (
            <section
              key={clase}
              className={styles.zoneGroup}
              style={{ '--sello': COLOR_DE_CLASE[clase] } as CSSProperties}
            >
              <div className={styles.zoneGroupHead}>
                <h4 className={styles.zoneGroupTitle}>{t(`filters.grupo.${clase}`)}</h4>
                <p className={styles.count}>
                  {t('profile.zonesDone', {
                    done: abiertas.filter((zone) => zone.visited).length,
                    total: abiertas.length,
                  })}
                </p>
              </div>
              <ul className={styles.zones} aria-label={t(`filters.grupo.${clase}`)}>
                {deLaClase.map((zone, indice) => (
                  <li
                    key={zone.plaza.id}
                    className={styles.zone}
                    data-visited={zone.visited}
                    data-upcoming={zone.upcoming}
                    title={zone.upcoming ? t('profile.zoneSoon') : zone.plaza.name}
                  >
                    <span
                      className={styles.zoneStamp}
                      style={
                        {
                          '--sello': zone.upcoming
                            ? 'var(--color-border)'
                            : zone.visited
                              ? COLOR_DE_CLASE[zone.clase]
                              : 'var(--color-text-muted)',
                          '--giro': GIROS[indice % GIROS.length],
                        } as CSSProperties
                      }
                    >
                      <Sello relleno={zone.visited} />
                      <span
                        className={styles.zoneBody}
                        data-ilustrada={!zone.upcoming && estampillaDe(zone.plaza.id) !== null}
                      >
                        {zone.upcoming ? (
                          <>
                            <Clock className={styles.zoneIcon} aria-hidden="true" />
                            <span className={styles.zoneName}>{t('profile.zoneSoonShort')}</span>
                          </>
                        ) : (
                          <>
                            <Ilustracion plaza={zone.plaza} clase={zone.clase} />
                            <span className={styles.zoneName}>
                              {shortZoneName(zone.plaza.name)}
                            </span>
                          </>
                        )}
                      </span>
                    </span>
                    <span className="visually-hidden">
                      {zone.visited
                        ? `, ${t('profile.zoneDone')}, ${t('profile.zonePlaces', { count: zone.places })}`
                        : ''}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )
        })}
      </div>
    </>
  )
}

/** Las estampillas con marcas de ejemplo, para el paso de Tu Zibatá del tutorial. */
export function SellosDemo({ marks }: { marks: Marks }) {
  const journey = useJourney(marks)
  return <Sellos journey={journey} />
}

/** Lo que has hecho con ese lugar, en una línea y solo con lo que exista. */
function loQueHiciste(entry: Ranked): string {
  return [
    // Espacio sin salto: la estrella no se queda sola en el renglón de abajo.
    entry.rating > 0 ? `${formatNumber(entry.rating)}\u00a0★` : null,
    entry.favorite ? t('profile.liked') : null,
  ]
    .filter(Boolean)
    .join(' · ')
}

function Podio({
  journey,
  onOpenPlace,
}: {
  journey: Journey
  onOpenPlace: (place: PlaceSummary) => void
}) {
  const catalog = useCatalog()
  const idioma = useLocale()
  return (
    <>
      {journey.mine.length === 0 && <p className={styles.summary}>{t('profile.podiumHint')}</p>}
      <ol className={styles.podio}>
        {journey.mine.map((entry, index) => {
          const { place } = entry
          const plaza = catalog.plazaById.get(place.plazaId)
          return (
            <li
              key={place.id}
              className={styles.puesto}
              data-puesto={index + 1}
              data-saved={entry.favorite}
              style={sectorVars(entry.sectorId) as CSSProperties}
            >
              <a
                className={styles.puestoLink}
                href={rutaDeLugar(place.slug, idioma, import.meta.env.BASE_URL)}
                onClick={alPulsarEnlace(() => onOpenPlace(place))}
                aria-label={`${t('profile.position', {
                  position: index + 1,
                })}${entry.favorite ? `, ${t('profile.liked').toLowerCase()}` : ''}. ${t(
                  'place.openDetail',
                  { name: place.name },
                )}`}
              >
                <span className={styles.puestoNumero} aria-hidden="true">
                  {index + 1}
                </span>
                <span className={styles.puestoIcono} aria-hidden="true">
                  <CategoryIcon name={placeIconName(place, catalog)} size={index === 0 ? 32 : 24} />
                </span>
                <span className={styles.puestoNombre}>{place.name}</span>
                <span className={styles.puestoMeta}>
                  {[dondeEsta(plaza, catalog, idioma), loQueHiciste(entry)]
                    .filter(Boolean)
                    .join(' · ')}
                </span>
              </a>
            </li>
          )
        })}
        {/* Los puestos que faltan, apagados: la hoja enseña su capacidad antes de tener datos. */}
        {PUESTOS.slice(journey.mine.length).map((puesto) => (
          <li
            key={`hueco-${puesto}`}
            className={styles.puesto}
            data-puesto={puesto}
            data-vacio="true"
            aria-hidden="true"
          >
            <span className={styles.puestoNumero}>{puesto}</span>
          </li>
        ))}
      </ol>
    </>
  )
}

/**
 * Gustos: los diez sectores, siempre en la misma casilla y con la misma forma. Los que te gustan van
 * rellenos con su pastel, primero, con cuántos lugares y qué tipos; los demás, punteados y apagados.
 */
function Gustos({ journey }: { journey: Journey }) {
  const hayGustos = journey.tastes.some((taste) => taste.count > 0)
  return (
    <>
      {!hayGustos && <p className={styles.summary}>{t('profile.tastesHint')}</p>}
      {/* biome-ignore lint/a11y/noNoninteractiveTabindex: la caja se desplaza cuando los sectores no caben (en pantallas bajas no caben los diez), y con el teclado solo se llega si recibe el foco. */}
      <div className={styles.zonesScroll} tabIndex={0}>
        <ul className={styles.gustos}>
          {journey.tastes.map(({ sector, count, categorias }) => (
            <li
              key={sector.id}
              className={styles.gusto}
              data-vacio={count === 0}
              // Un sector sin gustos es solo la casilla que se llenará: no se anuncia.
              aria-hidden={count === 0 ? true : undefined}
              style={sectorVars(sector.id) as CSSProperties}
            >
              <span className={styles.gustoIcono} aria-hidden="true">
                <CategoryIcon name={sector.icon} size={28} />
              </span>
              {count > 0 && <span className={styles.gustoCifra}>{formatNumber(count)}</span>}
              <span className={styles.gustoNombre}>{localized(sector.label)}</span>
              {count > 0 && (
                <span className={styles.gustoTipos}>
                  {categorias
                    .slice(0, TIPOS_POR_SECTOR)
                    .map((c) => localized(c.label))
                    .join(', ')}
                  {categorias.length > TIPOS_POR_SECTOR &&
                    ` ${t('profile.moreTastes', { count: categorias.length - TIPOS_POR_SECTOR })}`}
                </span>
              )}
            </li>
          ))}
        </ul>
      </div>
    </>
  )
}

function Lugares({
  journey,
  onOpenPlace,
}: {
  journey: Journey
  onOpenPlace: (place: PlaceSummary) => void
}) {
  const catalog = useCatalog()
  const idioma = useLocale()
  if (journey.lugares.length === 0)
    return (
      <>
        <p className={styles.summary}>{t('profile.placesHint')}</p>
        {/* La hoja final, vacía: los primeros sectores con su fila de huecos lisos. Es solo para ver, no se anuncia ni se pulsa. */}
        <div className={styles.huecos} aria-hidden="true">
          {journey.tastes.slice(0, SECTORES_VACIOS).map(({ sector }) => (
            <section
              key={sector.id}
              className={styles.sector}
              style={sectorVars(sector.id) as CSSProperties}
            >
              <h4 className={styles.sectorTitulo}>{localized(sector.label)}</h4>
              <div className={styles.lugarGrid}>
                {HUECOS_POR_SECTOR.map((hueco) => (
                  <span key={hueco} className={styles.hueco} />
                ))}
              </div>
            </section>
          ))}
        </div>
      </>
    )
  return (
    // biome-ignore lint/a11y/noNoninteractiveTabindex: la caja se desplaza cuando los lugares no caben, y con el teclado solo se llega si recibe el foco.
    <div className={styles.zonesScroll} tabIndex={0}>
      {journey.lugares.map((grupo) => (
        <section
          key={grupo.id}
          className={styles.sector}
          style={sectorVars(grupo.id) as CSSProperties}
        >
          <h4 className={styles.sectorTitulo}>{grupo.label}</h4>
          <ul className={styles.lugarGrid}>
            {grupo.lugares.map(({ place, visitado, guardado, favorite }) => (
              <li key={place.id} className={styles.lugar} data-visitado={visitado}>
                <a
                  className={styles.lugarLink}
                  href={rutaDeLugar(place.slug, idioma, import.meta.env.BASE_URL)}
                  onClick={alPulsarEnlace(() => onOpenPlace(place))}
                >
                  <span className={styles.lugarCirculo}>
                    <CategoryIcon name={placeIconName(place, catalog)} size={22} />
                    {/* El punteado ya dice guardado sin visitar; visitado y guardado lo dice el marcador. */}
                    {visitado && guardado && (
                      <span className={styles.lugarGuardado} aria-hidden="true">
                        <Bookmark fill="currentColor" />
                      </span>
                    )}
                    {favorite && (
                      <span className={styles.lugarCorazon} aria-hidden="true">
                        <Heart fill="currentColor" />
                      </span>
                    )}
                  </span>
                  <span className={styles.lugarNombre}>{place.name}</span>
                  <span className="visually-hidden">
                    {visitado ? `, ${t('marcas.visitado')}` : ''}
                    {guardado ? `, ${t('marcas.porVisitar')}` : ''}
                    {favorite ? `, ${t('profile.liked').toLowerCase()}` : ''}
                  </span>
                </a>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  )
}

interface SheetProps {
  onClose: () => void
  onOpenInfo: (topic: InfoTopic) => void
  onOpenPlace: (place: PlaceSummary) => void
}

export function ProfileSheet({ onClose, onOpenInfo, onOpenPlace }: SheetProps) {
  const baseId = useId()
  const tabsRef = useRef<HTMLDivElement>(null)
  const idioma = useLocale()
  const marks = useMarks()
  const journey = useJourney(marks)
  const [hoja, setHoja] = useState<HojaId>('sellos')
  const tabId = (id: HojaId) => `${baseId}-tab-${id}`
  const panelId = (id: HojaId) => `${baseId}-panel-${id}`

  // Al abrir, el foco entra en la pestaña activa: quien navega con teclado sabe dónde está y con las
  // flechas cambia de hoja. Escape la cierra desde cualquier parte, como las demás.
  useEffect(() => {
    tabsRef.current?.querySelector<HTMLButtonElement>('[aria-selected="true"]')?.focus()
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [onClose])

  const porTeclado = (event: React.KeyboardEvent<HTMLDivElement>) => {
    const indice = HOJAS.findIndex((item) => item.id === hoja)
    let destino = indice
    if (event.key === 'ArrowLeft') destino = (indice + HOJAS.length - 1) % HOJAS.length
    else if (event.key === 'ArrowRight') destino = (indice + 1) % HOJAS.length
    else if (event.key === 'Home') destino = 0
    else if (event.key === 'End') destino = HOJAS.length - 1
    else return
    event.preventDefault()
    const siguiente = HOJAS[destino]
    if (!siguiente) return
    setHoja(siguiente.id)
    tabsRef.current?.querySelector<HTMLButtonElement>(`#${tabId(siguiente.id)}`)?.focus()
  }

  // La línea fina de arriba: lo ganado de cada tipo sobre todo lo abierto. Sin cifras en pantalla.
  const total = Math.max(1, journey.abiertas)
  const ancho = (ganadas: number) => `${Math.min(100, Math.round((ganadas / total) * 1000) / 10)}%`

  // Igual que las hojas de información: fuera del panel, para que el velo cubra toda la pantalla y no
  // dependa del contexto de apilamiento de la barra superior (antes, además, su desenfoque anclaba aquí
  // un `position: fixed`).
  return createPortal(
    <div className={styles.veil}>
      <button
        type="button"
        className={styles.veilButton}
        aria-label={t('about.close')}
        onClick={onClose}
      />
      <div className={styles.sheet} role="dialog" aria-modal="true" aria-labelledby="profile-title">
        <div className={styles.head}>
          <h2 id="profile-title" className={styles.title}>
            {t('profile.title')}
          </h2>
          <button
            type="button"
            className={styles.close}
            onClick={onClose}
            aria-label={t('about.close')}
          >
            <X aria-hidden="true" />
          </button>
        </div>

        <div
          className={styles.progreso}
          role="progressbar"
          aria-label={t('profile.progress')}
          aria-valuemin={0}
          aria-valuemax={journey.abiertas}
          aria-valuenow={journey.zonesVisited}
          aria-valuetext={t('profile.zonesDone', {
            done: journey.zonesVisited,
            total: journey.abiertas,
          })}
        >
          <span style={{ width: ancho(journey.ganadas.plaza), background: COLOR_DE_CLASE.plaza }} />
          <span
            style={{ width: ancho(journey.ganadas.parque), background: COLOR_DE_CLASE.parque }}
          />
        </div>

        <div
          ref={tabsRef}
          className={styles.tabs}
          role="tablist"
          aria-label={t('profile.tabs')}
          onKeyDown={porTeclado}
        >
          {HOJAS.map(({ id, label, Icono }) => (
            <button
              key={id}
              type="button"
              role="tab"
              id={tabId(id)}
              className={styles.tab}
              aria-label={t(label)}
              aria-selected={hoja === id}
              aria-controls={panelId(id)}
              tabIndex={hoja === id ? 0 : -1}
              onClick={() => setHoja(id)}
            >
              <Icono aria-hidden="true" />
              {hoja === id && <span>{t(label)}</span>}
            </button>
          ))}
        </div>

        <div
          className={styles.panel}
          role="tabpanel"
          id={panelId(hoja)}
          aria-labelledby={tabId(hoja)}
          // biome-ignore lint/a11y/noNoninteractiveTabindex: el panel solo se desplaza como respaldo; con este tope de tabulación ese caso sigue siendo alcanzable con el teclado.
          tabIndex={0}
        >
          {hoja === 'sellos' && <Sellos journey={journey} />}
          {hoja === 'podio' && <Podio journey={journey} onOpenPlace={onOpenPlace} />}
          {hoja === 'gustos' && <Gustos journey={journey} />}
          {hoja === 'lugares' && <Lugares journey={journey} onOpenPlace={onOpenPlace} />}
        </div>

        <nav className={styles.links} aria-label={t('about.moreLabel')}>
          {LINKS.map((link) => (
            <a
              key={link.topic}
              className={styles.link}
              href={rutaDeInfo(link.topic, idioma, import.meta.env.BASE_URL)}
              onClick={alPulsarEnlace(() => onOpenInfo(link.topic))}
            >
              {t(link.label)}
            </a>
          ))}
        </nav>
      </div>
    </div>,
    document.body,
  )
}
