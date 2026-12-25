/**
 * La fila Visitado de la ficha: el paso consciente que abre el corazón y las estrellas.
 *
 * Antes de marcar es un renglón de borde punteado, "Ya lo visité". Al marcar se rellena con el pastel
 * del sector del local, dice "Visitado" y deja ver las estrellas a la derecha. Quitar Visitado se hace
 * pulsando la palabra "Visitado", sin confirmación: borra el corazón y las estrellas, y el aviso
 * (`AvisoDeMarcas`) ofrece Deshacer. Las estrellas son un control aparte, no un botón dentro de otro.
 */
import { CircleCheck } from 'lucide-react'
import type { CSSProperties } from 'react'
import { sectorVars } from '../../config/sectorColors.ts'
import { t } from '../../i18n/index.ts'
import { RatingStars } from '../ratings/RatingStars.tsx'
import { quitarVisitadoConAviso } from './avisos.ts'
import { marcarVisitado } from './marcas.ts'
import { useVisitado } from './useMarcas.ts'
import styles from './VisitadoFila.module.css'

export function VisitadoFila({
  placeId,
  placeName,
  sectorId,
  demo,
}: {
  placeId: string
  placeName: string
  sectorId: string | null | undefined
  /** En la demostración del tutorial: el estado que se enseña, sin tocar las marcas reales. */
  demo?: { visitado: boolean; nota: number | null }
}) {
  const real = useVisitado(placeId)
  const visitado = demo ? demo.visitado : real
  return (
    <div
      className={styles.fila}
      data-visitado={visitado}
      style={sectorVars(sectorId) as CSSProperties}
      data-nosnippet=""
    >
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
        <CircleCheck aria-hidden="true" />
        <span>{visitado ? t('marcas.visitado') : t('marcas.visitarAntes')}</span>
      </button>
      {visitado && (
        <RatingStars placeId={placeId} placeName={placeName} demoValue={demo?.nota} enFila />
      )}
    </div>
  )
}
