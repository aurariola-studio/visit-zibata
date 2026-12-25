/**
 * Un pastel por sector. Todas las categorías y giros de un sector lo comparten: el color dice a qué
 * sector pertenece un local y lo que distingue una categoría de otra es su ícono y su nombre.
 *
 * Son diez pares fondo y tinta con una distancia mínima de 10 entre ellos (ΔE00) y un contraste de
 * tinta sobre fondo de 7,6 a 1 como mínimo. Viven aquí y no en los datos para no sumar un campo por
 * categoría al paquete (`dataJs`). Nunca un color pleno: los saturados son los de clase de lugar
 * (`COLOR_DE_CLASE`) y no se mezclan con estos.
 */
import { NEUTRAL_CATEGORY_TONE } from './palette.ts'

export interface ColorDeSector {
  fondo: string
  tinta: string
}

export const COLOR_DE_SECTOR: Readonly<Record<string, ColorDeSector>> = {
  'comida-y-bebida': { fondo: '#f8dace', tinta: '#512d1f' },
  salud: { fondo: '#cef8f0', tinta: '#1f5148' },
  'fitness-y-deporte': { fondo: '#d2eef9', tinta: '#1f4451' },
  'belleza-y-cuidado-personal': { fondo: '#f5e0ec', tinta: '#511f3b' },
  tiendas: { fondo: '#f8f8ce', tinta: '#51511f' },
  mascotas: { fondo: '#f5eee0', tinta: '#51411f' },
  servicios: { fondo: '#e0e4f5', tinta: '#1f2751' },
  educacion: { fondo: '#d5cef8', tinta: '#281f51' },
  entretenimiento: { fondo: '#f8cef5', tinta: '#511f4e' },
  parques: { fondo: '#cef8d1', tinta: '#1f5123' },
}

const NEUTRO: ColorDeSector = {
  fondo: NEUTRAL_CATEGORY_TONE.soft,
  tinta: NEUTRAL_CATEGORY_TONE.ink,
}

export function colorDeSector(sectorId: string | null | undefined): ColorDeSector {
  return (sectorId ? COLOR_DE_SECTOR[sectorId] : undefined) ?? NEUTRO
}

/** Las variables que lee el CSS: `var(--sector-fondo)` y `var(--sector-tinta)`. */
export function sectorVars(sectorId: string | null | undefined): Record<string, string> {
  const { fondo, tinta } = colorDeSector(sectorId)
  return { '--sector-fondo': fondo, '--sector-tinta': tinta }
}
