/**
 * Portales de entrada de los condominios (casetas de vigilancia con su pórtico). Cada uno se coloca sobre la calle de
 * acceso: en los dos carriles de entrada y salida, a medio camino entre ellos, con el frente hacia quien llega. Las
 * posiciones salen de las calles de OpenStreetMap (el cruce con el contorno del residencial) y de las fotos del
 * propietario; la de Los Robles es estimada, porque ahí no hay un cruce claro: va sobre los dos carriles de su entrada,
 * metida lo suficiente para no encimarse con la de Altana.
 */
import {
  ANCHO_DE_MODELO,
  FONDO_DE_MODELO,
} from '../../../src/features/map/realismo/casasModelos.ts'
import { aLocal } from '../realismo/lib.ts'
import type { Punto } from './casas.ts'
import type { EdificioConjunto } from './conjuntos.ts'
import { seMontan } from './zuri.ts'

export interface PortalDeZona {
  /** Índice del modelo en casasModelos.ts. */
  modelo: number
  /** Centro del portal sobre la calle de acceso (lng, lat). */
  centro: [number, number]
  /** Hacia dónde mira el frente (este, norte), unitario: hacia quien llega. */
  mira: [number, number]
  altura: number
}

export const PORTALES: Readonly<Record<string, PortalDeZona>> = {
  'los-robles': {
    modelo: 19,
    centro: [-100.3147015, 20.6778333],
    mira: [-0.828, 0.562],
    altura: 7.2,
  },
  altana: { modelo: 20, centro: [-100.3148975, 20.6777695], mira: [-0.615, 0.789], altura: 7.5 },
  // Pegado a la avenida, abarcando las dos salidas de un sentido (OSM 894833284 y 894833285): los pilares quedan fuera de los carriles.
  sabbia: { modelo: 21, centro: [-100.3156149, 20.6773159], mira: [-0.45, 0.89], altura: 6.8 },
  'dos-aguas': { modelo: 22, centro: [-100.316522, 20.677079], mira: [-0.326, 0.945], altura: 7.2 },
  zuri: { modelo: 23, centro: [-100.317375, 20.676769], mira: [-0.207, 0.978], altura: 5.8 },
}

/** El portal de una zona como edificio con su ala (el modelo), en metros locales; `modelo` es el índice absoluto. */
export function edificioDePortal(
  zona: string,
): (EdificioConjunto & { modelo: number }) | undefined {
  const p = PORTALES[zona]
  if (!p) return undefined
  const c = aLocal(p.centro[0], p.centro[1])
  const mira: Punto = [p.mira[0], p.mira[1]]
  const lado: Punto = [-mira[1], mira[0]]
  const largo = ANCHO_DE_MODELO[p.modelo] as number
  const fondo = FONDO_DE_MODELO[p.modelo] as number
  const esquina = (s: number, t: number): Punto => [
    c[0] + lado[0] * s * (largo / 2) + mira[0] * t * (fondo / 2),
    c[1] + lado[1] * s * (largo / 2) + mira[1] * t * (fondo / 2),
  ]
  const anillo = [esquina(-1, -1), esquina(1, -1), esquina(1, 1), esquina(-1, 1)]
  anillo.push(anillo[0] as Punto)
  return {
    nombre: `Portal de ${zona}`,
    anillo,
    altura: p.altura,
    tono: 'B',
    modelo: p.modelo,
    ala: { frente: esquina(0, 1), mira, largo, fondo },
  }
}

/** Falla si el portal se monta sobre una pieza ya dispuesta del conjunto. */
export function comprobarPortal(
  portal: EdificioConjunto,
  piezas: readonly { nombre: string; anillo: Punto[] }[],
): void {
  for (const q of piezas)
    if (seMontan(portal.anillo.slice(0, 4), q.anillo.slice(0, 4), -0.3))
      throw new Error(`${portal.nombre} se monta sobre "${q.nombre}"`)
}
