/**
 * Capa propia de las esculturas de las rotondas: una malla lisa con luz de sol y de cielo, sin texturas ni datos. Solo se dibuja de cerca (zoom 15,5 o más). Si falla, se quita y el mapa sigue igual, sin la escultura.
 */
import type { CustomLayerInterface, Map as MapLibreMap } from 'maplibre-gl'
import { SUN } from './buildingsLayer.ts'
import { ESCULTURAS, type Escultura, mallaDeEscultura } from './escultura.ts'
import { compileProgram, matrixFor, type RenderArgs } from './gl.ts'

const MIN_ZOOM = 15.5

const VERTEX = `#version 300 es
in vec3 a_p; in vec3 a_n;
uniform mat4 u_matrix; uniform vec3 u_sun; uniform vec3 u_color;
out vec3 v_col;
void main() {
  gl_Position = u_matrix * vec4(a_p, 1.0);
  float d = max(dot(a_n, normalize(u_sun)), 0.0);
  float cielo = 0.5 + 0.5 * a_n.z;
  float altura = clamp(a_p.z / 10.0, 0.0, 1.0);
  vec3 base = u_color * (0.46 + 0.62 * d + 0.18 * cielo) * (0.86 + 0.2 * altura);
  v_col = base;
}`

const FRAGMENT = `#version 300 es
precision mediump float;
in vec3 v_col; out vec4 o;
void main() { o = vec4(v_col, 1.0); }`

export function createEsculturaLayer(
  id: string,
  onFail: (error: unknown) => void,
): CustomLayerInterface {
  let program: WebGLProgram | null = null
  /** Una pieza por escultura y color. */
  let piezas: {
    vao: WebGLVertexArrayObject | null
    buffer: WebGLBuffer | null
    count: number
    ancla: Escultura
    color: [number, number, number]
  }[] = []
  let mapRef: MapLibreMap | null = null
  let failed = false

  const fail = (error: unknown): void => {
    if (failed) return
    failed = true
    onFail(error)
  }

  return {
    id,
    type: 'custom',
    renderingMode: '3d',
    onAdd(map, context) {
      try {
        mapRef = map
        const g = context as WebGL2RenderingContext
        program = compileProgram(g, VERTEX, FRAGMENT)
        const activa = program
        piezas = Object.values(ESCULTURAS).flatMap((ancla) =>
          ancla.partes.map(({ color, cintas }) => {
            const malla = mallaDeEscultura(ancla, cintas)
            const vao = g.createVertexArray()
            const buffer = g.createBuffer()
            g.bindVertexArray(vao)
            g.bindBuffer(g.ARRAY_BUFFER, buffer)
            g.bufferData(g.ARRAY_BUFFER, malla, g.STATIC_DRAW)
            for (const [name, offset] of [
              ['a_p', 0],
              ['a_n', 12],
            ] as const) {
              const loc = g.getAttribLocation(activa, name)
              g.enableVertexAttribArray(loc)
              g.vertexAttribPointer(loc, 3, g.FLOAT, false, 24, offset)
            }
            return { vao, buffer, count: malla.length / 6, ancla, color }
          }),
        )
        g.bindVertexArray(null)
      } catch (error) {
        fail(error)
      }
    },
    render(g, args) {
      if (failed || !program || !mapRef || mapRef.getZoom() < MIN_ZOOM) return
      try {
        const gl = g as WebGL2RenderingContext
        gl.useProgram(program)
        gl.uniform3fv(gl.getUniformLocation(program, 'u_sun'), new Float32Array(SUN))
        gl.enable(gl.DEPTH_TEST)
        gl.depthFunc(gl.LEQUAL)
        gl.depthMask(true)
        gl.disable(gl.CULL_FACE)
        const color = gl.getUniformLocation(program, 'u_color')
        const matriz = gl.getUniformLocation(program, 'u_matrix')
        for (const pieza of piezas) {
          gl.uniformMatrix4fv(matriz, false, matrixFor(args as unknown as RenderArgs, pieza.ancla))
          gl.uniform3fv(color, pieza.color)
          gl.bindVertexArray(pieza.vao)
          gl.drawArrays(gl.TRIANGLES, 0, pieza.count)
        }
        gl.bindVertexArray(null)
      } catch (error) {
        fail(error)
      }
    },
    onRemove(_map, context) {
      const g = context as WebGL2RenderingContext
      for (const pieza of piezas) {
        g.deleteBuffer(pieza.buffer)
        g.deleteVertexArray(pieza.vao)
      }
      if (program) context.deleteProgram(program)
    },
  }
}
