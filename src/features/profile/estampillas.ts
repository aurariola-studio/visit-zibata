import { assetUrl } from '../../lib/assets.ts'

/**
 * Los lugares con ilustración propia en su sello. Son renders del mapa realista, estáticos en
 * `public/images/estampillas/<id>.webp` (168 × 240, cuatro veces el recuadro de un sello de 72 px), así que no
 * pesan en el arranque: el navegador las pide al abrir la hoja. Un lugar que no está aquí enseña el ícono de su tipo.
 */
export const CON_ESTAMPILLA: ReadonlySet<string> = new Set([
  'centro-zibata',
  'condesa',
  'mol-pitahaya',
  'paseo-zibata',
  'plaza-loop',
  'plaza-luna',
  'plaza-zielo',
  'xentric-anahuac',
  'xentric-zibata',
  'punto-parque-saki',
  'punto-parque-jamadi',
  'punto-parque-nandu',
])

export const ESTAMPILLA_ANCHO = 168
export const ESTAMPILLA_ALTO = 240

export function estampillaDe(id: string): string | null {
  return CON_ESTAMPILLA.has(id) ? assetUrl(`images/estampillas/${id}.webp`) : null
}
