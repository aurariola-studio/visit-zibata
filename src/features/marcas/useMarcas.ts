/** Las marcas de un local como estado de React. Los gestos que las cambian viven en `marcas.ts`. */
import { useSyncExternalStore } from 'react'
import { esVisitado, visitsStore } from '../visits/useVisits.ts'
import { porVisitarStore } from './porVisitarStore.ts'

/** Boolean y no el mapa entero: el componente solo se vuelve a pintar si ESTE local cambia. */
export function useVisitado(placeId: string): boolean {
  return useSyncExternalStore(
    visitsStore.subscribe,
    () => esVisitado(placeId),
    () => false,
  )
}

export function usePorVisitar(placeId: string): boolean {
  return useSyncExternalStore(
    porVisitarStore.subscribe,
    () => porVisitarStore.read().has(placeId),
    () => false,
  )
}
