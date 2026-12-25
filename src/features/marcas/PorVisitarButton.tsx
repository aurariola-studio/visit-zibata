/**
 * Por visitar: "quiero ir". Privada, solo para esta persona. Va al lado del corazón en la barra de la
 * ficha. Una vez visitado el local se atenúa, porque ahí la marca es Visitado.
 */
import { Bookmark } from 'lucide-react'
import { t } from '../../i18n/index.ts'
import { ponerPorVisitar } from './marcas.ts'
import styles from './PorVisitarButton.module.css'
import { usePorVisitar, useVisitado } from './useMarcas.ts'

export function PorVisitarButton({
  placeId,
  placeName,
  demo,
}: {
  placeId: string
  placeName: string
  /** En la demostración del tutorial, la marca se enciende sin tocar las reales. */
  demo?: { activo: boolean; apagado: boolean }
}) {
  const guardado = usePorVisitar(placeId)
  const visitado = useVisitado(placeId)
  const active = demo ? demo.activo : guardado
  const apagado = demo ? demo.apagado : visitado
  const label = t(active ? 'marcas.porVisitarRemove' : 'marcas.porVisitarAdd', { name: placeName })
  return (
    <button
      type="button"
      className={styles.button}
      aria-pressed={active}
      aria-disabled={apagado}
      aria-label={label}
      title={t('marcas.porVisitar')}
      onClick={() => {
        if (!demo && !apagado) ponerPorVisitar(placeId, !active)
      }}
    >
      <Bookmark aria-hidden="true" fill={active ? 'currentColor' : 'none'} />
    </button>
  )
}
