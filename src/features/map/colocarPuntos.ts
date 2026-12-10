/**
 * Cómo se dibuja cada punto de interés según la distancia a la que se mira, sin tapar nunca un marcador de zona.
 *
 * - Vista completa: un círculo sin ícono, que solo dice que ahí hay algo.
 * - Intermedia: el pin con el ícono, sin nombre.
 * - De cerca: la misma pieza alargada con el nombre, hacia la derecha, la izquierda o colgando por debajo.
 *
 * Manda la zona: de cerca y a media distancia, un punto que pisa un marcador de zona (u otro punto ya puesto) baja un
 * escalón, de nombre a pin y de pin a no verse hasta que alguien se acerque. De lejos pasa igual: un círculo que pisa el área
 * de toque de una zona no se dibuja, porque el toque abriría la zona vecina. Entre dos puntos encimados se ve uno. El punto elegido siempre lleva su nombre.
 *
 * Con un filtro puesto, el que tiene resultados va primero y sube un escalón (de lejos ya es pin) y el que no, baja: de
 * lejos es círculo y de cerca pin sin nombre.
 */

import {
  type Etapa,
  etapaDe,
  medidasDe,
  PIN,
  saleLaInsignia,
  saleLaInsigniaDe,
  ZOOM_NOMBRE,
} from './pinDims.ts'

export interface Caja {
  left: number
  right: number
  top: number
  bottom: number
}

export const MODOS_CON_NOMBRE = [
  'derecha',
  'izquierda',
  'abajo-derecha',
  'abajo-izquierda',
] as const
export type ModoDePunto = (typeof MODOS_CON_NOMBRE)[number] | 'pin' | 'circulo' | 'oculto'

export interface PorColocar {
  id: string
  /** El punto geográfico, en las mismas coordenadas de pantalla que las cajas ocupadas. */
  x: number
  y: number
  /** Ancho de la pieza con el nombre puesto. */
  ancho: number
  elegido: boolean
  /** De 0 a 1: cuándo pasa a completo entre `ZOOM_COMPLETO_PRIMERO` y `ZOOM_COMPLETO_ULTIMO`. Sin ella, a la mitad. */
  posicion?: number
  /** Solo con filtro puesto: si tiene algo de lo filtrado. */
  cumple?: boolean
}

export const etapaConFiltro = (etapa: Etapa, cumple: boolean | undefined): Etapa => {
  if (cumple === true && etapa === 'circulo') return 'chico'
  if (cumple === false && etapa !== 'completo') return 'circulo'
  return etapa
}

/** Desde este zoom los puntos llevan nombre. Antes son el pin pequeño y, de más lejos, un círculo. */
export const NOMBRE_DESDE_ZOOM = ZOOM_NOMBRE

/** Las medidas son las de `pinDims.ts` por la escala, las mismas que lee el CSS. Con el círculo se cuenta el área de toque, un poco más que lo que se ve. */
export const LADO = { cerca: PIN.cuerpo } as const
const HOLGURA = 2
const dimsDe = (escala: number) => ({
  lado: PIN.cuerpo * escala,
  pico: PIN.pico * escala,
  circulo: PIN.circulo * escala + 4,
  escala,
})
type Dims = ReturnType<typeof dimsDe>

export const pisa = (a: Caja, b: Caja) =>
  a.left < b.right + HOLGURA &&
  a.right > b.left - HOLGURA &&
  a.top < b.bottom + HOLGURA &&
  a.bottom > b.top - HOLGURA

const dentro = (caja: Caja, vista: Caja) =>
  caja.left >= vista.left &&
  caja.right <= vista.right &&
  caja.top >= vista.top &&
  caja.bottom <= vista.bottom

/** `etapa` solo cambia las medidas del pin sin nombre: con nombre es siempre el completo. */
function cajaDe(
  { x, y, ancho }: PorColocar,
  modo: ModoDePunto,
  lado: number,
  etapa: Etapa = 'completo',
  d: Dims = dimsDe(1),
): Caja {
  if (modo === 'circulo') {
    const r = d.circulo / 2
    return { left: x - r, right: x + r, top: y - r, bottom: y + r }
  }
  const abajo = modo.startsWith('abajo')
  const chico = modo === 'pin' && etapa === 'chico'
  const sale = chico ? saleLaInsigniaDe('chico') : saleLaInsignia(d.escala)
  const pico = chico ? medidasDe('chico', d.escala).pico : d.pico
  const total = modo === 'pin' ? lado : ancho
  // La pieza crece hacia un lado; el ícono y el pico se quedan sobre el punto.
  const left = modo.endsWith('izquierda') ? x + lado / 2 - total : x - lado / 2
  // El globo del número sale por la derecha y por arriba del cuerpo, y también cuenta como sitio ocupado.
  return {
    left,
    right: left + total + sale.derecha,
    top: abajo ? Math.min(y, y + pico - sale.arriba) : y - lado - pico - sale.arriba,
    bottom: abajo ? y + lado + pico : y,
  }
}

