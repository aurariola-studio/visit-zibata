/**
 * El aviso de que se quitó Visitado, con Deshacer. Va montado en `Experience` y no dentro de la ficha:
 * quitar Visitado no cierra la ficha, pero un aviso dentro de ella desaparecería con cualquier cambio
 * de panel y Deshacer dejaría de estar a mano.
 *
 * Es una región `status` que está siempre en la página y solo llena cuando hay aviso, para que los
 * lectores de pantalla lo anuncien. Dura ocho segundos y se detiene mientras el puntero o el foco
 * están encima: leer y decidir no tiene prisa.
 */
import { X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { t } from '../../i18n/index.ts'
import { useFavorites } from '../favorites/useFavorites.ts'
import { useRatings } from '../ratings/useRatings.ts'
import { useVisits } from '../visits/useVisits.ts'
import styles from './AvisoDeMarcas.module.css'
import { cerrarAviso, deshacerAviso, useAviso } from './avisos.ts'

const DURACION_MS = 8000

export function AvisoDeMarcas() {
  const aviso = useAviso()
  const { visits } = useVisits()
  const favorites = useFavorites()
  const { ratingOf } = useRatings()
  const [pausado, setPausado] = useState(false)

  // Tras quitar Visitado, si la persona lo vuelve a marcar en el mismo local, Deshacer pisaría lo
  // nuevo: se cierra. El aviso del corazón nace con Visitado puesto, así que no aplica.
  const idDelLocal = aviso?.tipo === 'quitado' ? aviso.placeId : undefined
  const otraVez = idDelLocal !== undefined && (visits.get(idDelLocal)?.length ?? 0) > 0
  // El del corazón caduca si el corazón se quita o llegan estrellas: Deshacer borraría algo que el
  // aviso no menciona.
  const delCorazon = aviso?.tipo === 'corazon' ? aviso.placeId : undefined
  const corazonCambio =
    delCorazon !== undefined && (!favorites.has(delCorazon) || ratingOf(delCorazon) !== null)
  useEffect(() => {
    if (otraVez || corazonCambio) cerrarAviso()
  }, [otraVez, corazonCambio])

  const id = aviso?.id
  useEffect(() => {
    if (id === undefined || pausado) return
    const reloj = setTimeout(cerrarAviso, DURACION_MS)
    return () => clearTimeout(reloj)
  }, [id, pausado])

  // Si el aviso se va con el foco dentro, el foco no puede quedarse en el aire.
  useEffect(() => {
    if (id === undefined) setPausado(false)
  }, [id])

  const copia = aviso?.copia
  const texto = !aviso
    ? ''
    : !copia
      ? t('marcas.corazonMarcaVisita')
      : copia.corazon && copia.nota !== null
        ? t('marcas.quitado.todo')
        : copia.corazon
          ? t('marcas.quitado.corazon')
          : copia.nota !== null
            ? t('marcas.quitado.estrellas')
            : t('marcas.quitado.nada')

  return (
    <div
      className={styles.region}
      role="status"
      aria-live="polite"
      aria-atomic="true"
      data-abierto={aviso ? 'true' : 'false'}
    >
      {aviso && (
        // Cada aviso es un nodo nuevo: el lector lo anuncia entero aunque el texto sea igual.
        // biome-ignore lint/a11y/noStaticElementInteractions: solo detiene la cuenta atrás mientras el puntero o el foco están encima; las acciones son los dos botones de dentro.
        <div
          key={aviso.id}
          className={styles.aviso}
          onPointerEnter={() => setPausado(true)}
          onPointerLeave={() => setPausado(false)}
          onFocus={() => setPausado(true)}
          onBlur={(evento) => {
            if (!evento.currentTarget.contains(evento.relatedTarget)) setPausado(false)
          }}
        >
          <p className={styles.texto}>{texto}</p>
          <button type="button" className={styles.deshacer} onClick={deshacerAviso}>
            {t('marcas.deshacer')}
          </button>
          <button
            type="button"
            className={styles.cerrar}
            onClick={cerrarAviso}
            aria-label={t('marcas.cerrarAviso')}
          >
            <X aria-hidden="true" />
          </button>
        </div>
      )}
    </div>
  )
}
