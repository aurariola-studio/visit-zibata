/**
 * Colores de identidad: los de cada clase de lugar (aquí) y los de cada sector (`sectorColors.ts`).
 *
 * Dos dimensiones, cada una en la superficie donde responde a la pregunta del usuario:
 *  - Clase (marcadores del mapa y sellos): "¿qué es esto?" al mirar Zibatá desde arriba (plaza, parque, escuela...).
 *  - Sector (listas, fichas y Tu Zibatá): "¿de qué rubro es?" al elegir dónde ir.
 *
 * Las zonas ya no llevan color propio (2026-12-08): el suelo y los edificios de toda plaza son el mismo verde de marca
 * y lo que distingue un lugar en el mapa es su clase. Los sectores son un pastel con la tinta oscura; nunca un color
 * pleno, para que no se confundan con un marcador.
 */
import type { ClaseDeLugar } from '../data/puntos.ts'
import { contraste, hslDe } from './color.ts'

/** Convierte HSL a hexadecimal. Los tonos derivados se definen en HSL porque la regla vive en la saturación. */
function hsl(hue: number, saturation: number, lightness: number): string {
  const s = saturation / 100
  const l = lightness / 100
  const k = (n: number) => (n + hue / 30) % 12
  const a = s * Math.min(l, 1 - l)
  const channel = (n: number) => {
    const value = l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)))
    return Math.round(255 * value)
      .toString(16)
      .padStart(2, '0')
  }
  return `#${channel(0)}${channel(8)}${channel(4)}`
}

/**
 * Aclara (positivo) u oscurece (negativo) un color en su propio tono. Los estados del mapa ·cursor
 * encima y plaza seleccionada· se derivan así del tono de la zona.
 */
export function shade(hex: string, amount: number): string {
  const value = Number.parseInt(hex.slice(1), 16)
  const channel = (shift: number) => {
    const current = (value >> shift) & 0xff
    const next = amount >= 0 ? current + (255 - current) * amount : current * (1 + amount)
    return Math.round(Math.min(255, Math.max(0, next)))
      .toString(16)
      .padStart(2, '0')
  }
  return `#${channel(16)}${channel(8)}${channel(0)}`
}

export interface PlazaTone {
  /** Suelo de la zona en el mapa. */
  site: string
  siteOutline: string
  /** Volumen de los edificios de la zona. */
  building: string
  /** El color de identidad en pantalla: la gota, su tallo y los alfileres en miniatura. */
  accent: string
  /** Texto que va encima de `accent`: arena en todas, por decisión de la marca. */
  onAccent: string
  /** El mismo tono como texto sobre superficie clara (nombre de zona, cifra de la gota). */
  ink: string
  /** Fondo suave para insignias y pastillas. */
  soft: string
}

/** Las tres superficies claras donde se apoya un color de zona. */
const PAPEL = '#faf7f1' // sand-50, la superficie de una ficha
const ARENA = '#fefdf9' // sand-25

/** Oscurece el tono en su propia saturación hasta que se lea sobre el papel. */
function tintaLegible(accent: string): string {
  const { h, s, l } = hslDe(accent)
  for (let luz = l; luz >= 12; luz -= 1) {
    const candidato = hsl(h, s, luz)
    if (contraste(candidato, PAPEL) >= 4.5) return candidato
  }
  return hsl(h, s, 12)
}

function tonoDeZona(color: string): PlazaTone {
  const { h } = hslDe(color)
  return {
    accent: color,
    onAccent: ARENA,
    ink: tintaLegible(color),
    site: hsl(h, 42, 80),
    siteOutline: hsl(h, 45, 58),
    building: hsl(h, 45, 63),
    soft: hsl(h, 42, 93),
  }
}

/**
 * El tono de toda zona: el verde de marca. Las zonas ya no llevan color propio (decisión del propietario, 2026-12-08): el color
 * del mapa lo da la clase del lugar (`COLOR_DE_CLASE`), y el suelo y los edificios de una zona son todos iguales.
 */
export const DEFAULT_PLAZA_TONE = tonoDeZona('#536c2a')

/** El tono de cada zona: el mismo para todas. Se mantiene la forma de mapa por id porque el estilo del mapa y los paneles la consultan. */
export function plazaTones(plazaIds: readonly string[]): Map<string, PlazaTone> {
  return new Map(plazaIds.map((id) => [id, DEFAULT_PLAZA_TONE]))
}

/**
 * Las variables CSS de un tono, para un `style`. Son cuatro y van juntas a propósito: quien pinta el
 * color tiene que poder pintar también el texto que va encima, o el texto lo elige otro.
 */
