// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { medirBarra } from './barra.ts'

describe('medirBarra', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    document.documentElement.style.removeProperty('--barra-w')
  })

  it('deja la diferencia entre el ancho total y el útil', () => {
    vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(58)
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(50)
    medirBarra()
    expect(document.documentElement.style.getPropertyValue('--barra-w')).toBe('8px')
  })

  it('deja 0 donde la barra se dibuja encima', () => {
    vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(50)
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(50)
    medirBarra()
    expect(document.documentElement.style.getPropertyValue('--barra-w')).toBe('0px')
  })

  it('no deja la caja de medida en el documento', () => {
    medirBarra()
    expect(document.body.children).toHaveLength(0)
  })
})
