import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('./cuenta.ts', async (original) => ({
  ...(await original<typeof import('./cuenta.ts')>()),
  cabecerasDeCuenta: async () => ({ 'x-zibata-cuenta': 'a'.repeat(43) }),
}))

import { LIMITE_DE_RED_MS } from './cuenta.ts'
import { enviar, enviarEnTandas } from './sincronizar.ts'

const cuerpos = (fetchFalso: ReturnType<typeof vi.fn>) =>
  fetchFalso.mock.calls.map(([, init]) => JSON.parse((init as { body: string }).body))

describe('la cola de envíos', () => {
  const fetchFalso = vi.fn()

  beforeEach(() => {
    vi.useFakeTimers()
    fetchFalso.mockReset()
    vi.stubGlobal('fetch', fetchFalso)
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it('manda en el orden en que se pidió, aunque el primero tarde más en contestar', async () => {
    fetchFalso
      .mockImplementationOnce(
        () => new Promise((listo) => setTimeout(() => listo({ ok: true }), 500)),
      )
      .mockResolvedValue({ ok: true })
    enviar('/api/favoritos', { quitar: ['a'] })
    enviar('/api/calificaciones', { notas: { a: null } })
    enviar('/api/visitas', { fechas: { a: null } })
    await vi.advanceTimersByTimeAsync(1000)
    expect(fetchFalso.mock.calls.map(([ruta]) => ruta)).toEqual([
      '/api/favoritos',
      '/api/calificaciones',
      '/api/visitas',
    ])
  })

  it('un envío que falla no rompe la cola', async () => {
    fetchFalso.mockRejectedValueOnce(new Error('sin red')).mockResolvedValue({ ok: true })
    enviar('/api/favoritos', { anadir: ['a'] })
    enviar('/api/favoritos', { anadir: ['b'] })
    await vi.advanceTimersByTimeAsync(10)
    expect(cuerpos(fetchFalso)).toEqual([{ anadir: ['a'] }, { anadir: ['b'] }])
  })

  it('un envío colgado se corta solo y libera a los que esperan detrás', async () => {
    fetchFalso.mockImplementationOnce(
      (_ruta: string, init: { signal: AbortSignal }) =>
        new Promise((_listo, rechazar) => {
          init.signal.addEventListener('abort', () => rechazar(new Error('cortado')))
        }),
    )
    fetchFalso.mockResolvedValue({ ok: true })
    enviar('/api/favoritos', { anadir: ['colgado'] })
    enviar('/api/favoritos', { anadir: ['siguiente'] })
    await vi.advanceTimersByTimeAsync(LIMITE_DE_RED_MS - 1)
    expect(fetchFalso).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(2)
    expect(cuerpos(fetchFalso)).toEqual([{ anadir: ['colgado'] }, { anadir: ['siguiente'] }])
  })

  it('las tandas parten en cien y conservan el orden', async () => {
    fetchFalso.mockResolvedValue({ ok: true })
    const ids = Array.from({ length: 250 }, (_, i) => `l-${i}`)
    enviarEnTandas('/api/favoritos', ids, (anadir) => ({ anadir }))
    await vi.advanceTimersByTimeAsync(10)
    const tandas = cuerpos(fetchFalso).map((c) => c.anadir)
    expect(tandas.map((t) => t.length)).toEqual([100, 100, 50])
    expect(tandas.flat()).toEqual(ids)
  })
})
