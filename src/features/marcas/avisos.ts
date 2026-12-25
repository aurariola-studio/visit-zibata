/**
 * El aviso de "Visitado quitado", con su Deshacer. Uno solo a la vez: si se quita Visitado de otro
 * local mientras el anterior sigue a la vista, el aviso pasa al nuevo y Deshacer solo devuelve el
 * último. Lo anterior ya está borrado y se queda borrado.
 *
 * El borrado no espera al aviso: ya se aplicó y se guardó cuando este aparece. Si la persona cierra
 * la guía dentro de la ventana, queda borrado.
 */
import { useSyncExternalStore } from 'react'
import { type Copia, quitarVisitado, restaurar } from './marcas.ts'

export interface Aviso {
  /** Cambia con cada aviso, para que el temporizador arranque de nuevo aunque sea el mismo local. */
  id: number
  placeId: string
  copia: Copia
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
  poner({ id: siguiente++, placeId, copia })
  return true
}

export function deshacerAviso(): void {
  if (!actual) return
  restaurar(actual.placeId, actual.copia)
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
