/**
 * Un rectángulo no dobla: un edificio en arco se arma con bahías puestas a lo largo de un borde (Xënica y la siguiente
 * fase de Plaza Luna). El cuerpo de cada una crece a la izquierda de la marcha y su frente mira a la derecha.
 */
import type { Punto } from './casas.ts'

/** Puntos de la línea cada `paso` m (el último tramo se acomoda para llegar justo al final). */
export const remuestrea = (linea: readonly Punto[], paso: number): Punto[] => {
  const largos = linea
    .slice(1)
    .map((q, i) => Math.hypot(q[0] - (linea[i] as Punto)[0], q[1] - (linea[i] as Punto)[1]))
  const total = largos.reduce((a, b) => a + b, 0)
  const n = Math.max(1, Math.round(total / paso))
  return Array.from({ length: n + 1 }, (_, k): Punto => {
    let resto = (total * k) / n
    for (const [i, l] of largos.entries()) {
      if (resto <= l || i === largos.length - 1) {
        const a = linea[i] as Punto
        const b = linea[i + 1] as Punto
        const t = Math.min(1, resto / l)
        return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
      }
      resto -= l
    }
    return linea[linea.length - 1] as Punto
  })
}

/** Reparte los quiebres del dibujo en varias bahías (promedio 1-2-1, con los extremos fijos). */
export const suaviza = (puntos: Punto[], pasadas: number): Punto[] => {
  let p = puntos
  for (let k = 0; k < pasadas; k++)
    p = p.map((q, i): Punto => {
      const a = p[i - 1]
      const b = p[i + 1]
      return a && b ? [(a[0] + 2 * q[0] + b[0]) / 4, (a[1] + 2 * q[1] + b[1]) / 4] : q
    })
  return p
}

const unitario = ([x, y]: Punto): Punto => {
  const l = Math.hypot(x, y)
  return [x / l, y / l]
}

export interface Bahia {
  /** Centro del frente. */
  centro: Punto
  /** Hacia dónde mira el frente. */
  mira: Punto
  largo: number
  fondo: number
}

/** Una bahía por tramo del borde; `fondoEn` recibe los extremos y el centro del tramo y hacia dónde crece el cuerpo. */
export function bahiasEnCurva(
  borde: readonly Punto[],
  fondoEn: (muestras: readonly Punto[], hacia: Punto) => number,
): Bahia[] {
  const rumbos = borde
    .slice(1)
    .map((q, k): Punto => unitario([q[0] - (borde[k] as Punto)[0], q[1] - (borde[k] as Punto)[1]]))
  /** Cuánto gira el borde en la unión `j` entre la bahía j-1 y la j (0 en los extremos). */
  const giroEn = (j: number): number => {
    const a = rumbos[j - 1]
    const b = rumbos[j]
    return a && b ? Math.abs(Math.atan2(a[0] * b[1] - a[1] * b[0], a[0] * b[0] + a[1] * b[1])) : 0
  }
  return rumbos.map((d, k): Bahia => {
    const p = borde[k] as Punto
    const q = borde[k + 1] as Punto
    const centro: Punto = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]
    const fondo = fondoEn([p, centro, q], [-d[1], d[0]])
    // Dos rectángulos vecinos en una curva se abren hacia afuera: se ensanchan para tocarse a media profundidad, y así
    // el hueco de afuera y el traslape de adentro quedan en la mitad.
    const largo = Math.hypot(q[0] - p[0], q[1] - p[1]) + (fondo * (giroEn(k) + giroEn(k + 1))) / 4
    return { centro, mira: [d[1], -d[0]], largo, fondo }
  })
}
