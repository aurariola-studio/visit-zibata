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
/**
 * Desde este zoom el círculo pasa a pin pequeño. Es el mismo 14,3 desde el que las zonas llevaban nombre antes de la escalera:
 * en un teléfono, donde el zoom mínimo es 14, el mapa abre ya con pines y no con círculos.
 */
export const ZOOM_PIN = 14.3
/**
 * Las zonas no pasan por círculo (2026-12-09): son pin pequeño con su ícono desde cualquier zoom al que se llegue (el mínimo es
 * 12,6), y con globo y nombre al acercarse. Con círculos hasta el 14,3 el mapa abría, en un teléfono, con puntos de 12 px y había
 * que acercarse mucho para ver lo que hay; pero sin globos de lejos, para que no se sature. Los puntos y las zonas en obra siguen
 * en círculo hasta `ZOOM_PIN`: son más.
 */
export const ZOOM_PIN_ZONA = 12.5
/**
 * De lejos no todas las zonas son pin: caben tantos pines como entren en esta parte del mapa visible (a ojo, para que no se llene
 * de pines en ninguna pantalla), empezando por las zonas con más locales; el resto, círculo. 8 % da 4 pines en un teléfono chico, 8 en
 * uno mediano y todos en una tableta o una laptop (2,5 % se quedaba corto en el celular y 10 % se acerca a pin en todas, que al propietario
 * le pareció demasiado; elegido el 2026-12-09 tras ver 5, 8 y 10 %, se afina aquí). Nunca menos de 3.
 */
export const PRESUPUESTO_DE_PINES = 0.08
export const MINIMO_DE_PINES = 3
/** Cuántas zonas pueden ser pin de lejos en un mapa de `area` píxeles cuadrados visibles, con `areaDeUnPin` por pin. */
export const pinesQueCaben = (area: number, areaDeUnPin: number) =>
  Math.max(MINIMO_DE_PINES, Math.floor((area * PRESUPUESTO_DE_PINES) / areaDeUnPin))
/**
 * El pin pasa a completo, con globo y nombre, escalonado: no todos en el mismo zoom, para que no aparezcan de golpe una docena de
 * nombres. Cada marcador tiene una posición de 0 a 1 (0 la que más locales tiene) y su umbral cae entre estos dos zooms.
 */
/** Adelantados 0,6 (2026-12-08, tras verlo en el celular del propietario): los nombres salían un nivel de zoom más tarde que antes. */
export const ZOOM_COMPLETO_PRIMERO = 14.7
export const ZOOM_COMPLETO_ULTIMO = 15.1
/** El zoom de la posición intermedia, donde pasa a completo un marcador que no tiene posición propia. */
export const ZOOM_NOMBRE = (ZOOM_COMPLETO_PRIMERO + ZOOM_COMPLETO_ULTIMO) / 2
/** El zoom desde el que un marcador pasa a completo. Es fijo por marcador, así que al acercar y alejar no hay vaivén. */
export const umbralDe = (posicion: number) =>
  ZOOM_COMPLETO_PRIMERO + (ZOOM_COMPLETO_ULTIMO - ZOOM_COMPLETO_PRIMERO) * posicion
export const etapaDe = (zoom: number, posicion = 0.5, zoomPin = ZOOM_PIN): Etapa =>
  zoom < zoomPin ? 'circulo' : zoom < umbralDe(posicion) ? 'chico' : 'completo'
/** Una posición estable de 0 a 1 a partir del id, para lo que no tiene cuántos locales (puntos y zonas en obra). */
export const posicionDeId = (id: string) => {
  let h = 2166136261
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619)
  return (h >>> 0) / 4294967295
}
/** Cada medida por la escala (ver `escalaDe`); el área de toque nunca baja de su valor base, que ya cumple WCAG 2.2 AA. */
const escalar = (m: Medidas, e: number): Medidas =>
  e === 1
    ? m
    : {
        cuerpo: m.cuerpo * e,
        pico: m.pico * e,
        picoMedio: m.picoMedio * e,
        radio: m.radio * e,
        icono: m.icono * e,
        hueco: m.hueco * e,
        circulo: m.circulo * e,
        toque: Math.max(m.toque, m.toque * e),
        insignia: { ancho: m.insignia.ancho * e, alto: m.insignia.alto * e },
        holgura: m.holgura,
      }
export const medidasDe = (etapa: Etapa, escala = 1): Medidas =>
  escalar(etapa === 'chico' ? PIN_CHICO : PIN, escala)
export const altoTotalDe = (m: Medidas) => m.cuerpo + m.pico
export const pasoDe = (m: Medidas) => altoTotalDe(m) + m.holgura
/** El pin pequeño no lleva globo, así que no se sale del cuerpo. */
export const saleLaInsigniaDe = (etapa: Etapa, escala = 1) =>
  etapa === 'chico' ? { derecha: 0, arriba: 0 } : saleLaInsignia(escala)

