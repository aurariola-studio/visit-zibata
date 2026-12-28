/**
 * El aviso de las marcas, con su Deshacer. El corazón y las estrellas son de un lugar visitado, y de ahí
 * salen los dos únicos gestos que cambian algo que la persona no tocó, que son los que avisan:
 *  - quitar Visitado se lleva el corazón y las estrellas,
 *  - poner el corazón en un local sin visitar lo marca Visitado.
 * Guardado no participa: ningún gesto lo mueve.
 *
 * Uno solo a la vez: si llega otro mientras el anterior sigue a la vista, el aviso pasa al nuevo y
 * Deshacer solo devuelve el último. Lo anterior ya está hecho y se queda hecho.
 *
 * El cambio no espera al aviso: ya se aplicó y se guardó cuando este aparece. Si la persona cierra
 * la guía dentro de la ventana, queda aplicado.
 */
import { useSyncExternalStore } from 'react'
import { esVisitado } from '../visits/useVisits.ts'
import { type Copia, ponerCorazon, quitarVisitado, restaurar } from './marcas.ts'

export interface Aviso {
  /** Cambia con cada aviso, para que el temporizador arranque de nuevo aunque sea el mismo local. */
  id: number
  placeId: string
  /** Qué texto lleva; lo elige `AvisoDeMarcas`. */
  tipo: 'quitado' | 'corazon'
  /** Solo en `quitado`: lo que se borró, para el texto. */
  copia: Copia | null
  deshacer: () => void
}

let actual: Aviso | null = null
let siguiente = 1
const oyentes = new Set<() => void>()

function poner(aviso: Aviso | null): void {
  actual = aviso
  for (const oyente of oyentes) oyente()
}

/** Quita Visitado de un local y deja el aviso para deshacerlo. Devuelve si había algo que quitar. */
export function quitarVisitadoConAviso(placeId: string): boolean {
  const copia = quitarVisitado(placeId)
  if (!copia) return false
  poner({
    id: siguiente++,
    placeId,
    tipo: 'quitado',
    copia,
    deshacer: () => restaurar(placeId, copia),
  })
  return true
}

/** Pone el corazón. Si el local no estaba Visitado, lo marca y el aviso lo dice; Deshacer quita ambos. */
export function ponerCorazonConAviso(placeId: string, puesto: boolean): void {
  const marcaVisita = puesto && !esVisitado(placeId)
  ponerCorazon(placeId, puesto)
  if (!marcaVisita) return
  poner({
    id: siguiente++,
    placeId,
    tipo: 'corazon',
    copia: null,
    deshacer: () => quitarVisitado(placeId),
  })
}

export function deshacerAviso(): void {
  if (!actual) return
  actual.deshacer()
  poner(null)
}

export function cerrarAviso(): void {
  if (actual) poner(null)
}

export function useAviso(): Aviso | null {
  return useSyncExternalStore(
    (oyente) => {
      oyentes.add(oyente)
      return () => oyentes.delete(oyente)
    },
    () => actual,
    () => null,
  )
}
