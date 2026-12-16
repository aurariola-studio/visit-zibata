/**
 * La reja baja que rodea un terreno, como la de la foto del propietario: barrotes finos entre dos rieles, postes oscuros
 * cada tanto y, por delante, un seto de matas bajas (nunca un bloque verde). Sigue un perímetro en metros locales y se
 * abre donde hay puertas.
 */
import type { Punto } from './casas.ts'

/** [x0, y0, x1, y1] en metros locales: ahí no hay barda ni seto. */
export type Puerta = readonly [number, number, number, number]

export const GROSOR_M = 0.18
export const POSTE_M = 0.14
export const POSTE_CADA_M = 6
/** Un barrote cada tanto: los pares son los principales y los nones, más cortos y delgados, van en medio. */
export const BARROTE_CADA_M = 0.56
/** Lo que se aparta de la barda la fila de matas, hacia afuera; van en zigzag, 0,25 m a un lado y a otro, para que se lean como un seto. */
export const SETO_A_M = 1
export const SETO_CADA_M = 1.8
const PASO_M = 0.5

export interface Barda {
  /** Cada tramo recto de barda, de un punto a otro. */
  tramos: [Punto, Punto][]
  postes: Punto[]
  barrotes: { p: Punto; principal: boolean }[]
  /** Los sitios del seto, en orden: en el orden en que se recorre el perímetro. */
  matas: Punto[]
}

const enPuerta = ([x, y]: Punto, puertas: readonly Puerta[]): boolean =>
  puertas.some(([x0, y0, x1, y1]) => x >= x0 && x <= x1 && y >= y0 && y <= y1)

/** Un rectángulo de `grosor` metros a lo largo de a-b, un poco más largo para cerrar las esquinas. */
export function tramoComoAnillo(a: Punto, b: Punto, grosor: number, alarga = 0): Punto[] {
  const l = Math.hypot(b[0] - a[0], b[1] - a[1])
  const [ux, uy] = [(b[0] - a[0]) / l, (b[1] - a[1]) / l]
  const [nx, ny] = [(-uy * grosor) / 2, (ux * grosor) / 2]
  const [p, q]: [Punto, Punto] = [
    [a[0] - ux * alarga, a[1] - uy * alarga],
    [b[0] + ux * alarga, b[1] + uy * alarga],
  ]
  return [
    [p[0] - nx, p[1] - ny],
    [q[0] - nx, q[1] - ny],
    [q[0] + nx, q[1] + ny],
    [p[0] + nx, p[1] + ny],
  ]
}

/** permitido descarta los sitios del seto que caerían donde no se puede plantar (fuera del límite de la zona). */
export function bardaAlrededor(
  perimetro: readonly Punto[],
  puertas: readonly Puerta[],
  permitido: (p: Punto) => boolean = () => true,
): Barda {
  const area = perimetro.reduce((s, [x, y], i) => {
    const [x1, y1] = perimetro[(i + 1) % perimetro.length] as Punto
    return s + x * y1 - x1 * y
  }, 0)
  // Hacia afuera: a la derecha del recorrido si el perímetro gira a la izquierda, y al revés.
  const lado = Math.sign(area) || 1
  const salida: Barda = { tramos: [], postes: [], barrotes: [], matas: [] }
  perimetro.forEach((a, i) => {
    const b = perimetro[(i + 1) % perimetro.length] as Punto
    const largo = Math.hypot(b[0] - a[0], b[1] - a[1])
    if (largo < PASO_M) return
    const [ux, uy] = [(b[0] - a[0]) / largo, (b[1] - a[1]) / largo]
    const afuera: Punto = [uy * lado, -ux * lado]
    const en = (s: number): Punto => [a[0] + ux * s, a[1] + uy * s]
    const pasos = Math.ceil(largo / PASO_M)
    let desde: number | null = null
    const cierra = (hasta: number): void => {
      if (desde === null) return
      const [s0, s1] = [desde, hasta]
      desde = null
      if (s1 - s0 < 1.5) return
      salida.tramos.push([en(s0), en(s1)])
      const n = Math.ceil((s1 - s0) / POSTE_CADA_M)
      for (let k = 0; k <= n; k++) salida.postes.push(en(s0 + ((s1 - s0) * k) / n))
      const nb = Math.max(1, Math.round((s1 - s0) / BARROTE_CADA_M))
      for (let k = 0; k <= nb; k++)
        salida.barrotes.push({ p: en(s0 + ((s1 - s0) * k) / nb), principal: k % 2 === 0 })
      const m = Math.max(1, Math.round((s1 - s0) / SETO_CADA_M))
      for (let k = 0; k <= m; k++) {
        const p = en(s0 + ((s1 - s0) * k) / m)
        const sitio: Punto = [
          Math.round((p[0] + afuera[0] * (SETO_A_M + (k % 2 ? 0.25 : -0.25))) * 100) / 100,
          Math.round((p[1] + afuera[1] * (SETO_A_M + (k % 2 ? 0.25 : -0.25))) * 100) / 100,
        ]
        if (!enPuerta(sitio, puertas) && permitido(sitio)) salida.matas.push(sitio)
      }
    }
    for (let k = 0; k <= pasos; k++) {
      const s = Math.min(k * PASO_M, largo)
      if (enPuerta(en(s), puertas)) {
        cierra(Math.max(0, s - PASO_M))
      } else if (desde === null) desde = s
    }
    cierra(largo)
  })
  return salida
}
