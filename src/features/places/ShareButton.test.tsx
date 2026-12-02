// @vitest-environment jsdom
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { setLocale } from '../../i18n/index.ts'
import { _colaParaPruebas } from '../../lib/eventos.ts'
import { ShareButton } from './ShareButton.tsx'

// El id y el slug difieren a propósito: 68 de los 250 locales visibles los tienen distintos.
const LUGAR = {
  id: 'tomassa-plaza-luna',
  name: 'Tomassa',
  slug: 'tomassa',
  giros: 'Pizzería e Italiana',
  plazaName: 'Plaza Luna',
}

function conNavegador(parches: Record<string, unknown>) {
  for (const [clave, valor] of Object.entries(parches)) {
    Object.defineProperty(navigator, clave, { value: valor, configurable: true, writable: true })
  }
}

afterEach(async () => {
  for (const clave of ['share', 'clipboard']) Reflect.deleteProperty(navigator, clave)
  vi.restoreAllMocks()
  // El idioma es estado del módulo: se devuelve a español entre pruebas.
  await setLocale('es')
})

describe('ShareButton', () => {
  it('cuenta la compartición con el id del lugar, que es lo que el Worker acepta, y no con su slug', async () => {
    _colaParaPruebas().splice(0)
    conNavegador({ share: vi.fn().mockResolvedValue(undefined) })
    render(<ShareButton {...LUGAR} />)

    await userEvent.click(screen.getByRole('button', { name: 'Compartir Tomassa' }))
    await vi.waitFor(() =>
      expect(_colaParaPruebas()).toEqual([{ tipo: 'compartir', destino: 'tomassa-plaza-luna' }]),
    )
    _colaParaPruebas().splice(0)
  })

  it('comparte el nombre, los giros y la zona, con la URL canónica del lugar', async () => {
    const hoja = vi.fn().mockResolvedValue(undefined)
    conNavegador({ share: hoja })
    render(<ShareButton {...LUGAR} />)

    await userEvent.click(screen.getByRole('button', { name: 'Compartir Tomassa' }))
    const carga = hoja.mock.calls[0]?.[0]
    expect(carga.text).toBe('Tomassa · Pizzería e Italiana · Plaza Luna. Conoce más en')
    expect(carga.url).toMatch(/\/lugar\/tomassa$/)
    expect(carga.url).not.toContain('#')
  })

  it('en inglés el mensaje cierra con "Learn more at"', async () => {
    await setLocale('en')
    const hoja = vi.fn().mockResolvedValue(undefined)
    conNavegador({ share: hoja })
    render(<ShareButton {...LUGAR} />)

    await userEvent.click(screen.getByRole('button', { name: 'Share Tomassa' }))
    expect(hoja.mock.calls[0]?.[0].text).toBe(
      'Tomassa · Pizzería e Italiana · Plaza Luna. Learn more at',
    )
  })

  it('sin hoja del sistema copia el enlace y lo acusa donde estaba el dedo', async () => {
    conNavegador({ clipboard: { writeText: vi.fn().mockResolvedValue(undefined) } })
    render(<ShareButton {...LUGAR} />)

    await userEvent.click(screen.getByRole('button', { name: 'Compartir Tomassa' }))
    // El acuse es el propio botón, y se anuncia sin robar el foco.
    expect(await screen.findByRole('button', { name: 'Copiado' })).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('Copiado')
  })

  it('no se dibuja si el navegador no puede ni compartir ni copiar', () => {
    const { container } = render(<ShareButton {...LUGAR} />)
    expect(container).toBeEmptyDOMElement()
  })
})
