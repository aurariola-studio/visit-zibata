// @vitest-environment jsdom
import { createElement, useLayoutEffect } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, it, vi } from 'vitest'

const puerta = vi.hoisted(() => {
  let abrir: () => void = () => {}
  const abierta = new Promise<void>((resolve) => {
    abrir = resolve
  })
  return { abierta, abrir: () => abrir(), lista: false }
})

vi.mock('./iconos-de-mascotas.tsx', async (original) => {
  // El módulo se lee antes de la puerta: al abrirla solo quedan microtareas.
  const modulo = await original()
  puerta.lista = true
  await puerta.abierta
  return modulo
})

/*
 * Sin `act`, React pinta y deja los efectos para la tarea siguiente, como en el navegador. Si el fragmento llega en
 * ese hueco, el icono ya pintó su caja vacía y nada más va a volver a pintarlo.
 */
it('un icono pinta su dibujo aunque el fragmento llegue entre su pintado y su efecto', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', false)
  const { CategoryIcon } = await import('./CategoryIcon.tsx')
  const caja = document.createElement('div')
  const raiz = createRoot(caja)
  const primero = createElement(CategoryIcon, { key: 'a', name: 'veterinaria' })
  raiz.render([primero])
  // El primero ya pidió el fragmento, que sigue en camino.
  await vi.waitFor(() => expect(caja.querySelector('span')).not.toBeNull())
  await vi.waitFor(() => expect(puerta.lista).toBe(true))

  function LlegaAhora() {
    useLayoutEffect(() => puerta.abrir(), [])
    return null
  }
  raiz.render([
    primero,
    createElement(CategoryIcon, { key: 'b', name: 'hospital-veterinario' }),
    createElement(LlegaAhora, { key: 'c' }),
  ])
  await vi.waitFor(() => expect(caja.querySelectorAll('svg')).toHaveLength(2), { timeout: 3000 })
  raiz.unmount()
  vi.unstubAllGlobals()
})