/** Alto del marcador entero, con el pico. */
export const ALTO_TOTAL = PIN.cuerpo + PIN.pico
/** Lo que sube una etiqueta cada nivel de elevación. */
export const PASO_DE_ELEVACION = ALTO_TOTAL + PIN.holgura
export const pasoDeElevacion = (escala = 1) => pasoDe(medidasDe('completo', escala))
/**
 * Lo que se sale el globo del número por la derecha y por arriba del cuerpo. Por la derecha se cuenta lo de un globo de dos
 * cifras (19,5 px de ancho, 9,75 hacia fuera), no el mínimo de 14: con dos cifras, que es lo habitual, el reparto se quedaba corto.
 */
export const SALE_LA_INSIGNIA = {
  derecha: 10,
  arriba: PIN.insignia.alto / 2,
} as const
export const saleLaInsignia = (escala = 1) =>
  escala === 1
    ? SALE_LA_INSIGNIA
    : { derecha: SALE_LA_INSIGNIA.derecha * escala, arriba: SALE_LA_INSIGNIA.arriba * escala }
/** Lo que ocupa un pin con nombre además del texto: el hueco de la izquierda, el ícono, el hueco hacia el texto y el de la derecha. */
export const ADORNO_DEL_NOMBRE = PIN.hueco + PIN.icono + PIN.hueco + PIN.hueco + 3
/** El ancho que se supone a un pin con nombre mientras no se ha medido: letras de unos 7,2 px y el adorno, todo por la escala. */
export const anchoEstimadoDe = (nombre: string, escala = 1) =>
  (nombre.length * 7.2 + ADORNO_DEL_NOMBRE) * escala

/** Las medidas de una etapa como variables CSS, para el `style` de cada marcador. */
export const pinVars = (etapa: Etapa, escala = 1): Record<string, string> => {
  const m = medidasDe(etapa, escala)
  return {
    '--pin-escala': String(escala),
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

/**
 * La escala de los marcadores, continua: sale del tamaño que tiene el mapa en ese momento y del zoom, no de un tipo de dispositivo.
 *
 * - Ventana: 1 hasta un lado corto de 540 px (teléfonos y cuartos de pantalla, que se quedan como estaban) y de ahí sube en línea
 *   recta hasta 1,35 con un lado corto de 1080. Un pin fijo de 32 px era el 8 % del lado corto en un teléfono y el 3 % en una pantalla
 *   de 1080 de alto; así la proporción se acerca sin que ninguno baje de lo que ya era.
 * - Zoom: 1 hasta el zoom 15,5 y hasta 1,25 en el 18, para que al acercarse (donde los edificios crecen) el pin no se quede diminuto.
 * - Los dos se multiplican, pero la ventana no empuja el resultado más allá de `ESCALA_MAX`.
 *
 * Va por pasos de 0,025 para no rehacer el reparto en cada fotograma de un gesto: son unos diez cambios a lo largo de todo el zoom.
 * Se mueve con la ventana (dividir pantalla, girar, teclado), porque se vuelve a leer del mapa en cada cambio de tamaño.
 */
export const LADO_CORTO_BASE = 540
export const LADO_CORTO_TOPE = 1080
export const ESCALA_DE_VENTANA_MAX = 1.35
export const ZOOM_ESCALA_DESDE = 15.5
export const ZOOM_ESCALA_HASTA = 18
export const ESCALA_DE_ZOOM_MAX = 1.25
/**
 * Tope de los dos juntos: multiplicados, en una computadora acercada el nombre llegaba a 21 px junto a una interfaz de 13.
 * El zoom por sí solo sí puede pasarlo (hasta 1,25), así que en un teléfono nada cambia.
 */
export const ESCALA_MAX = 1.15
const PASO_DE_ESCALA = 0.025

const entre = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v))
export const factorDeVentana = (ancho: number, alto: number) =>
  1 +
  (ESCALA_DE_VENTANA_MAX - 1) *
    entre((Math.min(ancho, alto) - LADO_CORTO_BASE) / (LADO_CORTO_TOPE - LADO_CORTO_BASE), 0, 1)
export const factorDeZoom = (zoom: number) =>
  1 +
  (ESCALA_DE_ZOOM_MAX - 1) *
    entre((zoom - ZOOM_ESCALA_DESDE) / (ZOOM_ESCALA_HASTA - ZOOM_ESCALA_DESDE), 0, 1)
export const escalaDe = (ancho: number, alto: number, zoom: number) => {
  const porZoom = factorDeZoom(zoom)
  const juntos = Math.min(factorDeVentana(ancho, alto) * porZoom, Math.max(ESCALA_MAX, porZoom))
  return Number((Math.round(juntos / PASO_DE_ESCALA) * PASO_DE_ESCALA).toFixed(3))
}

/**
 * Los saltos de etapa también siguen a la ventana: con más espacio (y pines más grandes) el nombre entra antes en zoom, hasta 0,175
 * antes con el factor máximo. Es el zoom con el que se decide la etapa, no el del mapa.
 */
export const zoomDeEtapas = (zoom: number, ancho: number, alto: number) =>
  zoom + (factorDeVentana(ancho, alto) - 1) * 0.5