/**
 * El sitio que ocupa un punto con su pin sin nombre, para que una zona no se ponga encima: la etiqueta de la zona cede su nombre
 * (o sube de nivel) antes de tapar a un punto. Con el círculo de lejos no hace falta: ahí manda la zona.
 */
export const cajaDePin = (x: number, y: number, etapa: Etapa, escala = 1): Caja =>
  cajaDe(
    { id: '', x, y, ancho: 0, elegido: false },
    'pin',
    etapa === 'chico' ? medidasDe('chico', escala).cuerpo : PIN.cuerpo * escala,
    etapa,
    dimsDe(escala),
  )

/** ¿Toca el círculo de un punto alguna de estas cajas? Con una zona encima, el círculo se queda debajo de ella. */
export const circuloPisa = (
  punto: Pick<PorColocar, 'x' | 'y'>,
  cajas: readonly Caja[],
  escala = 1,
) => {
  const circulo = cajaDe(
    { ...punto, id: '', ancho: 0, elegido: false },
    'circulo',
    0,
    'completo',
    dimsDe(escala),
  )
  return cajas.some((caja) => pisa(circulo, caja))
}

export function colocarPuntos(
  puntos: readonly PorColocar[],
  zonas: readonly Caja[],
  zoom: number,
  vista: Caja,
  compactoBajoZoom: number,
  /** Si se da, se llena con el sitio que ocupa cada punto dibujado: las zonas en obra se apartan de él. */
  ocupadas?: Caja[],
  escala = 1,
): Map<string, ModoDePunto> {
  const d = dimsDe(escala)
  const modos = new Map<string, ModoDePunto>()
  const cajas = new Map<string, Caja>()
  const completa = zoom < compactoBajoZoom
  const etapaDelPunto = (punto: PorColocar): Etapa =>
    etapaConFiltro(completa ? 'circulo' : etapaDe(zoom, punto.posicion), punto.cumple)
  const sinPuntos = (caja: Caja, propio: string) =>
    ![...cajas].some(([id, otra]) => id !== propio && pisa(caja, otra))
  const libre = (caja: Caja, propio: string) =>
    !zonas.some((zona) => pisa(caja, zona)) && sinPuntos(caja, propio)
  const poner = (punto: PorColocar, modo: ModoDePunto, lado: number) => {
    modos.set(punto.id, modo)
    if (modo !== 'oculto') cajas.set(punto.id, cajaDe(punto, modo, lado, etapaDelPunto(punto), d))
  }
  const ladoDelPin = (punto: PorColocar) =>
    etapaDelPunto(punto) === 'chico' ? medidasDe('chico', escala).cuerpo : d.lado
  const conNombre = (punto: PorColocar, ladoDe: number) =>
    MODOS_CON_NOMBRE.find((modo) => {
      const caja = cajaDe(punto, modo, ladoDe, 'completo', d)
      return dentro(caja, vista) && libre(caja, punto.id)
    })

  // El elegido primero y con nombre, haya sitio o no: si no hay uno libre, uno que al menos quepa en la pantalla.
  for (const punto of puntos.filter((p) => p.elegido)) {
    const quepa = () =>
      MODOS_CON_NOMBRE.find((modo) => dentro(cajaDe(punto, modo, d.lado, 'completo', d), vista))
    poner(punto, conNombre(punto, d.lado) ?? quepa() ?? 'derecha', d.lado)
  }
  const resto = puntos
    .filter((p) => !p.elegido)
    .sort((a, b) => Number(b.cumple === true) - Number(a.cumple === true))
  // Primero todos con su forma sin nombre: ningún nombre le quita el sitio a otro punto.
  for (const punto of resto) {
    // Si el pin no cabe, el punto baja a círculo antes que desaparecer: que se vea que hay algo pesa más que su ícono.
    const escalera: ModoDePunto[] =
      etapaDelPunto(punto) === 'circulo' ? ['circulo'] : ['pin', 'circulo']
    const modo =
      escalera.find((m) => {
        const caja = cajaDe(punto, m, ladoDelPin(punto), etapaDelPunto(punto), d)
        // Fuera de la vista (o bajo la barra, la hoja o los controles) no se dibuja: tampoco recibe el foco.
        return dentro(caja, vista) && libre(caja, punto.id)
      }) ?? 'oculto'
    poner(punto, modo, ladoDelPin(punto))
  }
  for (const punto of resto) {
    if (punto.cumple === false || modos.get(punto.id) === 'oculto') continue
    if (etapaDelPunto(punto) !== 'completo') continue
    const modo = conNombre(punto, d.lado)
    if (modo) poner(punto, modo, d.lado)
  }
  ocupadas?.push(...cajas.values())
  return modos
}
