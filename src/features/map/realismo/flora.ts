/**
 * El catálogo único de plantas del mapa. De aquí leen el build (dónde y de qué tamaño), la capa 3D (qué forma y
 * color) y los modelos (que solo declaran sitio y especie, no dibujan nada).
 *
 * Las especies son de la lista de flora de Zibatá del propietario. La copa de un árbol llega como mínimo a 1½ pisos
 * (4,5 m) y como máximo a 3 (9 m), que son los menos. `radio` es el de la copa que se dibuja, en metros.
 */
export type Forma =
  | 'ancha'
  | 'redonda'
  | 'llorona'
  | 'florida'
  | 'alta'
  | 'columnas'
  | 'garambullo'
  | 'pencas'
  | 'barril'
  | 'roseta'
  | 'yuca'
  | 'mata'
  | 'varas'

export interface Planta {
  clase: 'arbol' | 'desierto' | 'arbusto'
  forma: Forma
  /** [chica, grande] en metros. */
  altura: readonly [number, number]
  radio: readonly [number, number]
  color: string
  /** Color de la flor, solo donde es una pieza aparte (la punta de la biznaga y del ocotillo). */
  flor?: string
}

const BUGAMBILIA = {
  clase: 'arbusto',
  forma: 'mata',
  altura: [0.8, 1.2],
  radio: [0.6, 0.85],
  color: '#4d8b3b',
} as const

export const FLORA = {
  mezquite: { clase: 'arbol', forma: 'ancha', altura: [4.5, 6], radio: [2.2, 3], color: '#66852e' },
  huizache: {
    clase: 'arbol',
    forma: 'ancha',
    altura: [4.5, 5.5],
    radio: [1.8, 2.4],
    color: '#819b31',
  },
  cazahuate: {
    clase: 'arbol',
    forma: 'redonda',
    altura: [4.5, 6],
    radio: [1.6, 2.2],
    color: '#5b8a45',
  },
  pirul: { clase: 'arbol', forma: 'llorona', altura: [5, 7], radio: [2, 2.6], color: '#5c8745' },
  jacaranda: {
    clase: 'arbol',
    forma: 'florida',
    altura: [5.5, 7.5],
    radio: [2.2, 2.8],
    color: '#667866',
  },
  fresno: { clase: 'arbol', forma: 'alta', altura: [7, 9], radio: [2.2, 3], color: '#336629' },
  tabachin: {
    clase: 'arbol',
    forma: 'florida',
    altura: [4.5, 5.5],
    radio: [2.2, 3],
    color: '#78752f',
  },
  'lluvia-de-oro': {
    clase: 'arbol',
    forma: 'redonda',
    altura: [4.5, 5.5],
    radio: [1.6, 2.2],
    color: '#8fa034',
  },
  organo: {
    clase: 'desierto',
    forma: 'columnas',
    altura: [2.6, 4],
    radio: [0.5, 0.7],
    color: '#4d7a54',
  },
  garambullo: {
    clase: 'desierto',
    forma: 'garambullo',
    altura: [2.6, 3.2],
    radio: [1, 1.4],
    color: '#587f56',
  },
  nopal: {
    clase: 'desierto',
    forma: 'pencas',
    altura: [1.2, 2],
    radio: [0.9, 1.2],
    color: '#739442',
  },
  biznaga: {
    clase: 'desierto',
    forma: 'barril',
    altura: [0.6, 1],
    radio: [0.4, 0.6],
    color: '#7d8a3c',
    flor: '#d9b62c',
  },
  maguey: {
    clase: 'desierto',
    forma: 'roseta',
    altura: [1, 1.6],
    radio: [0.8, 1.2],
    color: '#6e9484',
  },
  yuca: {
    clase: 'desierto',
    forma: 'yuca',
    altura: [2.6, 3.5],
    radio: [0.8, 1.1],
    color: '#728a4e',
  },
  tronadora: {
    clase: 'arbusto',
    forma: 'mata',
    altura: [1.4, 2],
    radio: [0.8, 1.1],
    color: '#86a132',
  },
  salvia: {
    clase: 'arbusto',
    forma: 'mata',
    altura: [0.7, 1.1],
    radio: [0.45, 0.6],
    color: '#2f6b34',
  },
  dalea: {
    clase: 'arbusto',
    forma: 'mata',
    altura: [0.6, 0.9],
    radio: [0.45, 0.65],
    color: '#9cb06a',
  },
  /** La bugambilia del macizo de la Glorieta Discovery: una mata verde con la flor encima, no toda de color. */
  bugambilia: { ...BUGAMBILIA, flor: '#b81f66' },
  ocotillo: {
    clase: 'arbusto',
    forma: 'varas',
    altura: [2.6, 3],
    radio: [0.8, 1.1],
    color: '#7a7a4a',
    flor: '#c8502e',
  },
} as const satisfies Record<string, Planta>

export type Especie = keyof typeof FLORA

/** Tres tallas, y la grande es la rara: de un azar de 0 a 1 a la posición entre chica y grande. */
export const tallaDe = (azar: number): number => (azar < 0.45 ? 0 : azar < 0.85 ? 0.45 : 1)

export const entre = ([chica, grande]: readonly [number, number], talla: number): number =>
  chica + talla * (grande - chica)

/** Un sitio de planta que declara un modelo, en sus coordenadas. `radio` solo para matas de otro tamaño. */
export interface SitioDePlanta {
  x: number
  y: number
  especie: Especie
  radio?: number
  /** Altura del suelo de la planta, en metros. Solo las de azotea o balcón. */
  base?: number
}
