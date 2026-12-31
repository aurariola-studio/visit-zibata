/**
 * El marcador, "Guardado". Privada, solo para esta persona, y nada más que este botón la cambia: marcar
 * Visitado o el corazón no la tocan. Va al lado del corazón en la barra de la ficha y nunca se apaga.
 */
import { Bookmark } from 'lucide-react'
import { t } from '../../i18n/index.ts'
import { ponerPorVisitar } from './marcas.ts'
import styles from './PorVisitarButton.module.css'
import { usePorVisitar } from './useMarcas.ts'

export function PorVisitarButton({
  placeId,
  placeName,
  demo,
}: {
  placeId: string
  placeName: string
  /** En la demostración del tutorial, la marca se enciende sin tocar las reales. */
  demo?: { activo: boolean }
}) {
  const guardado = usePorVisitar(placeId)
  const active = demo ? demo.activo : guardado
  const label = t(active ? 'marcas.porVisitarRemove' : 'marcas.porVisitarAdd', { name: placeName })
  return (
    <button
      type="button"
      className={styles.button}
      aria-pressed={active}
      aria-label={label}
      title={label}
      onClick={() => {
        if (!demo) ponerPorVisitar(placeId, !active)
      }}
    >
      <Bookmark aria-hidden="true" fill={active ? 'currentColor' : 'none'} />
    </button>
  )
}
