// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { despuesDePintar } from './despuesDePintar.ts'

beforeEach(() => {
  vi.useFakeTimers()
})
afterEach(() => {
  vi.useRealTimers()
})

it('corre una sola vez, ya pintado el cuadro, y no corre si se cancela antes', () => {
  const corre = vi.fn()
  const cancelada = vi.fn()
  despuesDePintar(corre)
  const cancelar = despuesDePintar(cancelada)
  expect(corre).not.toHaveBeenCalled()
  vi.advanceTimersToNextFrame()
  cancelar()
  vi.runAllTimers()
  expect(corre).toHaveBeenCalledTimes(1)
  expect(cancelada).not.toHaveBeenCalled()
})
