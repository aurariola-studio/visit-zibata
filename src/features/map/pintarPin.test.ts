// @vitest-environment jsdom
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { ESPERA_AL_OCULTAR, pintarPin } from './PinDeLugar.tsx'

const armar = () => {
  const mapa = document.createElement('div')
  const pines = ['uno', 'dos', 'tres'].map((id) => {
    const pin = document.createElement('div')
    pin.id = id
    mapa.append(pin)
    return pin
  })
  document.body.replaceChildren(mapa)
  return { mapa, dos: pines[1] as HTMLElement }
}
const orden = (mapa: HTMLElement) => [...mapa.children].map((pin) => pin.id)

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

test('un pin oculto sale tras desvanecerse y vuelve a su mismo sitio', () => {
  const { mapa, dos } = armar()
  pintarPin(dos, false)
  vi.advanceTimersByTime(ESPERA_AL_OCULTAR - 1)
  expect(orden(mapa)).toEqual(['uno', 'dos', 'tres'])
  vi.advanceTimersByTime(1)
  expect(orden(mapa)).toEqual(['uno', 'tres'])
  // Repetir que sigue oculto no mueve nada.
  pintarPin(dos, false)
  pintarPin(dos, true)
  expect(orden(mapa)).toEqual(['uno', 'dos', 'tres'])
  expect(mapa.childNodes).toHaveLength(3)
  expect(dos.dataset.ocultoAntes).toBe('')
})

test('si vuelve a verse antes de salir, no sale', () => {
  const { mapa, dos } = armar()
  pintarPin(dos, false)
  pintarPin(dos, true)
  vi.advanceTimersByTime(ESPERA_AL_OCULTAR)
  expect(orden(mapa)).toEqual(['uno', 'dos', 'tres'])
})

test('uno que nunca se ocultó no queda marcado', () => {
  const { dos } = armar()
  pintarPin(dos, true)
  expect(dos.dataset.ocultoAntes).toBeUndefined()
})

const tocar = (tipo: string, desde: HTMLElement, dedos: HTMLElement[]) => {
  const evento = new Event(tipo, { bubbles: true })
  Object.defineProperty(evento, 'touches', { value: dedos.map((target) => ({ target })) })
  desde.dispatchEvent(evento)
}

test('con un dedo encima no sale, y sale al levantarlo', () => {
  const { mapa, dos } = armar()
  tocar('touchstart', dos, [dos])
  pintarPin(dos, false)
  vi.advanceTimersByTime(ESPERA_AL_OCULTAR * 3)
  expect(orden(mapa)).toEqual(['uno', 'dos', 'tres'])
  tocar('touchend', dos, [])
  vi.advanceTimersByTime(ESPERA_AL_OCULTAR)
  expect(orden(mapa)).toEqual(['uno', 'tres'])
})

test('con el foco del teclado no sale', () => {
  const { mapa, dos } = armar()
  dos.tabIndex = 0
  dos.focus()
  pintarPin(dos, false)
  vi.advanceTimersByTime(ESPERA_AL_OCULTAR * 3)
  expect(orden(mapa)).toEqual(['uno', 'dos', 'tres'])
  dos.blur()
  vi.advanceTimersByTime(ESPERA_AL_OCULTAR)
  expect(orden(mapa)).toEqual(['uno', 'tres'])
})
