/** Datos derivados del estado: resultados, conteos por plaza y qué muestra el panel. */

import { useDeferredValue, useEffect, useMemo, useRef } from 'react'
import { usePlaceDetails } from '../data/CatalogContext.tsx'
import { markedPlace } from '../data/catalog.ts'
import { esPunto } from '../data/puntos.ts'
import { useFavorites } from '../features/favorites/useFavorites.ts'
import {
  applyFilters,
  categoriesOf,
  countByCategory,
  countByPlaza,
  countBySector,
  hasActiveFilters,
  pinesDeComercios,
  sectorsOf,
} from '../features/filters/filters.ts'
import { useZonedNow } from '../features/places/OpenStatus.tsx'
import { preferences } from '../features/ranking/preferences.ts'
import { byAffinity, categoryAffinity, sectorAffinity } from '../features/ranking/rankPlaces.ts'
import { usePersonalOrder } from '../features/ranking/usePersonalOrder.ts'
import { createSearchIndex } from '../features/search/searchIndex.ts'
import { estaAbierto } from '../lib/estado.ts'
import { registrar } from '../lib/eventos.ts'
import { searchTerms } from '../lib/text.ts'
import type { Catalog, PlaceSummary, Plaza } from '../types/domain.ts'
import { useAppDispatch, useAppState } from './AppStateContext.tsx'

export type PanelMode =
  | { kind: 'idle' }
  | { kind: 'explore' }
  | { kind: 'results'; places: PlaceSummary[] }
  | { kind: 'plaza'; plaza: Plaza; places: PlaceSummary[] }
  | { kind: 'place'; place: PlaceSummary; plaza: Plaza; fromResults: boolean }

