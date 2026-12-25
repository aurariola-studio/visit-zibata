/**
 * Visitas a un lugar, marcadas a mano y guardadas solo en este dispositivo (localStorage), igual que
 * los favoritos y las calificaciones.
 *
 * Desde el rediseño de Tu Zibatá una visita es una marca de sí o no, "Visitado", que se pone y se
 * quita en la ficha (`features/marcas/marcas.ts`). La persona ya no ve fechas ni contador: la fecha se
 * guarda igual, invisible, porque el orden personal mide hace cuánto fue la última visita y el formato
 * de lo guardado (id a lista de fechas) no cambia, así que ni el servidor ni lo que ya había en este
 * dispositivo necesitan migración.
 *
 * Desde la v4.13 también viajan a la cuenta, con el mismo patrón que los favoritos y las notas: el
 * gesto es local e instantáneo y el envío va detrás. **No alimentan ninguna señal pública**: se
 * inflan recargando y repiten con más ruido lo que ya dice el corazón. Están en el servidor para que
 * el historial propio no se pierda al cambiar de dispositivo, y para nada más.
 */
import { useSyncExternalStore } from 'react'
import { hayCuenta } from '../../lib/cuenta.ts'
import { createLocalStore } from '../../lib/localStore.ts'
import { enviar, enviarEnTandas } from '../../lib/sincronizar.ts'

/** Fechas (AAAA-MM-DD, hora local) en las que se marcó una visita, de la más antigua a la última. */
export type VisitDates = readonly string[]

/** Tope por lugar: una visita al día durante dos años es más de lo que nadie necesita recordar. */
const MAX_DATES = 730
/**
 * Tope de lugares recordados: lo más antiguo se olvida primero. Está muy por encima del tamaño del
 * catálogo a propósito: con Visitado como paso previo al corazón y a las estrellas, olvidar una visita
 * vieja dejaría un corazón sin Visitado.
 */
const MAX_PLACES = 1000

const EMPTY: ReadonlyMap<string, VisitDates> = new Map()
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/

/** Hoy en el calendario de la persona (no en UTC): marcar a las 23:00 cuenta como hoy, no como mañana. */
export function today(now = new Date()): string {
  const local = new Date(now.getTime() - now.getTimezoneOffset() * 60_000)
  return local.toISOString().slice(0, 10)
}

const isDateList = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every((date) => typeof date === 'string' && DATE_PATTERN.test(date))

export const visitsStore = createLocalStore<ReadonlyMap<string, VisitDates>>(
  'zibata:visitas',
  (raw) =>
    new Map(
      Object.entries((raw ?? {}) as Record<string, unknown>)
        .filter((entry): entry is [string, string[]] => isDateList(entry[1]) && entry[1].length > 0)
        .map(([id, dates]) => [id, dates.slice(-MAX_DATES)]),
    ),
  (value) => Object.fromEntries(value),
  EMPTY,
)

/**
 * Guarda la lista de fechas de un lugar y la manda al servidor. Ordenada y sin repetidos.
 *
 * Ordenada porque desde que se puede registrar cualquier día, el último elemento ya no es
 * necesariamente el más reciente, y hay dos sitios que cuentan con que lo sea: el orden personal
 * (que mide hace cuánto fue la última visita) y la frase que la ficha enseña debajo del control.
 */
function guardar(placeId: string, dates: readonly string[]): VisitDates {
  // Lo que ya había antes de las cuentas sube con el primer gesto, no al entrar.
  subirLasQueYaHabia()
  const next = new Map(visitsStore.read())
  const limpias = [...new Set(dates)].sort()
  next.delete(placeId)
  if (limpias.length > 0) next.set(placeId, limpias.slice(-MAX_DATES))
  // Map conserva el orden de inserción: el primero es el lugar que hace más que no se visita.
  while (next.size > MAX_PLACES) next.delete(next.keys().next().value as string)
  visitsStore.write(next)
  // Se manda la lista entera del lugar y no un incremento: así desmarcar también viaja, y dos
  // dispositivos que marcaron días distintos no dejan nada que conciliar. Sin ninguna fecha va
  // `null`, que es como el Worker entiende "borra este lugar": una lista vacía no la admite.
  enviar('/api/visitas', { fechas: { [placeId]: next.get(placeId) ?? null } })
  return next.get(placeId) ?? []
}

/**
 * Deja las fechas de un lugar tal cual se piden, o lo olvida con una lista vacía. Es el núcleo de
 * Visitado: marcarlo es una fecha, quitarlo es ninguna, y Deshacer devuelve las que había.
 */
export function escribirVisitado(placeId: string, dates: readonly string[]): VisitDates {
  return guardar(placeId, dates)
}

export function esVisitado(placeId: string): boolean {
  return (visitsStore.read().get(placeId)?.length ?? 0) > 0
}

/** Sube de una vez las visitas que ya estaban en este dispositivo. Solo antes de que haya cuenta. */
export function subirLasQueYaHabia(): void {
  if (hayCuenta()) return
  enviarEnTandas('/api/visitas', [...visitsStore.read()], (tanda) => ({
    fechas: Object.fromEntries(tanda),
  }))
}

export function useVisits() {
  const visits = useSyncExternalStore(
    visitsStore.subscribe,
    visitsStore.read,
    () => visitsStore.empty,
  )
  return { visits }
}