export function plazaVars(tone: PlazaTone, prefix = 'plaza'): Record<string, string> {
  return {
    [`--${prefix}-accent`]: tone.accent,
    [`--${prefix}-on-accent`]: tone.onAccent,
    [`--${prefix}-ink`]: tone.ink,
    [`--${prefix}-soft`]: tone.soft,
  }
}

export interface CategoryTone {
  /** Fondo de la placa de categoría: un tinte, nunca un color pleno. */
  soft: string
  /** Trazo del icono sobre ese fondo (contraste AA). */
  ink: string
}

/**
 * El color de un sector sin color propio. El color de un local lo da su sector (`sectorColors.ts`); las
 * categorías ya no llevan tono propio (se retiró el campo `hue`, 2026-12-25), así que añadir categorías
 * nunca rompe la interfaz.
 */
export const NEUTRAL_CATEGORY_TONE: CategoryTone = { soft: '#ece5da', ink: '#665847' }

/**
 * El color de cada clase de lugar (docs/PLAN-UNIFICAR-ZONAS-Y-PUNTOS.md). Es lo que pinta el marcador del mapa y, más adelante, el
 * sello de Tu Zibatá. Todos llevan texto e ícono en arena y se leen por encima de 4,5:1 (lo fija `palette.test.ts`). Cada uno conserva un
 * tono con sentido (parque verde, plaza turquesa, escuela ladrillo, deporte cobalto, supermercado ocre, banco violeta, clínicas magenta, comunidad café) y se eligió
 * midiendo contra todos los fondos del mapa: ninguna de las siete primeras clases bajó de 85 % de píxeles de borde que contrastan (relleno o aro crema), con GPU
 * y sin ella. El parque sigue siendo el difícil, por caer sobre terreno verde. El 2026-12-22 supermercado y clínicas intercambiaron colores y se añadió
 * comunidad (café, elegido por el propietario). Esa tanda se midió aparte, con el mapa realista y sobre unos 2000 píxeles de borde de cinco encuadres
 * (cifra con aro crema, relleno solo entre paréntesis): comunidad 83 % (41), plaza 83 (42), clínicas 76 (34), deporte 70 (28), parque 67 (25) y
 * supermercado ocre 53 (12), la más débil tras el intercambio. Un ocre más oscuro lo sube, pero se junta con comunidad y escuela (ΔE00 de 9 a 10 en visión
 * normal y menos de 3 en daltonismo), así que se dejó. Comunidad queda a 14,5 de ΔE00 de escuela (6,4 con deuteranopía): ahí separa el ícono.
 */
export const COLOR_DE_CLASE: Readonly<Record<ClaseDeLugar, string>> = {
  plaza: '#005654',
  parque: '#416900',
  escuela: '#7a0e00',
  deporte: '#005ba8',
  supermercado: '#9b6a08',
  banco: '#3b0080',
  'centro-medico': '#a90060',
  comunidad: '#6d4326',
}

/** El ícono de cada clase, por nombre de `src/data/iconos.ts`. */
export const ICONO_DE_CLASE: Readonly<Record<ClaseDeLugar, string>> = {
  plaza: 'centro-comercial',
  parque: 'parque',
  escuela: 'book-a',
  deporte: 'pelotas',
  supermercado: 'carrito',
  banco: 'banknote',
  'centro-medico': 'cross',
  comunidad: 'users',
}

/** El fondo de una tarjeta con el cursor encima (lime-50): el peor de los dos fondos donde se lee texto de clase. */
const FONDO_CON_CURSOR = '#f3f8ea'

/**
 * El color de la clase como letra sobre una tarjeta, con y sin el cursor encima. Casi todas pasan 4,5:1
 * tal cual; la que no (supermercado, 4,36 con el cursor) se oscurece en su propio tono lo justo.
 */
function tintaDeClase(color: string): string {
  const { h, s, l } = hslDe(color)
  for (let luz = l; luz >= 12; luz -= 1) {
    const candidato = luz === l ? color : hsl(h, s, luz)
    if (contraste(candidato, ARENA) >= 4.5 && contraste(candidato, FONDO_CON_CURSOR) >= 4.5) {
      return candidato
    }
  }
  return color
}

export const TINTA_DE_CLASE: Readonly<Record<ClaseDeLugar, string>> = Object.fromEntries(
  Object.entries(COLOR_DE_CLASE).map(([clase, color]) => [clase, tintaDeClase(color)]),
) as Record<ClaseDeLugar, string>

/**
 * Las variables CSS de una clase, para un `style`: el color, el texto que va encima y la tinta para
 * cuando el color hace de letra (la zona en una tarjeta).
 */
export const claseVars = (clase: ClaseDeLugar): Record<string, string> => ({
  '--clase': COLOR_DE_CLASE[clase],
  '--clase-on': ARENA,
  '--clase-tinta': TINTA_DE_CLASE[clase],
})
