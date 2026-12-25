/** Lo que esta persona lleva marcado en este dispositivo: favoritos, notas, visitas, por visitar y fichas abiertas. */
import { useSyncExternalStore } from 'react'
import { useFavorites } from '../favorites/useFavorites.ts'
import { porVisitarStore } from '../marcas/porVisitarStore.ts'
import { interactionsStore } from '../ranking/preferences.ts'
import { useRatings } from '../ratings/useRatings.ts'
import { useVisits } from '../visits/useVisits.ts'

/*
 * `ProfileButton` está montado siempre y llama a esto, así que cada almacén tiene al menos un
 * suscriptor desde que arranca la guía. Importa: un almacén sin suscriptores no oye el evento `storage`
 * de otra pestaña, conserva su caché y la siguiente escritura pisaría lo que la otra marcó.
 */
export function useMarks() {
  const favorites = useFavorites()
  const { ratings } = useRatings()
  const { visits } = useVisits()
  const porVisitar = useSyncExternalStore(
    porVisitarStore.subscribe,
    porVisitarStore.read,
    () => porVisitarStore.empty,
  )
  const interactions = useSyncExternalStore(
    interactionsStore.subscribe,
    interactionsStore.read,
    () => interactionsStore.empty,
  )
  return { favorites: favorites.ids, ratings, visits, porVisitar, interactions }
}

export type Marks = ReturnType<typeof useMarks>
