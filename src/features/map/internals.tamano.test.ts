import { expect, it, vi } from 'vitest'
import { tamanoDelMapa } from './internals.ts'

// Leer `clientWidth` a mitad de un gesto obliga a maquetar; si el mapa ya sabe cuánto mide, no se pregunta.
it('lee el tamaño de la cámara sin tocar el documento', () => {
  const getContainer = vi.fn()
  const mapa = { getContainer, _camera: { transform: { width: 412, height: 915 } } }
  expect(tamanoDelMapa(mapa)).toEqual({ ancho: 412, alto: 915 })
  expect(getContainer).not.toHaveBeenCalled()
})
