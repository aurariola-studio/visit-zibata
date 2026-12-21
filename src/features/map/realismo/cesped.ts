/**
 * Textura de césped moteado, generada en el navegador (cero bytes de datos): manchas suaves más oscuras y
 * más claras que rompen el verde parejo de los parques de cerca. Es ruido de valor que se repite sin
 * costura (la retícula da la vuelta), con dos escalas. No representa nada medido: solo quita lo plano.
 */
export const CESPED_ID = 'cesped-moteado'
const LADO = 256

const hash = (x: number, y: number, semilla: number): number => {
  let h = Math.imul(x + 374761393, 668265263) ^ Math.imul(y + 1274126177, 2246822519) ^ semilla
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 0x1_0000_0000
}

/** Ruido de valor con `celdas` celdas por lado, periódico. */
function ruido(celdas: number, semilla: number, x: number, y: number, lado = LADO): number {
  const fx = (x / lado) * celdas
  const fy = (y / lado) * celdas
  const ix = Math.floor(fx)
  const iy = Math.floor(fy)
  const tx = fx - ix
  const ty = fy - iy
  const sx = tx * tx * (3 - 2 * tx)
  const sy = ty * ty * (3 - 2 * ty)
  const v = (dx: number, dy: number) => hash((ix + dx) % celdas, (iy + dy) % celdas, semilla)
  const arriba = v(0, 0) * (1 - sx) + v(1, 0) * sx
  const abajo = v(0, 1) * (1 - sx) + v(1, 1) * sx
  return arriba * (1 - sy) + abajo * sy
}

export const TIERRA_ID = 'tierra-moteada'
const LADO_TIERRA = 512

/**
 * Tierra removida de las obras: casi todo grano fino y terrones, con manchas grandes apenas insinuadas y unas piedras
 * sueltas. Un patrón que se repite se nota por sus manchas grandes, por eso estas casi no tienen contraste, y el tile
 * es de 512 px.
 */
export function crearTierra(): { width: number; height: number; data: Uint8Array } {
  const data = new Uint8Array(LADO_TIERRA * LADO_TIERRA * 4)
  for (let y = 0; y < LADO_TIERRA; y++) {
    for (let x = 0; x < LADO_TIERRA; x++) {
      const r = (celdas: number, semilla: number) => ruido(celdas, semilla, x, y, LADO_TIERRA)
      const v =
        0.12 * r(3, 5) + 0.14 * r(9, 17) + 0.2 * r(28, 41) + 0.26 * r(90, 67) + 0.28 * r(220, 83)
      const d = (v - 0.5) * 3
      const piedra = hash(x >> 1, y >> 1, 977) > 0.992
      const oscuro = d < 0 && !piedra
      const alfa = piedra ? 0.55 : Math.min(1, Math.abs(d)) * (oscuro ? 0.34 : 0.26)
      const [rr, gg, bb] = oscuro ? [92, 66, 40] : piedra ? [236, 226, 204] : [214, 188, 146]
      const i = (y * LADO_TIERRA + x) * 4
      data[i] = Math.round(rr * alfa)
      data[i + 1] = Math.round(gg * alfa)
      data[i + 2] = Math.round(bb * alfa)
      data[i + 3] = Math.round(alfa * 255)
    }
  }
  return { width: LADO_TIERRA, height: LADO_TIERRA, data }
}

/** Píxeles RGBA (premultiplicados) del césped moteado, listos para `map.addImage`. */
export function crearCesped(): { width: number; height: number; data: Uint8Array } {
  const data = new Uint8Array(LADO * LADO * 4)
  for (let y = 0; y < LADO; y++) {
    for (let x = 0; x < LADO; x++) {
      const v = 0.55 * ruido(4, 11, x, y) + 0.33 * ruido(10, 29, x, y) + 0.12 * ruido(32, 53, x, y)
      const d = (v - 0.5) * 3.2
      const oscuro = d < 0
      const alfa = Math.min(1, Math.abs(d)) * (oscuro ? 0.42 : 0.34)
      const [r, g, b] = oscuro ? [38, 78, 30] : [190, 204, 110]
      const i = (y * LADO + x) * 4
      data[i] = Math.round(r * alfa)
      data[i + 1] = Math.round(g * alfa)
      data[i + 2] = Math.round(b * alfa)
      data[i + 3] = Math.round(alfa * 255)
    }
  }
  return { width: LADO, height: LADO, data }
}

