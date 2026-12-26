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
