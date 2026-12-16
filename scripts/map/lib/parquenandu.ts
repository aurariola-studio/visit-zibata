/**
 * Parque Nandú (conjuntos.json, `tipo: "parquenandu"`, `parque`): los andadores, el pabellón de techo verde, los dos
 * juegos sobre hule, las mallas, los reflectores, los muretes y las rocas. Las posiciones salen de una foto de dron del
 * propietario ajustada a las canchas que ya estaban (error de 1 a 3 m): no es un levantamiento. Las canchas y las
 * pérgolas siguen en volumenes-propios.json.
 */
import type { Especie } from '../../../src/features/map/realismo/flora.ts'
import type { Punto } from './casas.ts'
import { type Conjunto, casco } from './conjuntos.ts'
import {
  caja,
  en,
  enParque,
  malla,
  ovalo,
  type Pieza,
  reflector,
  rocas,
  type Superficie,
  suave,
  torre,
  tramo,
} from './parque.ts'

/**
 * Los andadores, en el marco del parque. Donde dos se juntan comparten un punto exacto, y cada punta llega a otro
 * andador, a una cancha, al piso de una pérgola, al pabellón o a la rotonda (parquenandu.test.ts lo comprueba). Van por
 * fuera del edificio y del lote de Distrito Nandú.
 */
export const ANDADORES: Record<string, readonly Punto[]> = {
  // La rotonda peatonal del extremo oriente, de 5,5 m de radio.
  Rotonda: Array.from({ length: 13 }, (_, k): Punto => {
    const a = ((k % 12) * Math.PI) / 6
    return [-1475 + 5.5 * Math.cos(a), 1234 + 5.5 * Math.sin(a)]
  }),
  'Andador norte': [
    [-1475 + 5.5 * Math.cos((7 * Math.PI) / 6), 1234 + 5.5 * Math.sin((7 * Math.PI) / 6)],
    [-1485, 1228],
    [-1494.5, 1229],
    [-1508.5, 1231],
    [-1524.5, 1232.5],
    [-1537.5, 1233],
    [-1546.5, 1234.5],
    [-1555.5, 1232.5],
    [-1565, 1233.5],
    [-1575, 1237.5],
    [-1585, 1239],
    [-1596, 1231.5],
  ],
  // Las dos entradas desde la calle del lado norte.
  'Entrada poniente': [
    [-1596, 1231.5],
    [-1599.5, 1240.5],
    [-1601, 1255],
  ],
  'Entrada de la rotonda': [
    [-1475 + 5.5 * Math.cos(Math.PI / 2), 1234 + 5.5 * Math.sin(Math.PI / 2)],
    [-1476.5, 1246],
    [-1478.3, 1255],
  ],
  'Andador de la cancha': [
    [-1596, 1231.5],
    [-1595, 1220.5],
    [-1589, 1209],
    [-1589, 1204.5],
    [-1592.5, 1198],
    [-1599, 1194.5],
    [-1604.1, 1192.5],
  ],
  'Andador central': [
    [-1592.5, 1198],
    [-1593, 1191.5],
    [-1586.5, 1190],
    [-1576.5, 1190.5],
    [-1564, 1190],
    [-1548, 1186],
    [-1540, 1185.8],
    [-1532, 1187.4],
    [-1526, 1186],
    [-1523.5, 1184.3],
  ],
  'Andador sur': [
    [-1564, 1190],
    [-1567, 1183],
    [-1572, 1176.5],
    [-1581, 1172],
    [-1591, 1169],
    [-1600, 1169.5],
    [-1607.5, 1170.5],
    [-1628, 1170.5],
    [-1636, 1167],
    [-1646, 1166],
    [-1657, 1165],
    [-1657.5, 1161.6],
  ],
  'Andador del pabellón': [
    [-1567, 1183],
    [-1576, 1181.8],
    [-1583.3, 1179.8],
  ],
  'Andador de los juegos': [
    [-1589, 1204.5],
    [-1583, 1205.8],
    [-1570, 1206],
    [-1568.6, 1210],
    [-1569, 1217],
    [-1567, 1225],
    [-1565, 1233.5],
  ],
  'Andador del pádel': [
    [-1628, 1170.5],
    [-1635, 1173.5],
    [-1640, 1178],
    [-1640.6, 1181.4],
  ],
}

