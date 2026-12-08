import { describe, expect, it } from 'vitest'
import { etapaDe, PIN, PIN_CHICO, PIN_VARS, pinVars, ZOOM_NOMBRE, ZOOM_PIN } from './pinDims.ts'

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

  it('la escalera sube de círculo a pin pequeño y a pin completo, sin saltarse ninguna etapa', () => {
    expect(etapaDe(ZOOM_PIN - 0.01)).toBe('circulo')
    expect(etapaDe(ZOOM_PIN)).toBe('chico')
    expect(etapaDe(ZOOM_NOMBRE - 0.01)).toBe('chico')
    expect(etapaDe(ZOOM_NOMBRE)).toBe('completo')
  })

  it('el pin pequeño es de verdad más chico y sus variables CSS dicen lo mismo que sus números', () => {
    const v = pinVars('chico')
    expect(v['--pin-cuerpo']).toBe(`${PIN_CHICO.cuerpo}px`)
    expect(v['--pin-icono']).toBe(`${PIN_CHICO.icono}px`)
    expect(PIN_CHICO.cuerpo).toBeLessThan(PIN.cuerpo)
    // Que el salto del círculo al pin pequeño no pase de 2 veces su ancho.
    expect(PIN_CHICO.cuerpo / PIN.circulo).toBeLessThanOrEqual(2)
    expect(PIN_CHICO.toque).toBeGreaterThanOrEqual(24)
  })
})
