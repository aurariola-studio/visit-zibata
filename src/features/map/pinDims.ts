/**
 * Las medidas del marcador del mapa, en un solo sitio. Las leen los dos repartos de sitio (`PlazaMarkers.tsx` y
 * `colocarPuntos.ts`) y el CSS (`PinDeLugar.module.css`, por las variables de `PIN_VARS`), así que una medida no se escribe
 * dos veces ni se queda atrás en una de las dos. `pinDims.test.ts` fija que las variables dicen lo mismo que los números.
 */
export const PIN = {
  /** El cuerpo del pin, cuadrado: es también el ancho del pin sin nombre. */
  cuerpo: 38,
  /** Lo que sobresale el pico por debajo (o por encima, si el pin cuelga). */
  pico: 10,
  /** Mitad de la base del pico. */
  picoMedio: 7,
  radio: 10,
  icono: 24,
  /** Hueco entre el ícono y el nombre, y a los lados. */
  hueco: 7,
  /** El círculo de la vista lejana, y el área que se puede pulsar a su alrededor. */
  circulo: 16,
  toque: 24,
  /** El globo del número: mide esto como mínimo y crece a los dos lados; se centra en la esquina de arriba a la derecha. */
  insignia: { ancho: 26, alto: 24 },
  /** Hueco entre dos marcadores para que no se toquen. */
  holgura: 4,
} as const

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

/** Las medidas como variables CSS, para el `style` de cada marcador. */
export const PIN_VARS: Record<string, string> = {
  '--pin-cuerpo': `${PIN.cuerpo}px`,
  '--pin-pico': `${PIN.pico}px`,
  '--pin-pico-medio': `${PIN.picoMedio}px`,
  '--pin-radio': `${PIN.radio}px`,
  '--pin-icono': `${PIN.icono}px`,
  '--pin-hueco': `${PIN.hueco}px`,
  '--pin-circulo': `${PIN.circulo}px`,
  '--pin-toque': `${PIN.toque}px`,
  '--pin-insignia-ancho': `${PIN.insignia.ancho}px`,
  '--pin-insignia-alto': `${PIN.insignia.alto}px`,
  '--pin-paso': `${PASO_DE_ELEVACION}px`,
}