export const HULE: readonly (readonly Punto[])[] = [
  [
    [-1575, 1212.5],
    [-1582, 1213.5],
    [-1586.5, 1219],
    [-1582, 1225.5],
    [-1574, 1226],
    [-1570.5, 1220.5],
    [-1571, 1215],
  ],
  [
    [-1553, 1207],
    [-1564, 1206],
    [-1567, 1209],
    [-1566.5, 1214],
    [-1563, 1216.5],
    [-1554, 1215],
    [-1550.5, 1210.5],
  ],
]

/** Esquinas de cada pérgola de volumenes-propios.json, para sus bases de piedra. */
const PERGOLAS: readonly (readonly [number, number, number, number])[] = [
  [-1632, 1197, -1627, 1208],
  [-1632, 1180, -1627, 1191],
  [-1582, 1196, -1571, 1201],
  [-1567, 1196, -1556, 1201],
]

export function disponerParqueNandu(): Conjunto {
  const suelos: Conjunto['suelos'] = []
  const elevadas: NonNullable<Conjunto['elevadas']> = []
  const despejado: Punto[][] = []
  const siembra = new Map<Especie, Punto[]>()
  const anillo = (p: readonly Punto[]): Punto[] => [...p, p[0] as Punto].map(enParque)
  const suelo = (nombre: string, p: readonly Punto[], superficie: Superficie): void => {
    suelos.push({ nombre, anillo: anillo(p), superficie, sinBorde: true })
  }
  const piezas = (lista: readonly Pieza[]): void => {
    for (const [p, tipo, base, height] of lista)
      elevadas.push({ anillo: anillo(p), tipo, base, height })
  }
  const pieza = (...p: Pieza): void => piezas([p])

  // Pabellón de techo verde a dos aguas: muros claros, puerta al oriente y el techo en tres escalones.
  const casa: Punto = [-1592.7, 1179.5]
  suelo('Piso del pabellón', caja(casa, 16, 10), 'concreto')
  pieza(caja(casa, 14, 8), 'vela', 0, 2.7)
  pieza(caja(en(casa, 0, 7.05, 0), 0.15, 2.2), 'farol', 0, 2.2)
  for (const [ancho, fondo, z0, z1] of [
    [15.4, 9.6, 2.7, 3.05],
    [15.4, 6.4, 3.05, 3.45],
    [15.4, 3, 3.45, 3.85],
  ] as const)
    pieza(caja(casa, ancho, fondo), 'verde', z0, z1)
  despejado.push(anillo(caja(casa, 19, 13)))

  HULE.forEach((p, i) => {
    suelo(`Juegos ${i + 1}`, p, 'hule')
  })

  // Torres con red, puente y resbaladilla (en el hule del norte).
  const alta: Punto = [-1576.5, 1219]
  const baja: Punto = [-1582.5, 1220.5]
  piezas(torre(alta, 2.2))
  piezas(torre(baja, 1.6))
  pieza(tramo([-1581.7, 1220.3], [-1577.6, 1219.2], 0.8), 'reja', 1.2, 1.3)
  pieza(tramo([-1581.7, 1220.7], [-1577.6, 1219.6], 0.08), 'malla-verde', 1.3, 2.2)
  for (let i = 0; i < 5; i++)
    pieza(caja([-1576.3, 1217.4 - i * 0.7], 0.8, 0.7), 'azul', 0, 1.2 - i * 0.24)
  pieza(tramo([-1575.4, 1220.1], [-1572.6, 1220.1], 0.08), 'malla-verde', 0, 2.1)
  pieza(caja([-1572.6, 1220.1], 0.16, 0.16), 'verde', 0, 2.3)
  for (const x of [-1585, -1583.6]) pieza(caja([x, 1216.5], 0.5, 0.25), 'coral', 0.45, 0.55)
  for (const x of [-1586, -1582.6]) pieza(caja([x, 1216.5], 0.14, 0.14), 'farol', 0, 2.3)
  pieza(caja([-1584.3, 1216.5], 3.5, 0.14), 'farol', 2.2, 2.34)
  pieza(caja([-1573.5, 1223], 0.9, 0.35, 20), 'coral', 0.35, 0.75)
  pieza(caja([-1573.5, 1223], 0.12, 0.12), 'farol', 0, 0.35)

  // Barras y escaleras amarillas (en el hule del oriente).
  for (const [ox, oy, largo] of [
    [-1561.5, 1209.5, 5],
    [-1558, 1213, 3.5],
  ] as const) {
    for (const dy of [-0.55, 0.55]) {
      pieza(caja([ox, oy + dy], largo, 0.12), 'ambar', 2.15, 2.3)
      for (const dx of [-largo / 2, 0, largo / 2])
        pieza(caja([ox + dx, oy + dy], 0.14, 0.14), 'azul', 0, 2.3)
    }
    for (let x = -largo / 2 + 0.4; x < largo / 2; x += 0.55)
      pieza(caja([ox + x, oy], 0.1, 1.1), 'ambar', 2.18, 2.26)
  }
  for (let i = 0; i < 6; i++)
    pieza(caja([-1555.5 + i * 0.3, 1209.5], 0.12, 1.1), 'ambar', i * 0.38, i * 0.38 + 0.1)

  // Malla del fútbol con entrada al sur, y reflectores de las tres zonas de canchas.
  piezas(
    malla(
      [
        [-1542.5, 1188.5],
        [-1488.5, 1188.5],
        [-1488.5, 1224.5],
        [-1542.5, 1224.5],
      ],
      4,
      0,
    ),
  )
  for (const [x, y, g] of [
    [-1539, 1187.7, 90],
    [-1515.5, 1187.7, 90],
    [-1492, 1187.7, 90],
    [-1539, 1225.3, 270],
    [-1515.5, 1225.3, 270],
    [-1492, 1225.3, 270],
    [-1626, 1174, 45],
    [-1605, 1174, 135],
    [-1626, 1212.5, 315],
    [-1605, 1212.5, 225],
    [-1657.5, 1181.5, 45],
    [-1657.5, 1204.5, 315],
    [-1645, 1181.5, 90],
    [-1645, 1204.5, 270],
  ] as const)
    piezas(reflector([x, y], g))

  // Muretes de piedra junto al andador sur.
  for (const [a, b] of [
    [
      [-1606, 1173],
      [-1624, 1173],
    ],
    [
      [-1606, 1162],
      [-1618, 1162.5],
    ],
    [
      [-1618, 1162.5],
      [-1633, 1163],
    ],
  ] as const)
    pieza(tramo([a[0], a[1]], [b[0], b[1]], 0.6), 'piedra', 0, 0.7)

  // Bases de piedra de las pérgolas.
  for (const [x0, y0, x1, y1] of PERGOLAS)
    for (const x of [x0 + 0.4, x1 - 0.4])
      for (const y of [y0 + 0.4, y1 - 0.4]) pieza(caja([x, y], 0.75, 0.75), 'piedra', 0, 1)

  // Bancas de piedra junto a los juegos.
  for (const [x, y, g] of [
    [-1589.5, 1217.5, 70],
    [-1561, 1204, 5],
    [-1561, 1219, 10],
  ] as const)
    pieza(caja([x, y], 1.8, 0.55, g), 'concreto', 0, 0.45)

  for (const o of [
    [-1544.5, 1225.5],
    [-1497, 1237],
    [-1597, 1213],
    [-1541, 1180],
  ] as const)
    piezas(rocas([o[0], o[1]]))

  // Macizos: sin borde, las plantas van sobre el pasto en espiral y la retícula del parque no los siembra.
  for (const [x, y, especie] of [
    [-1549, 1192, 'tronadora'],
    [-1548, 1178, 'salvia'],
    [-1537, 1177, 'dalea'],
    [-1549, 1220, 'salvia'],
    [-1623, 1221.5, 'tronadora'],
  ] as const) {
    const o: Punto = [x, y]
    despejado.push(anillo(ovalo(o, 3.4, 2.2, 0, 12)))
    siembra.set(especie, [
      ...(siembra.get(especie) ?? []),
      ...Array.from({ length: 9 }, (_, i) => {
        const r = Math.sqrt((i + 0.5) / 9)
        return en(o, 0, 3 * r * Math.cos(i * 2.39996), 1.8 * r * Math.sin(i * 2.39996))
      }),
    ])
  }

  return {
    edificios: [],
    suelos,
    pergolas: [],
    andadores: suave(Object.values(ANDADORES)).map((linea, i) => ({
      nombre: Object.keys(ANDADORES)[i] as string,
      linea: linea.map(enParque),
    })),
    arboles: [],
    elevadas,
    despejado,
    plantas: [...siembra].map(([especie, sitios]) => ({ especie, sitios: sitios.map(enParque) })),
    // Solo el pabellón: ahí se descartan las cajas de los datos abiertos; el resto sigue siendo parque.
    contorno: casco(anillo(caja(casa, 14, 8)).slice(0, -1), 1),
  }
}
