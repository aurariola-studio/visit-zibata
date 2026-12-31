/**
 * El marcador del mapa de todo lugar (zona, punto de interés y "próximamente"): un pin de una sola pieza con el color y el ícono de su
 * clase, el nombre dentro cuando hay sitio y el globo con el número de locales. Solo dibuja; no sabe de mapa, de enlaces ni de
 * dónde se coloca (eso es de `PlazaMarkers`, `PuntoMarkers` y `ComingSoonMarkers`). Las medidas vienen de `pinDims.ts`.
 *
 * La silueta es un SVG detrás del contenido: el cuerpo con esquinas redondeadas ocupa el ancho que le dé el texto y el pico, que
 * va bajo el ícono, se dibuja encima de su borde inferior, así que no hay ninguna línea entre uno y otro.
 */
import type { CSSProperties } from 'react'
import { CategoryIcon } from '../../components/icons/CategoryIcon.tsx'
import { claseVars, ICONO_DE_CLASE } from '../../config/palette.ts'
import type { ClaseDeLugar } from '../../data/puntos.ts'
import styles from './PinDeLugar.module.css'
import { type Etapa, medidasDe, pinVars } from './pinDims.ts'

export interface PinDeLugarProps {
  clase: ClaseDeLugar
  /** Con nombre, el pin se alarga; sin él, es el cuerpo cuadrado con su ícono. */
  nombre?: string
  /** Hacia dónde crece el nombre. El pico y el ícono se quedan sobre el punto. */
  lado?: 'derecha' | 'izquierda'
  /** El número de locales. Sin él no hay globo (un "próximamente" no tiene locales). */
  numero?: number
  /** El mismo pin, vacío y con el borde punteado: un lugar que todavía no abre. */
  proximamente?: boolean
  /** Solo el círculo de la vista lejana. */
  circulo?: boolean
  /** `chico`: el pin pequeño de la etapa intermedia, sin globo. Por omisión, el completo. */
  etapa?: Etapa
  /** La escala de los marcadores (ver `escalaDe` en `pinDims.ts`); 1 si no se da. */
  escala?: number
}

/** Lo que dura el desvanecido de un pin (`--duration-base`, 240 ms) con algo de margen. */
export const ESPERA_AL_OCULTAR = 300

const fuera = new WeakMap<HTMLElement, { hueco: Comment; plazo: ReturnType<typeof setTimeout> }>()

let dedos: ArrayLike<{ target: EventTarget | null }> = []
if (typeof document !== 'undefined')
  for (const tipo of ['touchstart', 'touchend', 'touchcancel'] as const)
    document.addEventListener(
      tipo,
      (evento) => {
        dedos = evento.touches
      },
      { capture: true, passive: true },
    )

/*
 * Un toque sigue yendo al elemento donde empezó: si ese sale del documento, el mapa deja de recibir el arrastre. Y el que
 * tiene el foco lo perdería, con las flechas del teclado detrás.
 */
const enUso = (contenedor: HTMLElement): boolean =>
  contenedor.contains(document.activeElement) ||
  Array.from(dedos).some((dedo) => contenedor.contains(dedo.target as Node))

/**
 * Saca del documento el contenedor de un pin que no enseña nada, cuando termina de desvanecerse, y lo devuelve a su mismo
 * sitio al verse. Oculto pero dentro, el navegador lo recalculaba y componía en cada cuadro de la cámara. MapLibre le sigue
 * dando su posición esté o no. Queda marcado: solo quien ya estuvo oculto entra desvaneciéndose.
 */
export const pintarPin = (contenedor: HTMLElement, visible: boolean): void => {
  const estado = fuera.get(contenedor)
  if (visible && estado) {
    clearTimeout(estado.plazo)
    // Si aún no había salido, el hueco no está puesto en ningún sitio y esto no hace nada.
    if (estado.hueco.parentNode) estado.hueco.replaceWith(contenedor)
    fuera.delete(contenedor)
  } else if (!visible && !estado) {
    contenedor.dataset.ocultoAntes = ''
    const nuevo = {
      hueco: document.createComment(''),
      plazo: setTimeout(function sacar() {
        if (enUso(contenedor)) nuevo.plazo = setTimeout(sacar, ESPERA_AL_OCULTAR)
        else contenedor.replaceWith(nuevo.hueco)
      }, ESPERA_AL_OCULTAR),
    }
    fuera.set(contenedor, nuevo)
  }
}

export const estiloDeClase = (
  clase: ClaseDeLugar,
  etapa: Etapa = 'completo',
  escala = 1,
): CSSProperties => ({
  ...pinVars(etapa, escala),
  ...claseVars(clase),
})

export function PinDeLugar({
  clase,
  nombre,
  lado = 'derecha',
  numero,
  proximamente,
  circulo,
  etapa = 'completo',
  escala = 1,
}: PinDeLugarProps) {
  const m = medidasDe(etapa, escala)
  const centro = m.cuerpo / 2
  const altoSilueta = m.cuerpo + m.pico
  if (circulo) {
    return <span className={styles.circulo} data-proximamente={proximamente || undefined} />
  }
  return (
    <span
      className={styles.pin}
      data-lado={lado}
      data-alargado={nombre ? true : undefined}
      data-proximamente={proximamente || undefined}
      data-etapa={etapa}
    >
      <svg className={styles.silueta} height={altoSilueta} aria-hidden="true" focusable="false">
        <rect x="0" y="0" width="100%" height={m.cuerpo} rx={m.radio} />
        {/* El relleno del pico y un parche sobre el borde del cuerpo, para que no quede línea entre los dos. */}
        <path
          className={styles.relleno}
          d={`M${centro - m.picoMedio} ${m.cuerpo - 1}H${centro + m.picoMedio}L${centro} ${altoSilueta}Z`}
        />
        <path
          className={styles.borde}
          d={`M${centro - m.picoMedio} ${m.cuerpo}L${centro} ${altoSilueta}L${centro + m.picoMedio} ${m.cuerpo}`}
        />
      </svg>
      <span className={styles.cuerpo}>
        <CategoryIcon name={ICONO_DE_CLASE[clase]} size={m.icono} aria-hidden="true" />
        {nombre ? <span className={styles.nombre}>{nombre}</span> : null}
        {numero === undefined || etapa === 'chico' ? null : (
          <span className={styles.numero} data-cifras={String(numero).length} aria-hidden="true">
            <span className={styles.cifra}>{numero}</span>
          </span>
        )}
      </span>
    </span>
  )
}
