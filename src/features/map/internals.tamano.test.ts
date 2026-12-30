import { expect, it, vi } from 'vitest'
import { cajaDelMapa, tamanoDelMapa } from './internals.ts'

// Leer `clientWidth` a mitad de un gesto obliga a maquetar; si el mapa ya sabe cuánto mide, no se pregunta.
it('lee el tamaño de la cámara sin tocar el documento', () => {
  const getContainer = vi.fn()
  const mapa = { getContainer, _camera: { transform: { width: 412, height: 915 } } }
  expect(tamanoDelMapa(mapa)).toEqual({ ancho: 412, alto: 915 })
  expect(getContainer).not.toHaveBeenCalled()
})

it('en movimiento no vuelve a preguntar la caja, salvo que el mapa cambie de tamaño', () => {
  const getBoundingClientRect = vi.fn(() => ({ width: 412, height: 915 }) as DOMRect)
  const transform = { width: 412, height: 915 }
  let moviendo = false
  const mapa = {
    getContainer: () => ({ getBoundingClientRect }) as unknown as HTMLElement,
    isMoving: () => moviendo,
    _camera: { transform },
  }
  cajaDelMapa(mapa)
  moviendo = true
  cajaDelMapa(mapa)
  expect(getBoundingClientRect).toHaveBeenCalledTimes(1)
  transform.height = 600
  cajaDelMapa(mapa)
  expect(getBoundingClientRect).toHaveBeenCalledTimes(2)
})
