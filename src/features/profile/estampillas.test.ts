import { existsSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { CON_ESTAMPILLA } from './estampillas.ts'

const CARPETA = join(process.cwd(), 'public', 'images', 'estampillas')

describe('estampillas', () => {
  it('cada lugar con ilustración tiene su archivo, porque el ícono de respaldo solo cubre a los que no están en la lista', () => {
    for (const id of CON_ESTAMPILLA) {
      expect(
        existsSync(join(CARPETA, `${id}.webp`)),
        `falta public/images/estampillas/${id}.webp`,
      ).toBe(true)
    }
  })

  it('no sobra ningún archivo que la hoja no use', () => {
    const sobran = readdirSync(CARPETA)
      .filter((archivo) => archivo.endsWith('.webp'))
      .map((archivo) => archivo.replace(/\.webp$/, ''))
      .filter((id) => !CON_ESTAMPILLA.has(id))
    expect(sobran).toEqual([])
  })
})
