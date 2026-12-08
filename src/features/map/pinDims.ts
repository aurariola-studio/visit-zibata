/**
 * Las medidas del marcador del mapa, en un solo sitio. Las leen los dos repartos de sitio (`PlazaMarkers.tsx` y
 * `colocarPuntos.ts`) y el CSS (`PinDeLugar.module.css`, por las variables de `PIN_VARS`), así que una medida no se escribe
 * dos veces ni se queda atrás en una de las dos. `pinDims.test.ts` fija que las variables dicen lo mismo que los números.
 */
export interface Medidas {
  cuerpo: number
  pico: number
  picoMedio: number
  radio: number
  icono: number
  hueco: number
  circulo: number
  toque: number
  insignia: { ancho: number; alto: number }
  holgura: number
}

export const PIN: Medidas = {
  /** El cuerpo del pin, cuadrado: es también el ancho del pin sin nombre. */
  cuerpo: 32,
  /** Lo que sobresale el pico por debajo (o por encima, si el pin cuelga). */
  pico: 8,
  /** Mitad de la base del pico. */
  picoMedio: 6,
  radio: 8,
  icono: 20,
  /** Hueco entre el ícono y el nombre, y a los lados. */
  hueco: 6,
  /** El círculo de la vista lejana, y el área que se puede pulsar a su alrededor. */
  circulo: 12,
  toque: 24,
  /** El globo del número: mide esto como mínimo y crece a los dos lados; se centra en la esquina de arriba a la derecha. */
  insignia: { ancho: 14, alto: 14 },
  /** Hueco entre dos marcadores para que no se toquen. */
  holgura: 4,
}

/**
 * El pin de la etapa intermedia: sin nombre ni globo, solo el color y el ícono. Existe para que entre el círculo y el pin
 * completo no haya un salto de 12 a 40 px de alto en un solo giro de rueda.
 */
export const PIN_CHICO: Medidas = {
  cuerpo: 24,
  pico: 6,
  picoMedio: 5,
  radio: 6,
  icono: 16,
  hueco: 4,
  circulo: 12,
  toque: 24,
  insignia: { ancho: 14, alto: 14 },
  holgura: 4,
}

/**
 * La escalera de tamaños según el zoom, una sola para zonas, puntos y "próximamente".
 *
 * - `circulo`: de lejos, 12 px sin ícono.
 * - `chico`: el pin pequeño con ícono, sin nombre ni globo.
 * - `completo`: el pin de 32 px con globo, y con nombre donde hay sitio.
 *
 * Con el zoom mínimo (`MAP_LIMITS.minZoom`, y en la práctica 14 en un teléfono) una vuelta de rueda mueve cerca de medio
 * nivel de zoom, así que cada etapa dura entre dos y tres giros.
 */
export type Etapa = 'circulo' | 'chico' | 'completo'
/** Desde este zoom el círculo pasa a pin pequeño. */
export const ZOOM_PIN = 14.7
/** Desde este zoom el pin pasa a completo, con globo y nombre. */
export const ZOOM_NOMBRE = 15.5
export const etapaDe = (zoom: number): Etapa =>
  zoom < ZOOM_PIN ? 'circulo' : zoom < ZOOM_NOMBRE ? 'chico' : 'completo'
export const medidasDe = (etapa: Etapa): Medidas => (etapa === 'chico' ? PIN_CHICO : PIN)
export const altoTotalDe = (m: Medidas) => m.cuerpo + m.pico
export const pasoDe = (m: Medidas) => altoTotalDe(m) + m.holgura
/** El pin pequeño no lleva globo, así que no se sale del cuerpo. */
export const saleLaInsigniaDe = (etapa: Etapa) =>
  etapa === 'chico' ? { derecha: 0, arriba: 0 } : SALE_LA_INSIGNIA

/** Alto del marcador entero, con el pico. */
export const ALTO_TOTAL = PIN.cuerpo + PIN.pico
/** Lo que sube una etiqueta cada nivel de elevación. */
export const PASO_DE_ELEVACION = ALTO_TOTAL + PIN.holgura
/** Lo que se sale el globo del número por la derecha y por arriba del cuerpo. */
export const SALE_LA_INSIGNIA = {
  derecha: PIN.insignia.ancho / 2,
  arriba: PIN.insignia.alto / 2,
} as const
/** Lo que ocupa un pin con nombre además del texto: el hueco de la izquierda, el ícono, el hueco hacia el texto y el de la derecha. */
export const ADORNO_DEL_NOMBRE = PIN.hueco + PIN.icono + PIN.hueco + PIN.hueco + 3

/** Las medidas de una etapa como variables CSS, para el `style` de cada marcador. */
export const pinVars = (etapa: Etapa): Record<string, string> => {
  const m = medidasDe(etapa)
  return {
    '--pin-cuerpo': `${m.cuerpo}px`,
    '--pin-pico': `${m.pico}px`,
    '--pin-pico-medio': `${m.picoMedio}px`,
    '--pin-radio': `${m.radio}px`,
    '--pin-icono': `${m.icono}px`,
    '--pin-hueco': `${m.hueco}px`,
    '--pin-circulo': `${m.circulo}px`,
    '--pin-toque': `${m.toque}px`,
    '--pin-insignia-ancho': `${m.insignia.ancho}px`,
    '--pin-insignia-alto': `${m.insignia.alto}px`,
    '--pin-paso': `${pasoDe(m)}px`,
  }
}
export const PIN_VARS = pinVars('completo')
