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
import { PIN, PIN_VARS } from './pinDims.ts'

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
}

const centro = PIN.cuerpo / 2
const ALTO_SILUETA = PIN.cuerpo + PIN.pico

export const estiloDeClase = (clase: ClaseDeLugar): CSSProperties => ({
  ...PIN_VARS,
  ...claseVars(clase),
})

export function PinDeLugar({
  clase,
  nombre,
  lado = 'derecha',
  numero,
  proximamente,
  circulo,
}: PinDeLugarProps) {
  if (circulo) {
    return <span className={styles.circulo} data-proximamente={proximamente || undefined} />
  }
  return (
    <span
      className={styles.pin}
      data-lado={lado}
      data-alargado={nombre ? true : undefined}
      data-proximamente={proximamente || undefined}
    >
      <svg className={styles.silueta} height={ALTO_SILUETA} aria-hidden="true" focusable="false">
        <rect x="0" y="0" width="100%" height={PIN.cuerpo} rx={PIN.radio} />
        {/* El relleno del pico y un parche sobre el borde del cuerpo, para que no quede línea entre los dos. */}
        <path
          className={styles.relleno}
          d={`M${centro - PIN.picoMedio} ${PIN.cuerpo - 1}H${centro + PIN.picoMedio}L${centro} ${ALTO_SILUETA}Z`}
        />
        <path
          className={styles.borde}
          d={`M${centro - PIN.picoMedio} ${PIN.cuerpo}L${centro} ${ALTO_SILUETA}L${centro + PIN.picoMedio} ${PIN.cuerpo}`}
        />
      </svg>
      <span className={styles.cuerpo}>
        <CategoryIcon name={ICONO_DE_CLASE[clase]} size={PIN.icono} aria-hidden="true" />
        {nombre ? <span className={styles.nombre}>{nombre}</span> : null}
        {numero === undefined ? null : (
          <span className={styles.numero} aria-hidden="true">
            <span className={styles.cifra}>{numero}</span>
          </span>
        )}
      </span>
    </span>
  )
}
