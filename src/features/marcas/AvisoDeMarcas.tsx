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
import { useVisits } from '../visits/useVisits.ts'
import styles from './AvisoDeMarcas.module.css'
import { cerrarAviso, deshacerAviso, useAviso } from './avisos.ts'

const DURACION_MS = 8000

export function AvisoDeMarcas() {
  const aviso = useAviso()
  const { visits } = useVisits()
  const [pausado, setPausado] = useState(false)

  // Si la persona vuelve a marcar Visitado en el mismo local, Deshacer pisaría lo nuevo: se cierra.
  const idDelLocal = aviso?.placeId
  const otraVez = idDelLocal !== undefined && (visits.get(idDelLocal)?.length ?? 0) > 0
  useEffect(() => {
    if (otraVez) cerrarAviso()
  }, [otraVez])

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

  const texto = aviso
    ? aviso.copia.corazon && aviso.copia.nota !== null
      ? t('marcas.quitado.todo')
      : aviso.copia.corazon
        ? t('marcas.quitado.corazon')
        : aviso.copia.nota !== null
          ? t('marcas.quitado.estrellas')
          : t('marcas.quitado.nada')
    : ''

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
