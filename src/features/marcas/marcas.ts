/**
 * Las cuatro marcas de un local y la regla que las ata. Todo gesto pasa por aquí.
 *
 *  - **Guardado** (el marcador; en el código y en los datos, `porVisitar`): privada. Solo cambia si la
 *    persona la toca: ni Visitado ni el corazón la ponen o la quitan.
 *  - **Visitado** (ya fui): privada.
 *  - **Favorito** (el corazón): el único conteo público de la guía. Un corazón implica Visitado: si el
 *    local no lo estaba, poner el corazón lo marca.
 *  - **Estrellas** (cómo me fue): nunca se muestran, alimentan el orden y el Podio. Solo existen
 *    con Visitado, y la interfaz solo las enseña entonces.
 *
 * Quitar Visitado borra el corazón y las estrellas de ese lugar, y devuelve una copia para Deshacer:
 * no pide confirmación, avisa y deja volver atrás.
 *
 * **La regla corazón y estrellas implican Visitado es de interfaz, no del servidor.** El Worker acepta
 * un corazón o una nota sin Visitado, porque una pestaña de la versión anterior no la conoce y no debe
 * perder lo que marcó. Esta capa la cumple y, al arrancar, la repara (`curarMarcas`).
 */
import { hayCuenta } from '../../lib/cuenta.ts'
import { enviar, enviarEnTandas } from '../../lib/sincronizar.ts'
import { subirLoQueYaHabia as subirCorazones } from '../favorites/senales.ts'
import { escribirCorazon, favoritesStore } from '../favorites/useFavorites.ts'
import {
  escribirNota,
  type RatingValue,
  ratingsStore,
  subirLasQueYaHabia as subirNotas,
} from '../ratings/useRatings.ts'
import {
  escribirVisitado,
  esVisitado,
  subirLasQueYaHabia as subirVisitas,
  today,
  visitsStore,
} from '../visits/useVisits.ts'
import { porVisitarStore } from './porVisitarStore.ts'

/** Lo que hay que volver a poner si la persona se arrepiente de quitar Visitado. */
export interface Copia {
  /** Las fechas completas que tenía el lugar, no solo la última. */
  fechas: readonly string[]
  corazon: boolean
  nota: RatingValue | null
}

function subirPorVisitar(): void {
  if (hayCuenta()) return
  enviarEnTandas('/api/por-visitar', [...porVisitarStore.read()], (anadir) => ({ anadir }))
}

/**
 * Lo que ya había en este dispositivo antes de que existiera cuenta: las cuatro marcas, juntas, en el
 * primer gesto. Quien solo mira la guía no genera cuenta, y quien lleva meses marcando no empieza de
 * cero. Con cuenta no hace nada.
 */
export function subirLoQueYaHabia(): void {
  subirCorazones()
  subirNotas()
  subirVisitas()
  subirPorVisitar()
}

function escribirPorVisitar(placeId: string, puesto: boolean, sincronizar = true): void {
  const next = new Set(porVisitarStore.read())
  if (next.has(placeId) === puesto) return
  if (puesto) next.add(placeId)
  else next.delete(placeId)
  porVisitarStore.write(next)
  if (sincronizar) {
    enviar('/api/por-visitar', puesto ? { anadir: [placeId] } : { quitar: [placeId] })
  }
}

/** Guardado: vale con el local visitado o sin visitar, y nada más la mueve. */
export function ponerPorVisitar(placeId: string, puesto: boolean): void {
  subirLoQueYaHabia()
  escribirPorVisitar(placeId, puesto)
}

/** Ya fui. Guarda una fecha que nunca se muestra. No toca Guardado. */
export function marcarVisitado(placeId: string, ahora = new Date()): void {
  if (esVisitado(placeId)) return
  subirLoQueYaHabia()
  escribirVisitado(placeId, [today(ahora)])
}

/**
 * Quita Visitado y, con él, el corazón y las estrellas. Devuelve lo que había, para Deshacer, o
 * `null` si el lugar no estaba visitado.
 *
 * Se borra al revés de como se puso: corazón y nota primero, Visitado al final. Así un lector que
 * llegue a mitad nunca ve un corazón sin Visitado.
 */
export function quitarVisitado(placeId: string): Copia | null {
  const fechas = visitsStore.read().get(placeId)
  if (!fechas || fechas.length === 0) return null
  subirLoQueYaHabia()
  const copia: Copia = {
    fechas: [...fechas],
    corazon: favoritesStore.read().has(placeId),
    nota: ratingsStore.read().get(placeId) ?? null,
  }
  escribirCorazon(placeId, false)
  escribirNota(placeId, null)
  escribirVisitado(placeId, [])
  return copia
}

/** Deshacer: Visitado primero, que es lo que el corazón y la nota necesitan para existir. */
export function restaurar(placeId: string, copia: Copia): void {
  escribirVisitado(placeId, copia.fechas)
  if (copia.corazon) escribirCorazon(placeId, true)
  if (copia.nota !== null) escribirNota(placeId, copia.nota)
}

/**
 * Favorito. Un corazón implica Visitado: si el local no lo estaba, se marca antes, y se quita con el
 * mismo gesto que siempre (quitar Visitado, que ofrece Deshacer).
 */
export function ponerCorazon(placeId: string, puesto: boolean): void {
  // `marcarVisitado` ya sube lo que había; solo se hace aparte si no hizo falta marcarlo.
  if (puesto && !esVisitado(placeId)) marcarVisitado(placeId)
  else subirLoQueYaHabia()
  escribirCorazon(placeId, puesto)
}

/** Las estrellas, o `null` para quitarlas. Sin Visitado no se pueden poner. */
export function ponerNota(placeId: string, nota: RatingValue | null): boolean {
  if (nota !== null && !esVisitado(placeId)) return false
  subirLoQueYaHabia()
  escribirNota(placeId, nota)
  return true
}

const DIA_MS = 24 * 60 * 60 * 1000

/** Qué tan atrás se fecha un Visitado inferido: lo bastante para no mover el orden de quien ya usaba la guía. */
export const DIAS_DE_UN_VISITADO_INFERIDO = 60

/**
 * Repara las marcas de antes: un corazón o una nota sin Visitado pasa a tener Visitado. Es la
 * migración del rediseño y también lo que arregla lo que escriba una pestaña de la versión anterior.
 *
 * Se llama solo al arrancar, nunca al llegar un cambio de otra pestaña: si la otra pestaña acaba de
 * quitar Visitado, reparar ahí lo devolvería. Y no crea cuenta: sin cuenta solo toca lo local; con
 * ella, lo sube. Idempotente, y no recorta ni borra ninguna fecha. Devuelve cuántos reparó.
 */
export function curarMarcas(ahora = new Date()): number {
  const huerfanos = [...new Set([...favoritesStore.read(), ...ratingsStore.read().keys()])].filter(
    (id) => !esVisitado(id),
  )
  if (huerfanos.length === 0) return 0
  const fecha = today(new Date(ahora.getTime() - DIAS_DE_UN_VISITADO_INFERIDO * DIA_MS))
  const next = new Map(visitsStore.read())
  for (const id of huerfanos) next.set(id, [fecha])
  visitsStore.write(next)
  if (hayCuenta()) {
    enviarEnTandas('/api/visitas', huerfanos, (tanda) => ({
      fechas: Object.fromEntries(tanda.map((id) => [id, [fecha]])),
    }))
  }
  return huerfanos.length
}
