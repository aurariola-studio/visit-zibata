import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { ANADIR_POR_VISITAR, MIS_POR_VISITAR, QUITAR_POR_VISITAR } from './por-visitar.ts'

const leer = (ruta: string) => readFileSync(new URL(ruta, import.meta.url), 'utf8')

describe('Por visitar es privada del todo', () => {
  it('ninguna señal pública la lee', () => {
    for (const archivo of ['./senales.ts', './favoritos.ts', './marcas.ts']) {
      expect(leer(archivo), archivo).not.toContain('por_visitar')
    }
  })

  it('no hay índice por lugar: nada la agrega ni la publica', () => {
    const esquema = leer('./esquema-cuentas.sql')
    expect(esquema).toContain('CREATE TABLE IF NOT EXISTS por_visitar')
    expect(esquema).not.toMatch(/ON por_visitar \(lugar_id/)
  })

  it('no guarda nada de la persona ni de su dispositivo', () => {
    const sql = [ANADIR_POR_VISITAR, QUITAR_POR_VISITAR, MIS_POR_VISITAR].join(' ').toLowerCase()
    for (const prohibido of ['ip', 'user_agent', 'correo', 'email', 'nombre', 'referente']) {
      expect(sql).not.toContain(prohibido)
    }
  })

  it('marcarlo dos veces no crea dos filas ni falla', () => {
    expect(ANADIR_POR_VISITAR).toContain('INSERT OR IGNORE')
  })
})
