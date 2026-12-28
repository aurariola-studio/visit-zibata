/**
 * La fila Visitado de la ficha: el "ya fui" y, una vez marcado, las estrellas.
 *
 * Es un botón de la familia de "Compartir", con la misma caja antes y después: lo que cambia al marcar
 * es el icono (el círculo vacío pasa a círculo con visto), la palabra ("Marcar como visitado" pasa a
 * "Visitado") y que aparecen las estrellas a la derecha. Sin color de sector ni borde punteado, como el
 * corazón y Guardado, cuyo estado también es el relleno de su icono.
 *
 * Quitar Visitado se hace pulsando la palabra "Visitado", sin confirmación: borra el corazón y las
 * estrellas, y el aviso (`AvisoDeMarcas`) ofrece Deshacer. Las estrellas son un control aparte, no un
 * botón dentro de otro.
 */
import { Circle, CircleCheck } from 'lucide-react'
import { t } from '../../i18n/index.ts'
import { RatingStars } from '../ratings/RatingStars.tsx'
import { quitarVisitadoConAviso } from './avisos.ts'
import { marcarVisitado } from './marcas.ts'
import { useVisitado } from './useMarcas.ts'
import styles from './VisitadoFila.module.css'

export function VisitadoFila({
  placeId,
  placeName,
  demo,
}: {
  placeId: string
  placeName: string
  /** En la demostración del tutorial: el estado que se enseña, sin tocar las marcas reales. */
  demo?: { visitado: boolean; nota: number | null }
}) {
  const real = useVisitado(placeId)
  const visitado = demo ? demo.visitado : real
  const Icono = visitado ? CircleCheck : Circle
  return (
    <div className={styles.fila} data-visitado={visitado} data-nosnippet="">
      <button
        type="button"
        className={styles.boton}
        aria-pressed={visitado}
        aria-label={t(visitado ? 'marcas.visitadoDe' : 'marcas.visitarAntesDe', {
          name: placeName,
        })}
        onClick={() => {
          if (demo) return
          if (visitado) quitarVisitadoConAviso(placeId)
          else marcarVisitado(placeId)
        }}
      >
        <Icono aria-hidden="true" />
        <span>{visitado ? t('marcas.visitado') : t('marcas.visitarAntes')}</span>
      </button>
      {visitado && (
        <RatingStars placeId={placeId} placeName={placeName} demoValue={demo?.nota} enFila />
      )}
    </div>
  )
}
