/**
 * Mide lo que ocupa una barra de desplazamiento en este navegador y lo deja en `--barra-w`.
 *
 * Las hojas reservan el hueco de la barra siempre (`scrollbar-gutter: stable`) y descuentan esa
 * medida de su relleno derecho, para que el margen de la derecha sea el de la izquierda. Donde la
 * barra se dibuja encima (un iPhone, un Mac con barras ocultas) el hueco es 0 y no hay nada que
 * descontar: por eso se mide en vez de escribir 8.
 *
 * La caja de medida lleva lo mismo que las hojas (`overflow-y: auto` y `scrollbar-gutter: stable`):
 * mide el hueco que el navegador reserva, que es justo lo que se resta. Donde `scrollbar-gutter`
 * existe la caja lleva además contenido que se pasa, porque WebKit solo da la medida de la barra con
 * barra (vacía daba 0 y la hoja reservaba 8, con lo que el margen derecho salía 8 de más). Donde no
 * existe se deja vacía: una hoja que no se desplaza tampoco reserva nada ahí, y la medida no tiene
 * que ser una barra que la hoja no tiene. Con `overflow: scroll`, Chromium sin pantalla da 0 y luego
 * reserva 8 en las hojas.
 */
export function medirBarra(): void {
  const caja = document.createElement('div')
  caja.style.cssText =
    'position:absolute;visibility:hidden;width:50px;height:50px;overflow-y:auto;scrollbar-gutter:stable'
  if (typeof CSS !== 'undefined' && CSS.supports('scrollbar-gutter', 'stable')) {
    const relleno = document.createElement('div')
    relleno.style.height = '100px'
    caja.append(relleno)
  }
  document.body.append(caja)
  const ancho = caja.offsetWidth - caja.clientWidth
  caja.remove()
  document.documentElement.style.setProperty('--barra-w', `${ancho}px`)
}
