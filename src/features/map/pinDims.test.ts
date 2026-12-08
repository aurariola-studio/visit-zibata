import { describe, expect, it } from 'vitest'
import { PIN, PIN_VARS } from './pinDims.ts'

describe('pinDims', () => {
  it('las variables CSS dicen lo mismo que los números que leen los dos repartos de sitio', () => {
    expect(PIN_VARS['--pin-cuerpo']).toBe(`${PIN.cuerpo}px`)
    expect(PIN_VARS['--pin-pico']).toBe(`${PIN.pico}px`)
    expect(PIN_VARS['--pin-icono']).toBe(`${PIN.icono}px`)
    expect(PIN_VARS['--pin-circulo']).toBe(`${PIN.circulo}px`)
    expect(PIN_VARS['--pin-toque']).toBe(`${PIN.toque}px`)
    expect(PIN_VARS['--pin-insignia-ancho']).toBe(`${PIN.insignia.ancho}px`)
    expect(PIN_VARS['--pin-insignia-alto']).toBe(`${PIN.insignia.alto}px`)
  })

  it('el área pulsable del círculo no baja de los 24 px de WCAG 2.2 AA', () => {
    expect(PIN.toque).toBeGreaterThanOrEqual(24)
    expect(PIN.toque).toBeGreaterThanOrEqual(PIN.circulo)
  })
})