export function useExperience(catalog: Catalog) {
  const state = useAppState()
  const dispatch = useAppDispatch()
  const favorites = useFavorites()
  const detalles = usePlaceDetails()
  const descripciones = detalles.status === 'ready' ? detalles.byId : undefined
  // Se rehace cuando llegan las descripciones: hasta entonces se busca por nombre, giro y plaza.
  const searchIndex = useMemo(
    () => createSearchIndex(catalog, descripciones),
    [catalog, descripciones],
  )
  const query = useDeferredValue(state.searchQuery)
  const hasQuery = searchTerms(query).length > 0
  /**
   * La zona elegida acota también la búsqueda: buscar con Plaza Luna abierta mira dentro de Plaza
   * Luna, que es lo que se espera de un filtro. El estado vacío ofrece la salida cuando ahí no hay
   * nada, "Buscar en toda la guía", que suelta la zona y repite la búsqueda.
   */
  const scopedPlazaId = state.selectedPlazaId

  // El reloj compartido de OpenStatus, no uno nuevo: avanza al cambiar el minuto, así que el filtro
  // y el orden se reevalúan solos cuando un local abre o cierra mientras alguien mira la guía.
  const ahora = useZonedNow()

  const filtersActive = hasActiveFilters({
    query,
    categoryId: state.activeCategoryId,
    sectorId: state.activeSectorId,
    claseId: state.activeClaseId,
    favoritesOnly: state.favoritesOnly,
    openNowOnly: state.openNowOnly,
  })

  /**
   * Todos los que cumplen los filtros en Zibatá. La zona no entra aquí, porque el mapa sigue
   * contando en todo el mapa: un 0 fuera de la zona elegida diría que no hay nada, y sí hay. Además,
   * pulsar esa zona la abre con el mismo filtro, así que el marcador es otra puerta.
   */
  const everywhere = useMemo(
    () =>
      applyFilters(
        catalog,
        searchIndex,
        {
          query,
          categoryId: state.activeCategoryId,
          sectorId: state.activeSectorId,
          claseId: state.activeClaseId,
          plazaId: null,
          favoritesOnly: state.favoritesOnly,
          openNowOnly: state.openNowOnly,
        },
        favorites.ids,
        ahora,
      ),
    [
      catalog,
      searchIndex,
      query,
      state.activeCategoryId,
      state.activeSectorId,
      state.activeClaseId,
      state.favoritesOnly,
      state.openNowOnly,
      favorites.ids,
      ahora,
    ],
  )

  /** Lo que se lista y se cuenta: lo de Zibatá, acotado a la zona elegida si hay una. */
  const matching = useMemo(
    () =>
      scopedPlazaId ? everywhere.filter((place) => place.plazaId === scopedPlazaId) : everywhere,
    [everywhere, scopedPlazaId],
  )

  const pinesPropios = useMemo(
    () => pinesDeComercios(catalog, state.activeClaseId),
    [catalog, state.activeClaseId],
  )

  const matchCounts = useMemo(
    () => (filtersActive ? countByPlaza(everywhere, pinesPropios) : null),
    [filtersActive, everywhere, pinesPropios],
  )

  // Conteo por categoría con los demás filtros aplicados (búsqueda, favoritos y plaza seleccionada, sin la
  // propia categoría): así cada pastilla anuncia exactamente los resultados que dará al pulsarla.
  /** Los lugares que cuentan las pastillas: los mismos filtros menos la categoría. */
  const forChips = useMemo(
    () =>
      applyFilters(
        catalog,
        searchIndex,
        {
          query,
          categoryId: null,
          sectorId: state.activeSectorId,
          claseId: state.activeClaseId,
          plazaId: scopedPlazaId,
          favoritesOnly: state.favoritesOnly,
          openNowOnly: state.openNowOnly,
        },
        favorites.ids,
        ahora,
      ),
    [
      catalog,
      searchIndex,
      query,
      scopedPlazaId,
      state.activeSectorId,
      state.activeClaseId,
      state.favoritesOnly,
      state.openNowOnly,
      favorites.ids,
      ahora,
    ],
  )
  const categoryCounts = useMemo(() => countByCategory(forChips, catalog), [forChips, catalog])

  /**
   * El sector que se ve elegido: el de su página o el de la categoría elegida, que lo implica. Los dos
   * no se guardan a la vez en el estado, pero a la vista sí cuentan los dos.
   */
  const effectiveSectorId =
    state.activeSectorId ??
    (state.activeCategoryId
      ? (catalog.sectorOfCategory.get(state.activeCategoryId)?.id ?? null)
      : null)

  /**
   * Lo que tiene el tipo de lugar elegido: sus sectores y sus categorías. El tipo y la categoría se suman, así que
   * ofrecer una categoría que ese tipo no tiene (cafés entre las escuelas) solo llevaba a "Sin resultados".
   */
  const delTipo = useMemo(() => {
    const lugares =
      state.activeClaseId === null
        ? catalog.places
        : catalog.places.filter(
            (place) => catalog.plazaById.get(place.plazaId)?.clase === state.activeClaseId,
          )
    return {
      sectores: new Set(lugares.flatMap((place) => sectorsOf(place, catalog))),
      categorias: new Set(lugares.flatMap((place) => categoriesOf(place, catalog))),
    }
  }, [catalog, state.activeClaseId])

  // Al cambiar de tipo, lo elegido que ese tipo no tiene se suelta en vez de dejar la pantalla vacía.
  useEffect(() => {
    if (state.activeClaseId === null) return
    if (state.activeCategoryId && !delTipo.categorias.has(state.activeCategoryId))
      dispatch({ type: 'setCategory', categoryId: null })
    else if (state.activeSectorId && !delTipo.sectores.has(state.activeSectorId))
      dispatch({ type: 'setSector', sectorId: null })
  }, [state.activeClaseId, state.activeCategoryId, state.activeSectorId, delTipo, dispatch])

  /**
   * Lo que esta persona suele elegir, por sector y por categoría. La foto se renueva al cambiar de nivel
   * o de zona, no al marcar algo: las pastillas no se mueven bajo el dedo.
   */
  // biome-ignore lint/correctness/useExhaustiveDependencies: el sector y la zona no se leen, marcan cuándo renovar la foto.
  const gustos = useMemo(() => {
    const signals = preferences.read()
    const now = Date.now()
    const lugar = (id: string) => markedPlace(catalog, id)
    const categoria = (giro: string) => catalog.categoryOfGiro.get(giro)
    return {
      sectores: sectorAffinity(signals, lugar, now, (giro) => categoria(giro)?.sectorId),
      categorias: categoryAffinity(signals, lugar, now, (giro) => categoria(giro)?.id),
    }
  }, [catalog, effectiveSectorId, state.selectedPlazaId])

  /**
   * Los sectores con algún lugar activo, y solo si hay dos o más: con uno solo la fila de sectores sería
   * un botón único que no lleva a ningún otro sitio. Primero lo que más elige esta persona.
   */
  const visibleSectors = useMemo(() => {
    const visible = catalog.sectors.filter((sector) => delTipo.sectores.has(sector.id))
    return visible.length >= 2 ? byAffinity(visible, gustos.sectores) : []
  }, [catalog, gustos, delTipo])

  /** Los lugares que cuentan los sectores: los mismos filtros menos la categoría y el propio sector. */
  const forSectors = useMemo(
    () =>
      visibleSectors.length === 0
        ? []
        : applyFilters(
            catalog,
            searchIndex,
            {
              query,
              categoryId: null,
              sectorId: null,
              claseId: state.activeClaseId,
              plazaId: scopedPlazaId,
              favoritesOnly: state.favoritesOnly,
              openNowOnly: state.openNowOnly,
            },
            favorites.ids,
            ahora,
          ),
    [
      catalog,
      searchIndex,
      query,
      scopedPlazaId,
      state.activeClaseId,
      state.favoritesOnly,
      state.openNowOnly,
      favorites.ids,
      ahora,
      visibleSectors,
    ],
  )
  const sectorCounts = useMemo(() => countBySector(forSectors, catalog), [forSectors, catalog])

  /**
   * Cuántos están abiertos ahora dentro del ámbito actual, **sin** contar el propio filtro de
   * abiertos. Es lo que la pastilla anuncia: los resultados que dará al pulsarla, no los que ya
   * está dando. Con el filtro puesto el número no cambia, que es lo que deja ver cuántos se
   * quedaron fuera.
   *
   * Pregunta por `estaAbierto` y no por el horario a secas, igual que el filtro. Si cada uno
   * preguntara por su cuenta, la pastilla anunciaría un resultado más de los que da: un local en
   * obra tiene su horario de siempre, así que el horario dice "abierto" y el filtro lo deja fuera.
   */
  const openNowCount = useMemo(
    () => forChips.filter((place) => estaAbierto(place, ahora)).length,
    [forChips, ahora],
  )
  /**
   * "Todo" cuenta lugares, no giros: un local con dos giros reales aparece en dos categorías, pero
   * sigue siendo un lugar.
   */
  const totalCount = forChips.length

  /**
   * Solo categorías con algún lugar activo (nunca pastillas que no llevan a nada) y, si esta persona
   * ya marcó cosas, en el orden en que suele elegir: lo que más le gusta, primero.
   */
  const rankedCategories = useMemo(() => {
    return byAffinity(
      catalog.categories.filter((category) => delTipo.categorias.has(category.id)),
      gustos.categorias,
    )
  }, [catalog, gustos, delTipo])
  // Con un sector elegido, solo sus categorías (y solo cuando hay sectores que elegir).
  const visibleCategories = useMemo(
    () =>
      visibleSectors.length === 0 || effectiveSectorId === null
        ? rankedCategories
        : rankedCategories.filter((category) => category.sectorId === effectiveSectorId),
    [rankedCategories, visibleSectors, effectiveSectorId],
  )

  const placeCounts = useMemo(
    () =>
      new Map(
        catalog.plazas.map((plaza) => [plaza.id, catalog.placesByPlaza.get(plaza.id)?.length ?? 0]),
      ),
    [catalog],
  )

  const selectedPlaza = state.selectedPlazaId
    ? catalog.plazaById.get(state.selectedPlazaId)
    : undefined
  const selectedPlace = state.selectedPlaceId
    ? catalog.placeById.get(state.selectedPlaceId)
    : undefined

  // Lista que se ve al navegar (plaza o resultados). La zona y la búsqueda se combinan en `matching`;
  // sin ningún filtro, la plaza muestra su orden curado. Con texto manda la relevancia.
  const browsing = useMemo(
    () =>
      selectedPlaza && !filtersActive
        ? (catalog.placesByPlaza.get(selectedPlaza.id) ?? [])
        : matching,
    [catalog, selectedPlaza, filtersActive, matching],
  )
  const personal = usePersonalOrder(
    browsing,
    catalog,
    `${selectedPlaza?.id ?? ''}|${state.activeCategoryId ?? ''}|${state.favoritesOnly}|${hasQuery}`,
  )
  const listed = hasQuery ? browsing : personal

  /*
   * La búsqueda se cuenta cuando se asienta (la persona deja de escribir), una vez por texto, y solo
   * como "con resultados" o "sin resultados": el texto no sale de este componente (ver lib/eventos.ts).
   */
  const ultimaBusqueda = useRef('')
  const hallazgos = matching.length
  useEffect(() => {
    if (!hasQuery || query === ultimaBusqueda.current) return
    const reloj = window.setTimeout(() => {
      ultimaBusqueda.current = query
      registrar('busqueda', hallazgos > 0 ? 'con-resultados' : 'sin-resultados')
    }, 1500)
    return () => window.clearTimeout(reloj)
  }, [hasQuery, query, hallazgos])

  // Cada ficha abierta alimenta el orden personal (solo en este dispositivo).
  useEffect(() => {
    if (selectedPlace) preferences.recordOpen(selectedPlace.id)
  }, [selectedPlace])

  // Cada punto de interés en el mapa lleva el nombre y el ícono de su negocio; sin negocio visible no se dibuja.
  const puntosEnMapa = useMemo(
    () =>
      catalog.puntos.flatMap((punto) => {
        const place = catalog.placesByPlaza.get(punto.id)?.[0]
        return place
          ? [
              {
                id: punto.id,
                placeId: place.id,
                slug: place.slug,
                name: place.name,
                clase: punto.clase,
                lat: punto.coordinates.lat,
                lng: punto.coordinates.lng,
              },
            ]
          : []
      }),
    [catalog],
  )

  // El mismo arreglo mientras no cambie el tipo: el mapa rehace sus marcadores cuando cambia.
  const puntosDelMapa = useMemo(
    () => (pinesPropios.length ? [...puntosEnMapa, ...pinesPropios] : puntosEnMapa),
    [puntosEnMapa, pinesPropios],
  )

  const panel: PanelMode = useMemo(() => {
    if (selectedPlace) {
      const plaza = catalog.plazaById.get(selectedPlace.plazaId)
      if (plaza)
        return {
          kind: 'place',
          place: selectedPlace,
          plaza,
          fromResults: state.placeOrigin === 'results',
        }
    }
    // Buscando, los resultados mandan aunque haya una plaza abierta, ya acotados a ella.
    if (selectedPlaza && !hasQuery)
      return { kind: 'plaza', plaza: selectedPlaza, places: [...listed] }
    if (filtersActive) return { kind: 'results', places: [...listed] }
    if (state.listOpen) return { kind: 'explore' }
    return { kind: 'idle' }
  }, [
    catalog,
    selectedPlace,
    selectedPlaza,
    hasQuery,
    filtersActive,
    listed,
    state.listOpen,
    state.placeOrigin,
  ])

  const selectedPuntoId = panel.kind === 'place' && esPunto(panel.plaza) ? panel.plaza.id : null
  // Con la ficha abierta de un negocio con pin propio, el mapa elige ese pin y no su zona, igual que con un punto.
  const pinAbierto =
    panel.kind === 'place' ? pinesPropios.find((pin) => pin.placeId === panel.place.id) : undefined

  return {
    state,
    favorites,
    filtersActive,
    /** Lo que hay en la lista con el ámbito actual (plaza abierta o no) y los filtros aplicados. */
    visibleCount: browsing.length,
    matching,
    matchCounts,
    placeCounts,
    categoryCounts,
    openNowCount,
    totalCount,
    visibleCategories,
    rankedCategories,
    visibleSectors,
    sectorCounts,
    effectiveSectorId,
    panel,
    activePlazas: catalog.plazas.filter((plaza) => plaza.active),
    puntosEnMapa,
    selectedPuntoId,
    /** Lo que dibuja el mapa: los puntos de interés y, con Súper o Bancos, los pines propios. */
    mapa: {
      puntos: puntosDelMapa,
      puntoElegido: pinAbierto?.id ?? selectedPuntoId,
      zonaElegida: pinAbierto ? null : state.selectedPlazaId,
    },
  }
}
