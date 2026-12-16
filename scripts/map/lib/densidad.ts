/**
 * Densidad de arbolado a partir de una imagen de Sentinel-2 (10 m, dato abierto): donde el verde es
 * oscuro hay arboleda, donde es claro hay pasto. Sirve para repartir las plantas de un parque en
 * grupos y claros en vez de una retícula pareja. Dice dónde hay más o menos copa, no dónde está cada
 * tronco, y a 10 m no distingue un grupo de menos de unos 20 m.
 */
import type { Position } from 'geojson'

export interface VentanaDeImagen {
  x0: number
  y0: number
  rx: number
  ry: number
  width: number
  height: number
}

/** Luminancia (0 a 255) de cada píxel de una imagen RGB de tres canales. */
export function luminanciaDe(rgb: ArrayLike<number>, ancho: number, alto: number): Float32Array {
  const luz = new Float32Array(ancho * alto)
  for (let i = 0; i < luz.length; i++) {
    luz[i] =
      0.2126 * (rgb[i * 3] ?? 0) + 0.7152 * (rgb[i * 3 + 1] ?? 0) + 0.0722 * (rgb[i * 3 + 2] ?? 0)
  }
  return luz
}

/** Luminancia con muestra bilineal en un punto (lng, lat), a través de la proyección que se dé. */
export function luminanciaEn(
  luz: Float32Array,
  ventana: VentanaDeImagen,
  aUtm: (p: Position) => [number, number],
  p: Position,
): number {
  const [ux, uy] = aUtm(p)
  const fx = (ux - ventana.x0) / ventana.rx - 0.5
  const fy = (uy - ventana.y0) / ventana.ry - 0.5
  const ix = Math.floor(fx)
  const iy = Math.floor(fy)
  const tx = fx - ix
  const ty = fy - iy
  const at = (x: number, y: number) =>
    luz[
      Math.min(ventana.height - 1, Math.max(0, y)) * ventana.width +
        Math.min(ventana.width - 1, Math.max(0, x))
    ] ?? 0
  return (
    at(ix, iy) * (1 - tx) * (1 - ty) +
    at(ix + 1, iy) * tx * (1 - ty) +
    at(ix, iy + 1) * (1 - tx) * ty +
    at(ix + 1, iy + 1) * tx * ty
  )
}

export function percentil(valores: number[], q: number): number {
  const ordenados = [...valores].sort((a, b) => a - b)
  return ordenados[Math.min(ordenados.length - 1, Math.floor(q * ordenados.length))] ?? 0
}

/**
 * Probabilidad de plantar (de `minimo` a 1) según la luminancia: por encima de `claro` es el mínimo,
 * por debajo de `oscuro` es 1, y entre los dos sube con suavidad.
 */
export function probabilidadDeArbolado(
  luminancia: number,
  claro: number,
  oscuro: number,
  minimo: number,
): number {
  const t = Math.min(1, Math.max(0, (claro - luminancia) / (claro - oscuro)))
  return minimo + (1 - minimo) * t * t * (3 - 2 * t)
}
