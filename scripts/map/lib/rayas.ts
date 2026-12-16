/**
 * La raya de un paso peatonal, una sola para todo el mapa: un rectángulo blanco igual en todos los cruces. Las rayas
 * van a lo largo de la calle y repartidas a lo ancho de la calzada; en un cruce en diagonal el rectángulo se gira con
 * la calle, nunca se deforma. La calzada se dibuja de unos 2,5 m en las calles de barrio y de unos 4 m en las avenidas.
 */
import type { Punto } from './casas.ts'

export const ANCHO_DE_RAYA_M = 0.4
export const LARGO_DE_RAYA_M = 2.4
export const PASO_DE_RAYAS_M = 0.8

/** Rayas por cruce: cubren la calzada dibujada de la calle de barrio (3) o de la avenida (5). */
export const RAYAS_DE_BARRIO = 3
export const RAYAS_DE_AVENIDA = 5

/**
 * `rayas` rectángulos iguales y cerrados (5 puntos) centrados en `centro`, con el lado largo en la dirección `t` (la de
 * la calle) y repartidos a lo ancho de ella.
 */
export function rayasDePaso(centro: Punto, t: Punto, rayas: number): Punto[][] {
  const l = Math.hypot(t[0], t[1]) || 1
  const u: Punto = [t[0] / l, t[1] / l]
  const n: Punto = [-u[1], u[0]]
  return Array.from({ length: rayas }, (_, k) => {
    const c: Punto = [
      centro[0] + n[0] * (k - (rayas - 1) / 2) * PASO_DE_RAYAS_M,
      centro[1] + n[1] * (k - (rayas - 1) / 2) * PASO_DE_RAYAS_M,
    ]
    const esquina = (a: number, b: number): Punto => [
      c[0] + u[0] * a * (LARGO_DE_RAYA_M / 2) + n[0] * b * (ANCHO_DE_RAYA_M / 2),
      c[1] + u[1] * a * (LARGO_DE_RAYA_M / 2) + n[1] * b * (ANCHO_DE_RAYA_M / 2),
    ]
    return [esquina(-1, -1), esquina(1, -1), esquina(1, 1), esquina(-1, 1), esquina(-1, -1)]
  })
}
