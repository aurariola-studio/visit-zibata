/**
 * Concreto de los andadores, generado en el navegador (cero bytes de datos): grano fino y una junta atravesada apenas
 * marcada. La imagen se estira a lo ancho de la línea y se repite a lo largo, así que la junta queda cada tantos metros
 * como mide el andador de ancho.
 */
export const CONCRETO_ID = 'andador-concreto'
const LADO = 64
const BASE = [213, 210, 201] as const
const OSCURO = [160, 151, 136] as const
const CLARO = [234, 230, 221] as const

const hash = (x: number, y: number): number => {
  let h = Math.imul(x + 374761393, 668265263) ^ Math.imul(y + 1274126177, 2246822519)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 0x1_0000_0000
}

/** Píxeles RGBA del concreto, listos para `map.addImage`. */
export function crearConcreto(): { width: number; height: number; data: Uint8Array } {
  const data = new Uint8Array(LADO * LADO * 4)
  for (let y = 0; y < LADO; y++) {
    for (let x = 0; x < LADO; x++) {
      // Grano de 2 px: más fino parpadea de lejos.
      const g = hash(x >> 1, y >> 1)
      const grano = g < 0.16 ? OSCURO : g > 0.84 ? CLARO : BASE
      // Sin cantos oscuros: donde dos andadores se cruzan, el canto de uno partiría al otro.
      const hacia = x < 2 ? 0.3 : 0
      const color = BASE.map((c, i) => {
        const conGrano = c + ((grano[i] ?? c) - c) * 0.45
        return Math.round(conGrano + ((OSCURO[i] ?? c) - conGrano) * hacia)
      })
      data.set([...color, 255], (y * LADO + x) * 4)
    }
  }
  return { width: LADO, height: LADO, data }
}
