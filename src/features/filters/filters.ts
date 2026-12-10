import { CATEGORIAS_DE_CLASE, type ClaseFiltrable, esPunto } from '../../data/puntos.ts'
import { estaAbierto } from '../../lib/estado.ts'
import type { ZonedMoment } from '../../lib/hours.ts'
import { searchTerms } from '../../lib/text.ts'
import type { Catalog, PlaceSummary } from '../../types/domain.ts'
import { allGiroIds } from '../places/placeIcon.ts'
import type { SearchIndex } from '../search/searchIndex.ts'

export interface Filters {
  query: string
  categoryId: string | null
  /**
   * Un sector entero ("Salud"). Lo pone la página del sector; elegir una categoría lo deja en `null`
   * porque la categoría ya lo implica, así que los dos no se contradicen.
   */
  sectorId: string | null
  /** Una clase entera de lugares: los locales de las zonas y puntos de esa clase (ver `esDeClase`). */
  claseId: ClaseFiltrable | null
  /** Plaza activa: la seleccionada en el mapa o en el filtro de plazas. */
  plazaId: string | null
  favoritesOnly: boolean
  /**
   * Solo lo que está abierto en este momento.
   *
   * Deja fuera los once locales sin horario publicado. Es deliberado: el filtro dice "abierto
   * ahora", y de esos no se sabe. Colarlos sería afirmar algo que la guía no tiene, y esconderlos
   * del resto de la guía por no tener el dato sería castigar al negocio por un hueco nuestro, así
   * que solo desaparecen mientras el filtro está puesto.
   *
   * También deja fuera los cerrados temporalmente, aunque su horario diga que a esta hora abren.
   * Esa es la razón de que pregunte por `estaAbierto` y no por el horario a secas.
   */
  openNowOnly: boolean
}

export const EMPTY_FILTERS: Filters = {
  query: '',
  categoryId: null,
  sectorId: null,
  claseId: null,
  plazaId: null,
  favoritesOnly: false,
  openNowOnly: false,
}

/**
 * Las categorías en las que aparece un local: las de todos sus giros, sin repetir. Un giro del final
 * de la lista se ve menos, pero es igual de cierto: si Castore hace ramen, tiene que salir al
 * filtrar Asiática.
 */
export function categoriesOf(place: PlaceSummary, catalog: Catalog): string[] {
  return [
    ...new Set(
      allGiroIds(place)
        .map((giro) => catalog.categoryOfGiro.get(giro)?.id)
        .filter((id): id is string => id !== undefined),
    ),
  ]
}

/** Los sectores en los que aparece un local: los de sus categorías, sin repetir. */
export function sectorsOf(place: PlaceSummary, catalog: Catalog): string[] {
  return [
    ...new Set(
      categoriesOf(place, catalog)
        .map((id) => catalog.sectorOfCategory.get(id)?.id)
        .filter((id): id is string => id !== undefined),
    ),
  ]
}

export function esDeClase(place: PlaceSummary, catalog: Catalog, clase: ClaseFiltrable): boolean {
  const categorias = CATEGORIAS_DE_CLASE[clase]
  return categorias
    ? categoriesOf(place, catalog).some((id) => categorias.includes(id))
    : catalog.plazaById.get(place.plazaId)?.clase === clase
}

/**
 * Cada negocio de un tipo que está dentro de una zona de otro tipo lleva además su propio pin en el mapa, con o sin
 * filtro: con solo los de punto propio parecía que había un banco en todo Zibatá (propietario, 2026-12-10). Es solo
 * dibujo, el negocio sigue siendo de su zona. El que no tiene ubicación propia se queda en el pin de ella.
 */
export function pinesDeComercios(catalog: Catalog) {
  const clases = Object.keys(CATEGORIAS_DE_CLASE) as ClaseFiltrable[]
  const pines = catalog.places.flatMap((place) => {
    const zona = catalog.plazaById.get(place.plazaId)
    if (!place.location || !zona || esPunto(zona)) return []
    const clase = clases.find((candidata) => esDeClase(place, catalog, candidata))
    // En una zona de su mismo tipo (la universidad en su campus), el pin de la zona ya lo dice.
    if (!clase || clase === zona.clase) return []
    const { lat, lng } = place.location
    return [
      {
        id: `pin-${place.id}`,
        placeId: place.id,
        slug: place.slug,
        name: place.name,
        clase,
        lat,
        lng,
      },
    ]
  })
  // Los bancos primero: cuando dos se enciman se ve uno, y de ellos hay menos.
  return pines.sort((a, b) => Number(b.clase === 'banco') - Number(a.clase === 'banco'))
}

