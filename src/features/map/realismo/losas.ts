/**
 * Losas del pavimento peatonal, generadas en el navegador (cero bytes de datos): piedra clara con juntas cuadradas,
 * a escuadra con las calles de cada zona. El giro es el de esas calles en grados desde el este, módulo 90; la
 * pendiente se redondea a enteros para que el mosaico se repita sin costuras.
 */
export const LOSAS_ID = 'losas-peatonales'
/** Los giros que hay: el campus, Los Robles y Altana (55 y 50), Condesa II (43), Dosaguas y Sabbia (20), Zuri (15). */
export const GIROS_DE_LOSAS = [15, 20, 43, 50, 55] as const
/** Ancho de la junta, en píxeles de la imagen. */
const JUNTA = 0.8
/** Píxeles de la imagen entre dos juntas. */
const LOSA = 256 / Math.hypot(10, 7)
const PIEDRA = [228, 221, 206] as const
const SOMBRA = [195, 187, 169] as const

/** Cuánto de un píxel cubre la junta más cercana, de 0 a 1; `v` va de entero en entero con cada junta. */
const cubre = (v: number): number =>
  Math.max(0, Math.min(1, JUNTA / 2 + 0.5 - Math.abs(v - Math.round(v)) * LOSA))

/** Píxeles RGBA de las losas, listos para `map.addImage`. */
export function crearLosas(giro: number): { width: number; height: number; data: Uint8Array } {
  const a = Math.round(12.2 * Math.sin((giro * Math.PI) / 180))
  const b = Math.round(12.2 * Math.cos((giro * Math.PI) / 180))
  const lado = Math.round(LOSA * Math.hypot(a, b))
  const data = new Uint8Array(lado * lado * 4)
  for (let y = 0; y < lado; y++) {
    for (let x = 0; x < lado; x++) {
      const junta = Math.max(cubre((a * x + b * y) / lado), cubre((a * y - b * x) / lado))
      const color = PIEDRA.map((c, i) => Math.round(c + ((SOMBRA[i] ?? c) - c) * junta))
      data.set([...color, 255], (y * lado + x) * 4)
    }
  }
  return { width: lado, height: lado, data }
}