export const FRANJAS_ID = 'golf-franjas'
const LADO_FRANJAS = 128

/**
 * Bandas anchas y suaves de corte, claras y oscuras, en diagonal: se leen como el pasto segado de un campo de golf sin dibujar rayas.
 * Se repiten sin costura: el periodo (128 px) divide al lado.
 */
export function crearFranjas(): { width: number; height: number; data: Uint8Array } {
  const data = new Uint8Array(LADO_FRANJAS * LADO_FRANJAS * 4)
  for (let y = 0; y < LADO_FRANJAS; y++) {
    for (let x = 0; x < LADO_FRANJAS; x++) {
      const v = Math.sin((2 * Math.PI * (x + y)) / 128)
      const claro = v > 0
      const alfa = Math.abs(v) * (claro ? 0.13 : 0.15)
      const [r, g, b] = claro ? [205, 232, 130] : [26, 84, 32]
      const i = (y * LADO_FRANJAS + x) * 4
      data[i] = Math.round(r * alfa)
      data[i + 1] = Math.round(g * alfa)
      data[i + 2] = Math.round(b * alfa)
      data[i + 3] = Math.round(alfa * 255)
    }
  }
  return { width: LADO_FRANJAS, height: LADO_FRANJAS, data }
}

export const FRANJAS_FINAS_ID = 'golf-franjas-finas'
const LADO_FINAS = 32

/** Las mismas franjas de corte con un periodo corto (32 px): se siguen leyendo cuando el campo ocupa pocos píxeles. */
export function crearFranjasFinas(): { width: number; height: number; data: Uint8Array } {
  const data = new Uint8Array(LADO_FINAS * LADO_FINAS * 4)
  for (let y = 0; y < LADO_FINAS; y++) {
    for (let x = 0; x < LADO_FINAS; x++) {
      const v = Math.sin((2 * Math.PI * (x + y)) / LADO_FINAS)
      const claro = v > 0
      const alfa = Math.abs(v) * (claro ? 0.2 : 0.24)
      const [r, g, b] = claro ? [205, 232, 130] : [26, 84, 32]
      const i = (y * LADO_FINAS + x) * 4
      data[i] = Math.round(r * alfa)
      data[i + 1] = Math.round(g * alfa)
      data[i + 2] = Math.round(b * alfa)
      data[i + 3] = Math.round(alfa * 255)
    }
  }
  return { width: LADO_FINAS, height: LADO_FINAS, data }
}

export const GRANO_ID = 'golf-grano'

/**
 * Grano fino y parejo, sin manchas: el pasto alto del campo visto de cerca o de lejos. Dos escalas de ruido de
 * frecuencia alta (nada de nubes grandes), con poco contraste.
 */
export function crearGrano(): { width: number; height: number; data: Uint8Array } {
  const data = new Uint8Array(LADO * LADO * 4)
  for (let y = 0; y < LADO; y++) {
    for (let x = 0; x < LADO; x++) {
      const v = 0.6 * ruido(64, 71, x, y) + 0.4 * ruido(128, 97, x, y)
      const d = (v - 0.5) * 2.4
      const oscuro = d < 0
      const alfa = Math.min(1, Math.abs(d)) * (oscuro ? 0.3 : 0.22)
      const [r, g, b] = oscuro ? [34, 70, 30] : [170, 196, 110]
      const i = (y * LADO + x) * 4
      data[i] = Math.round(r * alfa)
      data[i + 1] = Math.round(g * alfa)
      data[i + 2] = Math.round(b * alfa)
      data[i + 3] = Math.round(alfa * 255)
    }
  }
  return { width: LADO, height: LADO, data }
}