/** Filtros que reducen la lista (la plaza no cuenta: seleccionarla es navegar, no filtrar). */
export function hasActiveFilters(
  filters: Pick<
    Filters,
    'query' | 'categoryId' | 'sectorId' | 'claseId' | 'favoritesOnly' | 'openNowOnly'
  >,
): boolean {
  return (
    searchTerms(filters.query).length > 0 ||
    filters.categoryId !== null ||
    filters.sectorId !== null ||
    filters.claseId !== null ||
    filters.favoritesOnly ||
    filters.openNowOnly
  )
}

/**
 * Aplica búsqueda + categoría + favoritos + abierto ahora (+ plaza si se indica). Con búsqueda
 * activa los resultados van por relevancia; sin ella, en el orden curado del catálogo.
 *
 * `now` entra como parámetro y no se lee del reloj aquí para que la función siga siendo pura: es lo
 * que permite probar "abierto a las 14:00 de un martes" sin tocar el reloj del sistema.
 */
export function applyFilters(
  catalog: Catalog,
  searchIndex: SearchIndex,
  filters: Filters,
  favoriteIds: ReadonlySet<string> = new Set(),
  now?: ZonedMoment,
): PlaceSummary[] {
  const ranked = searchIndex.search(filters.query)
  const candidates =
    ranked === null
      ? catalog.places
      : ranked
          .map((id) => catalog.placeById.get(id))
          .filter((place): place is PlaceSummary => place !== undefined)

  const matching = candidates.filter(
    (place) =>
      (filters.categoryId === null || categoriesOf(place, catalog).includes(filters.categoryId)) &&
      (filters.sectorId === null || sectorsOf(place, catalog).includes(filters.sectorId)) &&
      (filters.plazaId === null || place.plazaId === filters.plazaId) &&
      (filters.claseId === null || esDeClase(place, catalog, filters.claseId)) &&
      (!filters.favoritesOnly || favoriteIds.has(place.id)) &&
      (!filters.openNowOnly || (now !== undefined && estaAbierto(place, now))),
  )

  /*
   * Sin texto, la categoría elegida hace de consulta, con la misma regla que la búsqueda: primero
   * los locales que la llevan de primer giro y después los que la llevan de segundo. Con texto ya
   * lo ordenó el índice, y volver a ordenar aquí desharía su trabajo.
   */
  if (ranked !== null || filters.categoryId === null) return matching
  const categoryId = filters.categoryId
  return [...matching].sort(
    (a, b) =>
      positionOfCategory(a, catalog, categoryId) - positionOfCategory(b, catalog, categoryId),
  )
}

/** Posición del primer giro del local que cae en esa categoría. */
function positionOfCategory(place: PlaceSummary, catalog: Catalog, categoryId: string): number {
  const giros = allGiroIds(place)
  for (const [index, giro] of giros.entries())
    if (catalog.categoryOfGiro.get(giro)?.id === categoryId) return index
  return giros.length
}

export function countByPlaza(
  places: readonly PlaceSummary[],
  pines: readonly { id: string; placeId: string }[] = [],
): Map<string, number> {
  const propio = new Map(pines.map((pin) => [pin.placeId, pin.id]))
  // Una zona cuenta lo mismo que enseña su lista. Si todo lo que cumple ya tiene pin propio, no suma nada y se atenúa.
  const suman = new Set(
    places.filter((place) => !propio.has(place.id)).map((place) => place.plazaId),
  )
  const counts = new Map<string, number>()
  for (const place of places) {
    const pin = propio.get(place.id)
    if (pin) counts.set(pin, 1)
    if (suman.has(place.plazaId)) counts.set(place.plazaId, (counts.get(place.plazaId) ?? 0) + 1)
  }
  return counts
}

/** Nº de lugares por sector dentro de un conjunto: un local de dos sectores cuenta en los dos. */
export function countBySector(
  places: readonly PlaceSummary[],
  catalog: Catalog,
): Map<string, number> {
  const counts = new Map<string, number>()
  for (const place of places)
    for (const sector of sectorsOf(place, catalog))
      counts.set(sector, (counts.get(sector) ?? 0) + 1)
  return counts
}

/** Nº de lugares por categoría dentro de un conjunto (para las pastillas de filtro). */
export function countByCategory(
  places: readonly PlaceSummary[],
  catalog: Catalog,
): Map<string, number> {
  const counts = new Map<string, number>()
  for (const place of places)
    for (const category of categoriesOf(place, catalog))
      counts.set(category, (counts.get(category) ?? 0) + 1)
  return counts
}
