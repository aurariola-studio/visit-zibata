/** Los locales que esta persona quiere conocer, en este dispositivo. Privados: ver `marcas.ts`. */
import { createLocalStore } from '../../lib/localStore.ts'

const EMPTY: ReadonlySet<string> = new Set()

export const porVisitarStore = createLocalStore<ReadonlySet<string>>(
  'zibata:por-visitar',
  (raw) =>
    new Set(Array.isArray(raw) ? raw.filter((id): id is string => typeof id === 'string') : []),
  (value) => [...value],
  EMPTY,
)
