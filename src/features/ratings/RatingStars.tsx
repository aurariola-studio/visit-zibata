/**
 * Calificación de un lugar en estrellas, de media en media, guardada en este dispositivo.
 *
 * La mitad izquierda de cada estrella pone el medio punto y la derecha el entero, como en cualquier
 * sitio que admite medias: al pasar por encima, la escala se llena hasta donde caería la nota y el
 * texto dice cuál es, así que se ve antes de soltar. Arrastrando, con el dedo o el ratón, la nota queda
 * donde se suelta, y soltar fuera de las estrellas la quita. Con teclado pasa lo mismo al enfocar cada
 * valor, porque sigue siendo un grupo de radios nativo. Volver a pulsar la nota puesta la quita.
 */
import { Star } from 'lucide-react'
import { useId, useRef, useState } from 'react'
import { formatNumber, t } from '../../i18n/index.ts'
import { ponerNota } from '../marcas/marcas.ts'
import styles from './RatingStars.module.css'
import { type RatingValue, useRatings } from './useRatings.ts'

const STARS = [1, 2, 3, 4, 5] as const

/** Lo que tiene que moverse el puntero para que sea un arrastre y no un toque. */
const ARRASTRE_PX = 8

/** Cuánto puede pasarse el dedo de las estrellas, por cualquier lado, sin que cuente como salirse. */
const ORILLA_PX = 24

/**
 * La nota bajo el puntero, o 0 si está fuera de las estrellas y de su orilla. Es la de la última mitad que
 * empieza a su izquierda, así que el hueco entre estrellas también da nota, y pasarse un poco por una punta
 * da la de esa punta. Por posición y no por `event.target`, que en táctil se queda en la estrella donde
 * empezó el gesto.
 */
export function notaEn(escala: HTMLElement, x: number, y: number): RatingValue | 0 {
  const mitades = [...escala.querySelectorAll<HTMLElement>('[data-value]')]
  const primera = mitades[0]?.getBoundingClientRect()
  const ultima = mitades.at(-1)?.getBoundingClientRect()
  const fila = escala.getBoundingClientRect()
  if (!primera || !ultima) return 0
  if (x < primera.left - ORILLA_PX || x > ultima.right + ORILLA_PX) return 0
  if (y < fila.top - ORILLA_PX || y > fila.bottom + ORILLA_PX) return 0
  const mitad = mitades.filter((m) => m.getBoundingClientRect().left <= x).at(-1) ?? mitades[0]
  return Number(mitad?.dataset.value) as RatingValue
}

/** Cuánto se llena la estrella en esa posición con una nota dada: nada, la mitad o entera. */
function fillOf(value: number | null, position: number): 0 | 0.5 | 1 {
  if (value === null) return 0
  const filled = Math.min(1, Math.max(0, value - (position - 1)))
  return filled >= 1 ? 1 : filled >= 0.5 ? 0.5 : 0
}

export function RatingStars({
  placeId,
  placeName,
  demoValue,
  enFila = false,
}: {
  placeId: string
  placeName: string
  /** En la demostración, la nota que se enciende sin guardarla. */
  demoValue?: number | null
  /**
   * Dentro de la fila Visitado de la ficha: sin ancho propio, con la tinta del sector y la nota
   * debajo de las estrellas en vez de al lado.
   */
  enFila?: boolean
}) {
  const { ratingOf } = useRatings()
  // La regla (hace falta Visitado) vive en `marcas.ts`; esto solo pone o quita la nota.
  const rate = (id: string, value: RatingValue) =>
    ponerNota(id, ratingOf(id) === value ? null : value)
  const demo = demoValue !== undefined
  const current = demo ? demoValue : ratingOf(placeId)
  const [preview, setPreview] = useState<number | null>(null)
  const groupId = useId()
  const shown = preview ?? current
  /** Dónde empezó la pulsación, y si ya es un arrastre. */
  const gesto = useRef<{ x: number; arrastra: boolean } | null>(null)

  const half = (position: number, side: 'left' | 'right') => {
    const value = (side === 'left' ? position - 0.5 : position) as RatingValue
    return (
      <label className={styles.half} data-side={side} key={side}>
        <input
          type="radio"
          name={groupId}
          value={value}
          checked={current === value}
          aria-label={t('rating.set', {
            count: value,
            value: formatNumber(value),
            name: placeName,
          })}
          onChange={() => {
            if (!demo) rate(placeId, value)
            // Elegida la nota, el texto pasa a confirmarla; la vista previa vuelve al siguiente hover.
            setPreview(null)
          }}
          onClick={() => {
            // Volver a pulsar la actual la quita (el change no se dispara si ya está marcada).
            if (!demo && current === value) rate(placeId, value)
            setPreview(null)
          }}
          onFocus={() => setPreview(value)}
          onBlur={() => setPreview(null)}
        />
      </label>
    )
  }

  return (
    <div className={styles.rating} data-en-fila={enFila || undefined}>
      <fieldset
        className={styles.scale}
        onPointerDown={(event) => {
          if (event.button === 0) gesto.current = { x: event.clientX, arrastra: false }
        }}
        onPointerMove={(event) => {
          const actual = gesto.current
          if (actual && !actual.arrastra && event.buttons > 0) {
            if (Math.abs(event.clientX - actual.x) > ARRASTRE_PX) {
              actual.arrastra = true
              event.currentTarget.setPointerCapture(event.pointerId)
            }
          }
          const nota = notaEn(event.currentTarget, event.clientX, event.clientY)
          // Arrastrando, salirse enseña las estrellas vacías; solo pasando el ratón no cambia nada.
          setPreview(gesto.current?.arrastra ? nota : nota || null)
        }}
        onPointerUp={(event) => {
          if (!gesto.current?.arrastra) return
          const valor = notaEn(event.currentTarget, event.clientX, event.clientY)
          // `rate` con la nota puesta la quita: es lo que se hace al soltar fuera, y lo que no se hace
          // al volver arrastrando a la misma.
          if (!demo && valor === 0 && current !== null) rate(placeId, current as RatingValue)
          if (!demo && valor !== 0 && valor !== current) rate(placeId, valor)
          setPreview(null)
          // Con el dedo no llega clic después de arrastrar: sin esto, el siguiente que llegara se perdería.
          if (event.pointerType !== 'mouse') gesto.current = null
        }}
        onPointerCancel={() => {
          // El navegador se quedó el gesto para desplazar la ficha: no se califica.
          gesto.current = null
          setPreview(null)
        }}
        onClickCapture={(event) => {
          // El clic que sigue a un arrastre con ratón no es un toque. El del teclado (`detail` 0) sí pasa.
          if (!gesto.current?.arrastra || event.detail === 0) return
          gesto.current = null
          event.preventDefault()
          event.stopPropagation()
        }}
        onPointerLeave={() => setPreview(null)}
      >
        <legend className={styles.legend}>{t('rating.legend')}</legend>
        {STARS.map((position) => (
          <span key={position} className={styles.star} data-fill={fillOf(shown, position)}>
            <Star className={styles.empty} />
            <Star className={styles.filled} />
            <span className={styles.hit} data-side="left" data-value={position - 0.5}>
              {half(position, 'left')}
            </span>
            <span className={styles.hit} data-side="right" data-value={position}>
              {half(position, 'right')}
            </span>
          </span>
        ))}
      </fieldset>
      <p className={styles.note}>
        {preview
          ? t('rating.preview', { value: formatNumber(preview), count: preview })
          : preview === 0 || current === null
            ? t('rating.hint')
            : t('rating.yours', { value: formatNumber(current), count: current })}
      </p>
    </div>
  )
}
