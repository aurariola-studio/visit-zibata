/**
 * El registro de dibujos: los iconos de la guía (sectores, categorías y giros) viven aquí, salvo los de un sector
 * con dibujos pesados, que tienen su propio fragmento (hoy Mascotas: `iconos-de-mascotas.tsx`, con sus nombres
 * en `fragmentos.ts`). `CategoryIcon.tsx` es solo el componente que los pide; este fragmento se descarga aparte del
 * paquete inicial y en paralelo con los datos del catálogo, que es lo único que dice qué icono pintar. Por eso
 * añadir una categoría o un giro nuevo no mueve `initialJs`: pesa en `iconosJs`, que tiene su propio tope
 * (`npm run perf:budget`).
 *
 * Para añadir un icono: el dibujo y su nombre van aquí (en `ICONOS`, abajo) y el nombre también en
 * `src/data/iconos.ts`. Una prueba (`src/data/iconos.test.ts`) exige que las dos listas coincidan.
 */
import {
  Bacon,
  Banknote,
  Beer,
  BicepsFlexed,
  Bike,
  Blinds,
  BookA,
  CakeSlice,
  Cherry,
  Coffee,
  CookingPot,
  Cross,
  Cupcake,
  CupSoda,
  Drumstick,
  Fish,
  Flame,
  Glasses,
  Hamburger,
  Hammer,
  HandPlatter,
  HeartPulse,
  IceCreamCone,
  Lamp,
  LeafyGreen,
  Martini,
  Microscope,
  PawPrint,
  Pill,
  Pizza,
  Popcorn,
  ReceiptText,
  Salad,
  Sandwich,
  ShoppingBasket,
  ShoppingCart,
  Shrimp,
  Stethoscope,
  Store,
  Trees,
  Users,
  UtensilsCrossed,
  Wine,
} from 'lucide-react'
import { custom, custom48, type IconComponent, solid } from './dibujar.tsx'

/** Costal de boxeo colgado: Artes Marciales. Iconify `iconoven:punching-bag` (MIT). */
const ArtesMarciales = custom(
  <g transform="scale(0.98519) translate(0.18 0.181)" strokeWidth="1.776">
    <rect width="10.5" height="13.5" x="6.75" y="7.75" rx="3.25" />
    <path d="M6.75 11h10.5m-10.5 7h10.5M12 2.75v2.5m-3.25 2.5L12 5.25l3.25 2.5" />
  </g>,
)

/** Barra con sus discos: el gimnasio de pesas. Tabler Icons (MIT). */
const Barbell = custom(
  <>
    <path d="M2 12h1m3-4H4a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2m0-9v10a1 1 0 0 0 1 1h1a1 1 0 0 0 1-1V7a1 1 0 0 0-1-1H7a1 1 0 0 0-1 1m3 5h6m0-5v10a1 1 0 0 0 1 1h1a1 1 0 0 0 1-1V7a1 1 0 0 0-1-1h-1a1 1 0 0 0-1 1m3 1h2a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1h-2m4-4h-1" />
  </>,
)

/** Un árbol, una mesa de picnic con sus bancas y el sol: la clase Parque. Lucide `park` (ISC). */
const Parque = custom(
  <>
    <path d="M12 18h10m-8.752-8.002A4.5 4.5 0 0 0 11.75 8.6V8a1 1 0 0 0-7.5 0a4.9 4.9 0 0 0 2.25 9H8m7-3l-2 6m6-6l2 6m0-6h-8" />
    <path d="M8 20v-5.922a2 2 0 0 0-.586-1.414L6.5 11.75m2.705 1.045L8 14" />
    <circle cx="19" cy="6" r="2" />
  </>,
)
/** Galleta con mordida y sus chispas, solo el contorno: Postres y Dulces. Material Design Icons `cookie-outline` (Apache 2.0). */
const Galleta = solid(
  <path d="M20.87 10.5C20.6 10 20 10 20 10h-2V9c0-1-1-1-1-1h-2V7c0-1-1-1-1-1h-1V4c0-1-1-1-1-1a9 9 0 1 0 9 9c0-.5-.04-1-.13-1.5m-9.55 8.46c.68-.14 1.18-.74 1.18-1.46c0-.83-.67-1.5-1.5-1.5a1.498 1.498 0 0 0-.84 2.74c-2.62-.7-4.66-2.93-5.07-5.62C5 12.61 5 12.11 5 11.62c.07.77.71 1.38 1.5 1.38c.83 0 1.5-.67 1.5-1.5S7.33 10 6.5 10c-.68 0-1.25.46-1.43 1.08C5.47 8 7.91 5.5 11 5.07V6.5c0 .83.67 1.5 1.5 1.5h.5v.5c0 .83.67 1.5 1.5 1.5H16v.5c0 .83.67 1.5 1.5 1.5H19c0 4.08-3.5 7.36-7.68 6.96M9.5 9C8.67 9 8 8.33 8 7.5S8.67 6 9.5 6s1.5.67 1.5 1.5S10.33 9 9.5 9m3.5 3.5c0 .83-.67 1.5-1.5 1.5s-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5s1.5.67 1.5 1.5m5 2c0 .83-.67 1.5-1.5 1.5s-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5s1.5.67 1.5 1.5" />,
  '0 0 24 24',
  -0.25,
)

/** Tazón con palillos: cocina asiática en general. Fluent UI System Icons `bowl-chopsticks` (MIT). */
const Chopsticks = solid(
  <path d="M2.732 1.078a.5.5 0 0 1 .69.154L7.092 7h1.815L5.578 1.77a.5.5 0 0 1 .844-.537L10.092 7H14.5a.5.5 0 0 1 .5.5V8A7 7 0 1 1 1 8v-.5a.5.5 0 0 1 .5-.5h4.407L2.578 1.77a.5.5 0 0 1 .154-.69M2.342 10h11.317A6 6 0 0 0 14 8H2c0 .701.12 1.375.341 2m.46 1A6 6 0 0 0 8 14c2.22 0 4.16-1.207 5.197-3z" />,
  '0 0 16 16',
  0.25,
)

/** Caja de comida china para llevar: Comida China. Material Symbols `takeout-dining-outline` (Apache 2.0). */
const Takeout = solid(
  <path d="M7.8 18h8.45l.475-7H7.3zm-.65-9h9.725l.075-1.25L14.15 5h-4.3l-2.8 2.75zm-1.9 1.7L2 7.45l1.4-1.4L5 7.65l-.05-.6L9 3h6l4.05 4.05l-.05.6l1.6-1.6l1.4 1.4l-3.25 3.25zm.7 9.3l-.7-9.3h13.5l-.7 9.3zm6.075-9" />,
  '0 0 24 24',
  -0.2,
)

/** Fresa con su hoja: Fresas con Crema. Lucide Lab `strawberry` (ISC). */
const Fresa = custom(
  <path d="m17 7l3.5-3.5M17 2v5h5M2.1 17.1a4 4 0 0 0 4.8 4.8l9-2.1a6.32 6.32 0 0 0 2.9-10.9L15 5.2A6.5 6.5 0 0 0 4.1 8.3Zm6.4-7.6h.01m3.99-1h.01m-5.01 5h.01m3.99-1h.01m3.99-1h.01m-9.01 6h.01m3.99-1h.01m3.99-1h.01" />,
)

/** Gota de tinta partida en cuatro: Impresión Digital. Iconify `uix:ink-drop-cmyk` (MIT). */
const GotaDeTinta = custom(
  <g transform="scale(0.96138) translate(0.482 0.482)" strokeWidth="1.82">
    <path d="M12 2.5s-7 7.5-7 12a7 7 0 0 0 14 0c0-4.5-7-12-7-12m0 0v19m-7-7h14" />
  </g>,
)

/** Máquina de Lagree, parecida a un reformer: la subcategoría Lagree. Iconify `uix:pilates-reformer` (MIT). */
const Reformer = custom(
  <g transform="scale(0.98519) translate(0.431 -0.32)" strokeWidth="1.776">
    <path d="M2.5 15H21M7.375 9.5h6.25A1.375 1.375 0 0 1 15 10.875a1.375 1.375 0 0 1-1.375 1.375h-6.25A1.375 1.375 0 0 1 6 10.875A1.375 1.375 0 0 1 7.375 9.5M3.5 15v3M21 15v3m-3.5-3l2-8" />
  </g>,
)

/** Cuadernillo abierto: Acabados y Transformación. Iconify `uix:booklet` (MIT). */
const Cuadernillo = custom(
  <g transform="scale(1.01518) translate(-0.179 -1.179)" strokeWidth="1.724">
    <path d="m4.864 4.966l6 1.5A1.5 1.5 0 0 1 12 7.921v11.658a1.5 1.5 0 0 1-1.864 1.455l-6-1.5A1.5 1.5 0 0 1 3 18.079V6.421a1.5 1.5 0 0 1 1.864-1.455m8.272 1.5l6-1.5A1.5 1.5 0 0 1 21 6.421v11.658a1.5 1.5 0 0 1-1.136 1.455l-6 1.5A1.5 1.5 0 0 1 12 19.579V7.921a1.5 1.5 0 0 1 1.136-1.455M6 9.25L9 10m6 0l3-.75" />
  </g>,
)

/** Bola de espejos: Danza. Iconify `uix:disco-ball` (MIT). */
const Danza = custom(
  <g transform="scale(0.96138) translate(0.482 0.482)" strokeWidth="1.82">
    <path d="M3.75 13.25a8.25 8.25 0 1 0 16.5 0a8.25 8.25 0 1 0-16.5 0M12 2.5V5m-3 .5V21m6-15.5V21M4.25 10.25h15.5m-15.5 6h15.5" />
  </g>,
)

/** Taza con vapor y un tazón: la categoría Desayunos y Café. Fluent UI System Icons (MDL2) `breakfast` (MIT). */
const Desayuno = solid(
  <path d="M1408 592q-26 0-45-19t-19-45q0-51 19-98t56-83l79-80q38-38 38-91q0-26 19-45t45-19t45 19t19 45q0 51-19 98t-56 83l-79 80q-38 38-38 91q0 26-19 45t-45 19m-384 0q-26 0-45-19t-19-45q0-51 19-98t56-83l79-80q38-38 38-91q0-26 19-45t45-19t45 19t19 45q0 51-19 98t-56 83l-79 80q-38 38-38 91q0 26-19 45t-45 19m832 176q40 0 75 15t61 41t41 61t15 75v384q0 40-15 75t-41 61t-61 41t-75 15h-57q-2 7-3 13t-4 12v39q0 66-25 124t-69 102t-102 69t-124 25h-384q-78 0-144-35t-110-93H334q-66 0-124-25t-102-68t-69-102t-25-125v-64h256q0-79 30-149t83-122t122-83t149-30q30 0 58 5t56 14V640h1024v128zM654 1152q-53 0-99 20t-82 55t-55 81t-20 100h370v-228q-26-13-54-20t-60-8m-320 512h441q-7-29-7-64v-64H153q10 28 28 51t41 41t52 26t60 10m463 67v1l1 2v-1zm867-131V768H896v832q0 40 15 75t41 61t61 41t75 15h384q40 0 75-15t61-41t41-61t15-75m256-256V960q0-26-19-45t-45-19h-64v512h64q26 0 45-19t19-45" />,
  '0 0 2048 2048',
  0.25,
)

/** Bolillo con sus cortes: la categoría Panaderías y su giro Panadería. TDesign `bread` (MIT). */
const Bolillo = custom(
  <path d="m13.188 4.683l3.068 3.069m-3.068-3.07c-.723-.722-.815-1.01.593-1.527c3.934-1.44 8.422 2.84 7.391 6.9c-.598 2.357-2.214 4.812-4.209 6.889c-2.076 1.994-4.531 3.61-6.889 4.209c-4.06 1.03-8.34-3.458-6.899-7.391c.516-1.408.804-1.317 1.527-.594m8.486-8.485c-2.28-2.279-6.862 1.623-4.71 3.776m0 0l3.536 3.535M8.478 8.46c-2.152-2.153-6.054 2.43-3.776 4.709m0 0l3.07 3.069" />,
)

/** Persona estirándose: la categoría Yoga, Pilates y Barre. Tabler Icons (MIT). */
const Estiramiento = custom(
  <>
    <path d="M15 5a1 1 0 1 0 2 0a1 1 0 1 0-2 0M5 20l5-.5l1-2m7 2.5v-5h-5.5L15 8.5l-5.5 1l1.5 2" />
  </>,
)

/** Tenedor con fideos a un lado: la cocina italiana. `pasta` de Web Hosting Hub Glyphs, © WebHostingHub, SIL Open Font License 1.1. */
const Italiana = solid(
  <path d="m896.59 320l-257-52q-5 49-41 82.5t-86 33.5h-64V64h64q50 0 86 33.5t41 81.5l257-51q128 0 128 95q0 53-36 75t-92 22m-544 128q-13 0-22.5-9.5t-9.5-22.5V32q0-13 9.5-22.5t22.5-9.5t22.5 9.5t9.5 22.5v384q0 13-9.5 22.5t-22.5 9.5m-128 576q-13 0-22.5-9.5t-9.5-22.5V32q0-13 9.5-22.5t22.5-9.5t22.5 9.5t9.5 22.5v960q0 13-9.5 22.5t-22.5 9.5M.59 352q0-13 9.5-22.5t22.5-9.5h96v64h-96q-13 0-22.5-9.5T.59 352m0-128q0-13 9.5-22.5t22.5-9.5h96v64h-96q-13 0-22.5-9.5T.59 224m0-128q0-13 9.5-22.5t22.5-9.5h96v64h-96q-13 0-22.5-9.5T.59 96" />,
  '0 0 1025 1024',
  0.25,
)

/** Molcajete con su tejolote: la cocina mexicana. Iconify `lucide-lab:mortar-pestle` (ISC). */
const Molcajete = custom(
  <g transform="scale(0.91287) translate(1.145 1.118)" strokeWidth="1.917">
    <path d="M22 4a2 2 0 0 0-3-1.7l-8.5 5.1A3 3 0 0 0 12 13c.8 0 1.5-.3 2-.8l7.3-6.7c.4-.4.7-.9.7-1.5" />
    <path d="M22 12a10 10 0 0 1-20 0" />
    <path d="M11.1 7C6 7.2 2 9.4 2 12c0 2.8 4.5 5 10 5s10-2.2 10-5c0-1.5-1.4-2.9-3.6-3.8" />
  </g>,
)

/** Sándwich: Entre Panes. Hugeicons (MIT); el trazo de origen es de 1,5 y aquí va al grosor de la guía. */
const Pan = custom(
  <>
    <path d="M2.99 17c0 .93 0 1.4.15 1.77a2 2 0 0 0 1.08 1.08C4.59 20 5.06 20 5.99 20h12c.93 0 1.4 0 1.77-.15a2 2 0 0 0 1.08-1.08c.15-.37.15-.83.15-1.76" />
    <path d="m3.02 13l-.42.66c-.29.45-.44.68-.49.82c-.43 1.07.38 2.23 1.49 2.15c.14-.01.4-.08.9-.22c.14-.04.21-.06.28-.07a2.9 2.9 0 0 1 1.46.04c.07.02.14.04.27.09l.48.17c.63.22.94.33 1.26.36q.25.03.5.01c.32-.02.64-.11 1.28-.3l.31-.09c.82-.24 1.22-.36 1.64-.36s.83.12 1.64.36l.31.09c.64.19.96.28 1.28.3q.25.02.5-.01c.32-.04.64-.14 1.26-.36l.48-.17c.14-.05.2-.07.27-.09c.48-.14.98-.15 1.46-.04c.07.02.14.04.28.08c.51.14.76.21.9.23c1.11.08 1.92-1.08 1.49-2.15c-.06-.14-.2-.37-.49-.82L20.96 13" />
    <path d="M20.99 11.1c0-.64 0-.96-.09-1.26s-.25-.57-.59-1.1l-1.48-2.36c-.88-1.4-1.32-2.11-2.02-2.32c-.69-.22-1.42.11-2.89.78L5.42 8.72c-1.18.53-1.76.8-2.09 1.33c-.33.53-.33 1.21-.33 2.57V13h18z" />
    <path d="M3.99 9.5h16.5" />
  </>,
)

/** Varias pelotas juntas: la categoría Deportes. Andrés Raxón (andrsrxn/icons, MIT); el trazo de origen es de 1,5 y aquí va al grosor de la guía. */
const Pelotas = custom(
  <>
    <path
      d="M21.8 10.93c-.9 2.38-2.74 4.18-3.68 3.82s-.64-2.74.27-5.13c.92-2.38 2.28-4.33 3.22-3.97s1.1 2.9.2 5.28M9.47 6.19c-.92 2.38-.35 2.8.6 3.16c1.45.12 1.9.53 2.8-1.85c.92-2.39 1.22-4.75.27-5.11c-.94-.36-2.76 1.42-3.67 3.8"
      fill="currentColor"
      stroke="none"
      opacity=".2"
    />
    <path d="M8.78 8.84c-.1-1.3.18-2.49.89-3.7a6.81 6.81 0 0 1 11.8 6.8a6.7 6.7 0 0 1-6.34 3.42" />
    <path d="M13.2 2.23s.91 2.24-.16 5.05a8 8 0 0 1-1.45 2.4m6.45 5.21s-1-2.38.14-5.35a7.7 7.7 0 0 1 3.47-4.07" />
    <path
      d="M14.53 12.91c1.11 2.56.93 5.34-.22 5.84c-1.14.5-2.81-1.48-3.92-4.04s-1.36-5.04-.22-5.54s3.25 1.18 4.36 3.74M2.5 18.18c1.11 2.56 3.17 4.37 4.23 3.9c1.05-.45.7-3-.41-5.55c-1.12-2.56-2.7-4.46-3.75-4s-1.18 3.1-.07 5.65"
      fill="currentColor"
      stroke="none"
      opacity=".2"
    />
    <path d="M14.53 12.92a6.7 6.7 0 0 1-3.49 8.82a6.71 6.71 0 1 1 3.49-8.82" />
    <path d="M7 22.13s.37-2.94-.78-5.61a12 12 0 0 0-3.57-4.4" />
    <path d="M14.72 13.82s-3.52-.45-6.7.93s-5.27 4.26-5.27 4.26" />
    <path d="M14.1 19.05s-2.4-1.74-3.57-4.4c-1.15-2.67-.78-5.62-.78-5.62" />
  </>,
)

/**
 * Taco con su lechuga y su relleno: Tacos y Antojitos y la taquería. Fluent Emoji High Contrast `taco` (MIT).
 * Las líneas de la lechuga miden la mitad que el resto del dibujo; el segundo trazo las engruesa hacia
 * afuera hasta igualarlas, sin cerrar el hueco con la tortilla.
 */
const Taco = solid(
  <>
    <path d="M2.267 21.89a5.6 5.6 0 0 1-.206-.886a5.75 5.75 0 0 1 .164-2.411a5.6 5.6 0 0 1 1.065-1.999a5.86 5.86 0 0 1 2.593-1.786c.44-.147.888-.188 1.338-.23q.202-.017.406-.04a6 6 0 0 0 .573-.09a5.94 5.94 0 0 0 2.53-1.242l.013-.01q.496-.413.903-.926a5.545 5.545 0 0 1 6.932-1.477c.786.412 1.372 1.003 1.942 1.663l.048.055a3.962 3.962 0 0 1 5.764 2.39a5.64 5.64 0 0 1 2.865 2.36a5.67 5.67 0 0 1 .498 4.78c.195.854.299 1.744.3 2.657v2.782a3.52 3.52 0 0 1-3.52 3.52H5.457a3.52 3.52 0 0 1-3.52-3.52v-2.79c0-.964.114-1.902.33-2.8m4.408 7.38a3.5 3.5 0 0 1-.49-1.79v-1.868a5.6 5.6 0 0 1-2.357-1.285q-.002.106-.002.213v1.96a2.767 2.767 0 0 0 2.77 2.77zm-.489-4.7q.008-.78.114-1.536a3.96 3.96 0 0 1 3.362-6.75a11.86 11.86 0 0 1 8.424-3.494q.75 0 1.476.09c-.468-.519-.909-.918-1.449-1.201a4.546 4.546 0 0 0-5.683 1.211v.001c-1.014 1.279-2.425 2.188-4.018 2.534c-.39.085-.788.121-1.113.15l-.167.016c-.378.037-.668.077-.933.166c-.824.274-1.6.825-2.14 1.476a4.6 4.6 0 0 0-.874 1.641c-.185.63-.23 1.34-.135 1.984a4.62 4.62 0 0 0 3.136 3.712m20.28-8.329A12 12 0 0 1 29 19.938a4.6 4.6 0 0 0-.658-2.157c-.45-.74-1.1-1.34-1.869-1.729a4 4 0 0 1-.008.19M8.186 24.69v2.79c0 .838.682 1.52 1.52 1.52h16.77c.837 0 1.52-.682 1.52-1.52v-2.779c-.01-5.48-4.444-9.911-9.91-9.911c-5.468 0-9.9 4.432-9.9 9.9" />
    <path
      fill="none"
      stroke="currentColor"
      strokeWidth="2.33"
      strokeLinecap="round"
      strokeLinejoin="round"
      d="M2.27 21.89A5.6 5.6 0 0 1 2.06 21A5.75 5.75 0 0 1 2.23 18.59A5.6 5.6 0 0 1 3.29 16.59A5.86 5.86 0 0 1 5.88 14.81C6.32 14.66 6.77 14.62 7.22 14.58Q7.42 14.56 7.63 14.54A6 6 0 0 0 8.2 14.45A5.94 5.94 0 0 0 10.73 13.21M10.74 13.2Q11.24 12.78 11.65 12.27A5.54 5.54 0 0 1 18.58 10.79C19.36 11.21 19.95 11.8 20.52 12.46L20.57 12.51M26.33 14.9A5.64 5.64 0 0 1 29.2 17.26A5.67 5.67 0 0 1 29.69 22.04M6.19 25.61A5.6 5.6 0 0 1 3.83 24.33"
    />
  </>,
  '0 0 32 32',
  0.25,
)

/** Una muela de frente: Dentista. Tabler Icons `dental` (MIT). */
const Tooth = custom(
  <path d="M12 5.5C10.926 4.914 9.417 4 8 4C5.9 4 4 5.247 4 9c0 4.899 1.056 8.41 2.671 10.537c.573.756 1.97.521 2.567-.236q.597-.758 1.262-2.801c.292-.771.892-1.504 1.5-1.5c.602 0 1.21.737 1.5 1.5q.665 2.043 1.262 2.8c.597.759 2 .993 2.567.237C18.944 17.41 20 13.9 20 9c0-3.74-1.908-5-4-5c-1.423 0-2.92.911-4 1.5m0 0L15 7" />,
)

/** Espejo de pie: el sector Belleza y Cuidado Personal. Iconoven `mirror` (MIT); el trazo de origen es de 1,5 y aquí va al grosor de la guía. */
const Espejo = custom(
  <>
    <rect width="12.5" height="15.5" x="5.75" y="2.75" rx="6.25" />
    <path d="m9.25 9.25l3-3m-2.5 6.5l5-5M12 18.25v3m-3.5 0h7" />
  </>,
)

/** Tijeras: Peluquería. Coolicons `scissors` (MIT). */
const Tijeras = custom(
  <path d="M8.121 15.879L21 3M8.121 8.121L12 12m3 3l6 6M3 6a3 3 0 1 0 6 0a3 3 0 0 0-6 0m0 12a3 3 0 1 0 6 0a3 3 0 0 0-6 0" />,
)

/** Poste de barbería con sus rayas: Barbería. Lucide Lab `barber-pole` (ISC). */
const PosteBarberia = custom(
  <path d="M7 6h10M7 22h10m-9 0V6a4 4 0 0 1 8 0v16M8 11.5l8-4M8 16l8-4m-8 8.5l8-4" />,
)

/** Frasco de esmalte de uñas, solo el contorno: Uñas. Icon Park `nail-polish` (Apache 2.0); el original es de 48 y trazo 4, aquí va a la mitad. */
const Esmalte = custom(
  <g transform="scale(.5)" strokeWidth="3.5">
    <path d="M18.895 5.89A2 2 0 0 1 20.892 4h6.216a2 2 0 0 1 1.997 1.89l.778 14A2 2 0 0 1 27.886 22h-7.772a2 2 0 0 1-1.997-2.11zM11 28a6 6 0 0 1 6-6h14a6 6 0 0 1 6 6v13a3 3 0 0 1-3 3H14a3 3 0 0 1-3-3z" />
    <circle cx="24" cy="33" r="3" fill="currentColor" />
  </g>,
)

/** Un filete con su hueso: la categoría Carnes y Parrilla. Material Design Icons `food-steak` (Apache 2.0). */
const Filete = solid(
  <path d="M11.9 2C8 2 4.9 5.4 5 9.3c.1 2.6 1.6 4.8 3.7 5.9c1.4.7 2.3 2.1 2.3 3.6v.2c0 1.7 1.3 3 3 3c4 0 5-5 5-13c0 0 0-7-7.1-7M14 20c-.6 0-1-.4-1-1v-.2c0-2.2-1.3-4.3-3.3-5.4C8.1 12.6 7.1 11 7 9.2c0-1.3.5-2.7 1.4-3.7S10.6 4 11.8 4C16.7 4 17 8.2 17 9c0 9.9-1.7 11-3 11m1.8-12.4l-7.5 2.7Q8 9.85 8 9.1c0-.7.2-1.3.5-2l5.2-1.9c1.2.6 1.8 1.5 2.1 2.4m-2.9 7.5l2.8-1c-.1 1.5-.4 2.6-.6 3.3l-1.3.5c0-1-.3-1.9-.9-2.8M16 9.2c0 1.2 0 2.3-.1 3.2l-4 1.5c-.5-.5-1.1-1-1.8-1.3c-.4-.2-.8-.5-1.1-.8z" />,
  '0 0 24 24',
  -0.23,
)

/** Un carrito de súper: la clase Supermercado. Phosphor Icons `shopping-cart` (MIT), redibujado a trazo para que mida lo de Café. */
const Carrito = custom(
  <g transform="scale(0.09375)" strokeWidth="18.667">
    <path d="M24 24H48.7L74 160a16 16 0 0 0 15.8 13.2" />
    <path d="M62.7 64H224L211.8 130.9A16 16 0 0 1 196 144H80" />
    <circle cx="92" cy="204" r="20" />
    <circle cx="188" cy="204" r="20" />
  </g>,
)

/** Una tienda con su toldo: la categoría Abarrotes. Boxicons `store` (MIT). */
const Tienda = solid(
  <path d="M19.1 2.8c-.38-.5-.97-.8-1.6-.8h-11c-.63 0-1.22.3-1.6.8L2.2 6.4c-.13.17-.2.38-.2.6v1c0 1.04.41 1.98 1.06 2.69c-.03.1-.06.2-.06.31v9c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2v-9c0-.11-.03-.21-.06-.31C21.59 9.98 22 9.04 22 8V7c0-.22-.07-.43-.2-.6zm.9 4.53V8c0 1.1-.9 2-2 2s-2-.9-2-2V7q0-.12-.03-.24L15.28 4h2.22zM10.78 4h2.44L14 7.12V8c0 1.1-.9 2-2 2s-2-.9-2-2v-.88zM4 7.33L6.5 4h2.22l-.69 2.76Q8 6.88 8 7v1c0 1.1-.9 2-2 2s-2-.9-2-2zM10 20v-4h4v4zm6 0v-4c0-1.1-.9-2-2-2h-4c-1.1 0-2 .9-2 2v4H5v-8.14c.32.08.65.14 1 .14c1.2 0 2.27-.54 3-1.38c.73.84 1.8 1.38 3 1.38s2.27-.54 3-1.38c.73.84 1.8 1.38 3 1.38c.35 0 .68-.06 1-.14V20z" />,
  '0 0 24 24',
  -0.25,
)

/** Una tienda con un reloj: la categoría Conveniencia, que abre a todas horas. Material Design Icons `store-clock-outline` (Apache 2.0). */
const TiendaAbierta = solid(
  <path d="M18 4H2V2h16zm0 9H16v5l3.61 2.16l1.03-1.72L18 16.87zm6 4c0 3.87-3.13 7-7 7c-3.53 0-6.43-2.61-6.92-6H2v-6H1v-2l1-5h16l1 5v.29c2.89.87 5 3.54 5 6.71M3.04 10h13.92l-.6-3H3.64zM4 16h6v-4H4zm18 1c0-2.76-2.24-5-5-5s-5 2.24-5 5s2.24 5 5 5s5-2.24 5-5" />,
  '0 0 24 24',
  -0.25,
)

/** Una caja de carne con su hueso: la categoría Carnicerías. Griddy Icons `meat-boxed` (MIT). */
const Carne = solid(
  <>
    <path d="M19.25 3.995H4.75A2.755 2.755 0 0 0 2 6.745v10.5a2.755 2.755 0 0 0 2.75 2.75h14.5a2.755 2.755 0 0 0 2.75-2.75v-10.5a2.755 2.755 0 0 0-2.75-2.75M8 14.69c-.915-.595-1.5-1.595-1.5-2.69S7.085 9.9 8 9.31v5.385zm-3.25 3.805c-.69 0-1.25-.56-1.25-1.25v-10.5c0-.69.56-1.25 1.25-1.25H8V7.62c-1.79.73-3 2.455-3 4.375s1.21 3.645 3 4.375v2.12H4.75zm4.75 0v-13H12v13zm4-9.58c2.56.285 3.5.88 3.5 1.335c0 .985-1.465 2.725-3.5 3.89zm7 8.33c0 .69-.56 1.25-1.25 1.25H13.5V15.83c2.485-1.2 5-3.565 5-5.58c0-2.15-3.225-2.675-5-2.85V5.495h5.75c.69 0 1.25.56 1.25 1.25z" />
    <path d="M19 15.495h-3.5v1.5H19z" />
  </>,
  '0 0 24 24',
  0.25,
)

/** Una naranja con su hoja, solo el contorno: la categoría Fruterías. MingCute `orange-line` (Apache 2.0). */
const Naranja = solid(
  <path d="M12.637 4.024c.422-.343.842-.643 1.34-.868c1.282-.578 2.824-.68 4.187-.347c.268.065.573.149.806.304l.415.364l.101.551c.042.834-.605 2.022-1.035 2.699c.704.749 1.295 1.571 1.727 2.508c1.785 3.874.572 8.512-2.862 11.029a9 9 0 0 1-8.82 1.029a9.06 9.06 0 0 1-3.76-2.977a9 9 0 0 1-1.707-4.579C2.579 8.186 7.127 3.7 12.637 4.024m-2.022 4.498l-.101-.55c-.031-.624.313-1.36.573-1.907a6.93 6.93 0 0 0-3.642 1.62C3.329 11.217 4.64 17.93 9.787 19.643a7.07 7.07 0 0 0 4.426 0c3.712-1.236 5.702-5.342 4.371-9.025c-.332-.916-.854-1.695-1.495-2.42c-1.37 1.081-3.259 1.37-4.947 1.058c-.368-.068-.795-.158-1.112-.37Zm2.098-1.201c2.162.245 3.725-.608 4.574-2.643c-2.162-.244-3.725.609-4.574 2.643" />,
  '0 0 24 24',
  -0.24,
)

/** Botella de vino con su etiqueta: Licorerías. Iconify `flowbite:wine-bottle-outline` (MIT). */
const BotellaDeVino = custom(
  <g transform="scale(1.0152) translate(-0.18 -0.18)" strokeWidth="1.724">
    <path d="M10 8h4m-3-5a1 1 0 0 0-1 1v6c-2 1-2 2.5-2 4.5V20a1 1 0 0 0 1 1h6a1 1 0 0 0 1-1v-5.5c0-2 0-3.5-2-4.5V4a1 1 0 0 0-1-1zm5 10h-4v5h4z" />
  </g>,
)

/** Cuerpo dentro de un marco de escáner: Radiología y Ultrasonido. Iconify `tabler:body-scan` (MIT). */
const EscanerCorporal = custom(
  <g transform="scale(1.01263) translate(-0.15 -0.15)" strokeWidth="1.728">
    <path d="M11 8a1 1 0 1 0 2 0a1 1 0 0 0-2 0m-1 9v-1a2 2 0 1 1 4 0v1m-6-7q1 1 2 1h4q1 0 2-1m-4 1v3M3 7V5a2 2 0 0 1 2-2h2M3 17v2a2 2 0 0 0 2 2h2M17 3h2a2 2 0 0 1 2 2v2m-4 14h2a2 2 0 0 0 2-2v-2" />
    {/* La cabeza va maciza, que con el trazo le quedaba un agujero de alfiler. */}
    <circle cx="12" cy="8" r="1" fill="currentColor" />
  </g>,
)

/** Flor de loto: Spa y Masajes. Iconify `keyline-icons:lotus` (MIT). */
const Spa = custom(
  <g transform="scale(0.91253) translate(1.15 1.15)" strokeWidth="1.918">
    <path d="M13.5037 18.3125C16.9306 14.1629 15.8163 9.5306 13.0916 4.8447C12.4366 3.7184 11.5634 3.7184 10.9084 4.8447C8.1837 9.5306 7.0694 14.1629 10.4963 18.3125C11.3985 19.4049 12.6015 19.4049 13.5037 18.3125ZM9.243 8.2899C8.3232 7.408 7.1897 6.6128 5.9256 5.8764C5.1752 5.4393 4.591 5.7208 4.4653 6.5801C3.7404 11.5326 4.5075 15.7203 9.7103 17.2237M4.7808 12.8998C4.1424 13.1318 3.465 13.4554 2.7606 13.8448C2.124 14.1968 1.8516 14.892 2.0795 15.5828C3.4648 19.7807 5.6054 21.9699 9.9 17.6451M14.757 8.2899C15.6768 7.408 16.8103 6.6128 18.0744 5.8764C18.8248 5.4393 19.409 5.7208 19.5347 6.5801C20.2596 11.5326 19.4925 15.7203 14.2897 17.2237M19.2192 12.8998C19.8576 13.1318 20.535 13.4554 21.2394 13.8448C21.876 14.1968 22.1484 14.892 21.9205 15.5828C20.5352 19.7807 18.3946 21.9699 14.1 17.6451" />
  </g>,
)

/** Una ceja, solo el contorno: Cejas y Pestañas. MingCute `eyebrow-line` (Apache 2.0). */
const Ceja = solid(
  <path d="M19.995 14.018c-1.733-.202-3.489-.123-5.211.142a27 27 0 0 0-3.187.7q-1.075.303-2.129.675c-.796.279-1.583.586-2.365.904c-.499.204-.988.413-1.525.499c-1.732.279-3.55-.531-4.288-2.169a3.3 3.3 0 0 1-.288-1.368c.034-2.424 2.518-3.726 4.513-4.422c4.013-1.401 9.767-1.381 13.63.479c1.343.648 2.629 1.571 3.421 2.862c.063.102.343.559.401.776a1.01 1.01 0 0 1-.914 1.255c-.395.021-.78-.138-1.17-.205Zm-.517-2.054c-.735-.541-1.591-.916-2.454-1.2c-3.11-1.025-7.063-1.007-10.202-.102c-1.11.321-4.043 1.339-3.806 2.944c.122.829.957 1.356 1.746 1.39c.388.017.752-.077 1.111-.214c.983-.375 1.948-.79 2.942-1.138c3.388-1.186 7.055-2.001 10.663-1.68" />,
  '0 0 24 24',
  -0.24,
)

/** Labial y su base: Maquillaje. Icon Park `lipstick` (Apache 2.0); el original es de 48 y trazo 4, aquí va a la mitad. */
const Labial = custom(
  <g transform="scale(.5)" strokeWidth="3.5">
    <path d="M29 24h12v20H29zM7 24h14v20H7zm3-12.545V24h8V4c-6.5 0-8 5.636-8 7.454M7 32h14" />
  </g>,
)

/** Frasco de loción con su dosificador: Piel y Cuerpo. Boxicons `lotion` (MIT). */
const Locion = solid(
  <path d="M8 4h3v1h-1c-.55 0-1 .45-1 1v2H8c-1.1 0-2 .9-2 2v10c0 1.1.9 2 2 2h8c1.1 0 2-.9 2-2V10c0-1.1-.9-2-2-2h-1V6c0-.55-.45-1-1-1h-1V4h5V2H8zm0 16v-4.96c1.66.11 2.62.49 3.63.89c1.14.46 2.32.93 4.37 1.04V20zm8-5.04c-1.66-.11-2.62-.49-3.63-.89c-1.14-.46-2.32-.93-4.37-1.04V10h8zM11 8V7h2v1z" />,
  '0 0 24 24',
  -0.25,
)

/** Bowl con granola y fruta: los bowls de açaí. UIX `granola-bowl` (MIT); el trazo de origen es de 1,5 y aquí va al grosor de la guía. */
const Acai = custom(
  <>
    <path d="M2.5 12h19c-.5 5-4.5 7.75-9.5 7.75S3 17 2.5 12m1 0a2.5 2.5 0 0 1 5 0a4.5 4.5 0 0 1 7 0a2.5 2.5 0 0 1 5 0" />
    <path d="M9.5 7.75a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0-5 0m7-.25a2 2 0 1 0 4 0a2 2 0 1 0-4 0" />
  </>,
)

/** Sartén: Antojitos. Iconify `keyline-icons:frying-pan` (MIT). */
const Antojito = custom(
  <g transform="scale(0.91253) translate(1.15 1.15)" strokeWidth="1.918">
    <path d="M5.7551 14.0023C5.2574 12.9018 5 11.7078 5 10.5C5 5.8056 8.8056 2 13.5 2C18.1944 2 22 5.8056 22 10.5C22 15.1944 18.1944 19 13.5 19C12.2922 19 11.0982 18.7426 9.9977 18.2449L7.1213 21.1213C6.5587 21.6839 5.7956 22 5 22C4.2044 22 3.4413 21.6839 2.8787 21.1213C2.3161 20.5587 2 19.7956 2 19C2 18.2044 2.3161 17.4413 2.8787 16.8787ZM15.8988 13.8016C15.3322 14.5561 14.4436 15 13.5 15C12.5564 15 11.6678 14.5561 11.1012 13.8016C9.8883 13.3861 9.0734 12.2457 9.0734 10.9635C9.0734 10.3462 9.2638 9.744 9.6187 9.2389C9.6447 7.6008 10.98 6.2865 12.6183 6.2865C12.9172 6.2865 13.2143 6.3312 13.5 6.419C13.7857 6.3312 14.0828 6.2865 14.3817 6.2865C16.02 6.2865 17.3553 7.6008 17.3813 9.2389C17.7362 9.744 17.9266 10.3462 17.9266 10.9635C17.9266 12.2457 17.1117 13.3861 15.8988 13.8016Z" />
    <path d="M14.5 10.5C14.5 11.0523 14.0523 11.5 13.5 11.5C12.9477 11.5 12.5 11.0523 12.5 10.5C12.5 9.9477 12.9477 9.5 13.5 9.5C14.0523 9.5 14.5 9.9477 14.5 10.5Z" />
  </g>,
)

/** Arepa: la masa redonda con su borde y sus marcas del comal. Fluent Emoji High Contrast `flatbread` (MIT). */
const Arepa = solid(
  <>
    <path
      stroke="currentColor"
      strokeWidth="0.85"
      strokeLinejoin="round"
      d="m6.69 17.07l.18.18c.24.25.63.25.88 0l9.51-9.51c.24-.24.24-.64 0-.88l-.18-.18a.63.63 0 0 0-.88 0l-9.51 9.51c-.24.24-.24.64 0 .88m1.41 5.77c-.29.29-.29.77 0 1.06s.77.29 1.06 0L23.9 9.16c.29-.29.29-.77 0-1.06a.754.754 0 0 0-1.06 0zm6.83 2.48l-.18-.18a.63.63 0 0 1 0-.88l9.51-9.51c.24-.24.64-.24.88 0l.18.18c.24.24.24.64 0 .88l-9.51 9.51c-.25.24-.64.24-.88 0"
    />
    <path d="M15 1C7.268 1 1 7.268 1 15v2c0 7.732 6.268 14 14 14h2c7.732 0 14-6.268 14-14v-2c0-7.732-6.268-14-14-14zM3 15C3 8.373 8.373 3 15 3h2c6.627 0 12 5.373 12 12v2c0 6.627-5.373 12-12 12h-2C8.373 29 3 23.627 3 17z" />
  </>,
  '0 0 32 32',
  0.27,
)

/** Bagel con sus semillas. IconOven `donut` (MIT); el trazo de origen es de 1,5 y aquí va al grosor de la guía. */
const Bagel = custom(
  <>
    <circle cx="12" cy="12" r="9.25" />
    <path d="M12 9a3 3 0 1 0 0 6a3 3 0 1 0 0-6m-5.25.25l1-1m8-1.5L17 7.5m.25 6.5l-.5 1.25m-8.5.5l1 .75" />
  </>,
)

/** Baguette: barra en diagonal con sus tres cortes. Tabler Icons `baguette` (MIT). */
const Baguette = custom(
  <path d="m5.628 11.283l5.644-5.637c2.665-2.663 5.924-3.747 8.663-1.205l.188.181a2.987 2.987 0 0 1 0 4.228L8.836 20.124a3 3 0 0 1-4.089.135l-.143-.135C1.876 17.4 2.9 14.007 5.628 11.283M9.5 7.5L11 11m-4.5-.5L8 14m4.5-9.5L14 8" />,
)

/** Tutú con un moño, de ballet infantil: Ballet. UIX `ballet-kids` (MIT); el trazo de origen es de 1,5 y aquí va al grosor de la guía. */
const Ballet = custom(
  <path d="m8 12l-5.5 6q2.25 2.5 4.5 0q2.5 2.5 5 0q2.5 2.5 5 0q2.25 2.5 4.5 0L16 12Zm4-5L8.5 4.75v4.5Zm0 0l3.5-2.25v4.5Z" />,
)

/** La barra de ballet con sus dos postes, sin persona: Barre. UIX `barre-class` en sólido (MIT). */
const Barre = solid(
  <path
    fillRule="evenodd"
    d="M6.75 7.25V5.5q0-.074-.014-.146q-.015-.073-.043-.141t-.069-.13q-.041-.061-.094-.113q-.052-.053-.113-.094t-.13-.069t-.141-.043T6 4.75t-.146.014q-.073.015-.141.043t-.13.069q-.061.041-.113.094q-.053.052-.094.113t-.069.13t-.043.141t-.014.146v1.75H2.5q-.074 0-.146.014q-.073.015-.141.043t-.13.069t-.113.094q-.053.052-.094.113t-.069.13t-.043.141Q1.75 7.926 1.75 8t.014.146t.043.141t.069.13t.094.113q.052.053.113.094t.13.069t.141.043t.146.014h2.75v9H3.5q-.074 0-.146.014q-.073.015-.141.043t-.13.069t-.113.094q-.053.052-.094.113t-.069.13t-.043.141t-.014.146q0 .074.014.146q.015.073.043.141t.069.13q.041.061.094.113q.052.053.113.094t.13.069t.141.043t.146.014h5q.074 0 .146-.014q.073-.015.141-.043t.13-.069t.113-.094q.053-.052.094-.113t.069-.13t.043-.141t.014-.146t-.014-.146q-.015-.073-.043-.141t-.069-.13q-.041-.061-.094-.113q-.052-.053-.113-.094t-.13-.069t-.141-.043t-.146-.014H6.75v-9h10.5v9H15.5q-.074 0-.146.014q-.073.015-.141.043t-.13.069t-.113.094q-.053.052-.094.113t-.069.13t-.043.141t-.014.146t.014.146q.015.073.043.141t.069.13q.041.061.094.113q.052.053.113.094t.13.069t.141.043t.146.014h5q.074 0 .146-.014q.073-.015.141-.043t.13-.069q.061-.041.113-.094q.053-.052.094-.113t.069-.13t.043-.141t.014-.146q0-.074-.014-.146q-.015-.073-.043-.141t-.069-.13q-.041-.061-.094-.113q-.052-.053-.113-.094t-.13-.069t-.141-.043t-.146-.014h-1.75v-9h2.75q.074 0 .146-.014q.073-.015.141-.043t.13-.069q.061-.041.113-.094q.053-.052.094-.113t.069-.13t.043-.141T22.25 8t-.014-.146q-.015-.073-.043-.141t-.069-.13q-.041-.061-.094-.113q-.052-.053-.113-.094t-.13-.069t-.141-.043t-.146-.014h-2.75V5.5q0-.074-.014-.146q-.015-.073-.043-.141t-.069-.13q-.041-.061-.094-.113q-.052-.053-.113-.094t-.13-.069t-.141-.043T18 4.75q-.074 0-.146.014q-.073.015-.141.043t-.13.069q-.061.041-.113.094q-.053.052-.094.113t-.069.13t-.043.141t-.014.146v1.75z"
  />,
  '0 0 24 24',
  0.25,
)

const BIRRIA_TACO =
  'M19 18H5a4 4 0 0 1-4-4a8 8 0 0 1 8-8c1.06 0 2.07.21 3 .58c.93-.37 1.94-.58 3-.58a8 8 0 0 1 8 8a4 4 0 0 1-4 4M3 14a2 2 0 0 0 2 2a2 2 0 0 0 2-2c0-2.37 1.03-4.5 2.67-5.96L9 8a6 6 0 0 0-6 6m16 2a2 2 0 0 0 2-2a6 6 0 0 0-6-6a6 6 0 0 0-6 6c0 .73-.19 1.41-.54 2z'

/**
 * El taco de Material Design Icons `taco` (Apache 2.0) delante de un plato humeante de Health
 * Icons `hot-meal` (MIT). El taco recorta un hueco en el plato para que no se mezclen.
 */
const Birria = solid(
  <>
    <defs>
      <mask id="birria-hueco" maskUnits="userSpaceOnUse" x="0" y="0" width="24" height="24">
        <rect width="24" height="24" fill="#fff" />
        <path
          transform="translate(7.6 9.2) scale(.68)"
          d={BIRRIA_TACO}
          fill="#000"
          stroke="#000"
          strokeWidth="2.9"
          strokeLinejoin="round"
        />
      </mask>
    </defs>
    <g mask="url(#birria-hueco)">
      <path
        transform="translate(-.2 .8) scale(.8)"
        d="m12.502 4.952l.424-.618l-1.237-.849l-.424.619c-.662.965-.779 1.881-.646 2.642c.127.734.478 1.268.648 1.514l.003.005c.154.222.32.463.381.804c.057.32.033.82-.408 1.545l-.39.641l1.282.78l.39-.641c.604-.994.732-1.86.603-2.587c-.119-.67-.447-1.14-.606-1.369l-.022-.031c-.133-.193-.332-.51-.404-.918c-.066-.382-.03-.9.406-1.537m-8.428 9.05v.002H3a1 1 0 1 0 0 2h1.074a5 5 0 0 0 5 4.996H15a5 5 0 0 0 5-4.996h1a1 1 0 1 0 0-2h-1v-.002zM8.135 5.89l-.424.619c-.305.444-.322.79-.279 1.034c.047.271.18.486.277.626l.018.025c.122.176.391.561.489 1.11c.106.6-.004 1.302-.482 2.09l-.39.64l-1.282-.779l.39-.64c.316-.52.321-.855.287-1.05c-.04-.217-.145-.372-.263-.542A3.1 3.1 0 0 1 5.954 7.8c-.108-.623-.01-1.367.52-2.14l.425-.618zm9.153.619l.424-.619l-1.237-.848l-.424.618c-.53.773-.629 1.517-.52 2.14c.104.597.388 1.03.522 1.223c.118.17.223.325.262.543c.034.194.03.53-.287 1.048l-.39.641l1.283.78l.39-.641c.478-.788.588-1.49.481-2.09a2.75 2.75 0 0 0-.489-1.11l-.017-.025a1.6 1.6 0 0 1-.277-.626c-.043-.244-.026-.59.279-1.034"
      />
    </g>
    <path transform="translate(7.6 9.2) scale(.68)" d={BIRRIA_TACO} />
  </>,
  '0 0 24 24',
  0.66,
)

/** Vaso de té con perlas y popote. Fluent Emoji High Contrast `bubble-tea` (MIT). */
const Boba = solid(
  <>
    {/* Cinco perlas de 2,33 en 32, que son 1,75 en 24; no llevan el contorno añadido. */}
    {['18.65 22.31', '13.35 22.31', '16.26 25.61', '12.31 25.61', '20.1 25.61'].map((centro) => {
      const [cx, cy] = centro.split(' ')
      return <circle key={centro} cx={cx} cy={cy} r="1.167" stroke="none" />
    })}
    <path d="M17 2v5h8a1 1 0 1 1 0 2l-2 20c-.097.605-.5 1-1 1H10c-.5 0-.924-.437-1-1L7 9a1 1 0 0 1 0-2h8V2zm-7.765 9.25L10.91 28h10.18l1.675-16.75z" />
  </>,
  '0 0 32 32',
  0.25,
)

/** Tazón de arroz con su montón de granos: Poke y bowls. Boxicons `bowl-rice` (MIT). */
const Bowl = solid(
  <path d="M21 10a3.6 3.6 0 0 0-1.8-3a3.66 3.66 0 0 0-3.63-3.13c-.34 0-.68.05-1.01.14C13.88 3.36 12.98 3 12.01 3s-1.87.37-2.55 1.01c-.33-.09-.67-.14-1.01-.14h-.07C6.56 3.91 5.06 5.26 4.82 7a3.58 3.58 0 0 0-1.8 3c-.55 0-1 .45-1 1c0 3.61 1.9 6.87 5 8.66V21c0 .55.45 1 1 1h8c.55 0 1-.45 1-1v-1.34c3.1-1.78 5-5.05 5-8.66c0-.55-.45-1-1-1ZM6.11 8.61l.81-.26l-.14-.84c0-.88.73-1.6 1.63-1.62c.95.02 1.72.79 1.72 1.75h2c0-.93-.35-1.77-.92-2.43c.24-.13.51-.2.79-.2c.57 0 1.1.28 1.41.76l.51.77l.81-.44c.25-.14.53-.21.82-.21c.92 0 1.67.73 1.67 1.62l-.14.84l.81.27c.62.21 1.03.76 1.09 1.39H5.02c.05-.63.47-1.19 1.09-1.39Zm9.45 9.56c-.34.17-.56.52-.56.9v.94H9v-.94c0-.38-.21-.73-.56-.9a7.93 7.93 0 0 1-4.38-6.16h15.88a7.94 7.94 0 0 1-4.38 6.16" />,
  '0 0 24 24',
  -0.25,
)

/** Guante de boxeo de línea. Iconify `hugeicons:boxing-glove-01` (MIT). */
const Boxeo = custom(
  <g transform="scale(0.95914) translate(0.511 0.51)" strokeWidth="1.825">
    <path d="M5.981 11.245c-.087 2.723 3.122 6.079 6.13 7.133m-6.13-7.133c-.304.523-3.415 3.017-3.47 4.073c-.263 2.098 3.301 6.039 6.05 6.173c1.025.146 2.449-1.58 3.892-2.864c.795-.706 1.94-.87 6.524-2.008c1.664-.289 3.662-3.158.7-5.59m-13.696.216c.929-2.2 2.533-6.456 5.68-8.137c1.278-.726 4.598-1.394 7.85 1.698c1.12.941 3.06 3.002 1.254 5.378c-1.204 1.402-3.024.996-3.2 3.422" />
  </g>,
)

/** Un cerdo: las carnitas son de cerdo y el dibujo lo dice sin rodeos. Material Design Icons `pig-variant-outline` (Apache 2.0). */
const Cerdo = solid(
  <path d="M15 10c0-.55.45-1 1-1s1 .45 1 1s-.45 1-1 1s-1-.45-1-1m7-2.5v6.97l-2.82.94L17.5 21H12v-2h-2v2H4.5S2 12.54 2 9.5S4.46 4 7.5 4h5c.91-1.21 2.36-2 4-2a1.498 1.498 0 0 1 1.38 2.08c-.14.34-.26.73-.32 1.15l2.27 2.27zm-2 2h-1L15.5 6c0-.65.09-1.29.26-1.91c-.97.25-1.76.97-2.09 1.91H7.5C5.57 6 4 7.57 4 9.5c0 1.88 1.22 6.65 2 9.5h2v-2h6v2h2l1.56-5.15l2.44-.82z" />,
  '0 0 24 24',
  -0.25,
)

/**
 * Triángulo de masa doblada con la orilla ondulada: Crepas. IconOven `samosa` (MIT), girado 140° y
 * desplazado para que el dibujo quede centrado en la caja de 24. El trazo de origen es de 1,5 y aquí va al grosor de la guía.
 */
const Crepa = custom(
  <g transform="translate(2.32 2.56) rotate(140 12 12)">
    <path d="M10 4.1q1-1.5 2.1-.1l8.8 13.6q.7 1.4-.9 1.8a1.6 1.6 0 0 1-3.2 0a1.6 1.6 0 0 1-3.2 0a1.6 1.6 0 0 1-3.2 0a1.6 1.6 0 0 1-3.2 0a1.6 1.6 0 0 1-3.2 0q-1.6 0-.9-1.4Zm1.5 3.15L7.75 17M12 9l2.25 3.5" />
  </g>,
)

/** Capas de la piel: Dermatología. Material Symbols `dermatology-outline-rounded` (Apache 2.0). Vive aquí, con el fragmento diferido, para no pesar en el paquete inicial. */
const Dermatology = solid(
  <path d="M3 21q-.425 0-.712-.288T2 20v-8q0-.825.588-1.412T4 10h4q.2 0 .388.075t.324.213t.213.324T9 11v1q0 1.25.875 2.125T12 15t2.125-.875T15 12v-1q0-.2.075-.388t.212-.325t.325-.212T16 10h4q.825 0 1.412.588T22 12v8q0 .425-.288.713T21 21zm1-2h16v-7h-3q0 2.075-1.463 3.538T12 17t-3.537-1.463T7 12H4zm8-6q-.425 0-.712-.288T11 12q0-2.725.625-5.375T14.35 2.25q.325-.275.725-.238t.675.363t.238.725t-.363.675q-1.75 1.475-2.187 3.7T13 12q0 .425-.288.713T12 13m-5.712 2.288q.212-.213.212-.538t-.213-.537T5.75 14t-.537.213T5 14.75t.213.538t.537.212t.538-.213m1 2.5q.212-.212.212-.537t-.213-.537t-.537-.213t-.537.213T6 17.25t.213.538t.537.212t.538-.213m11.5-2.5q.212-.212.212-.537t-.213-.537T18.25 14t-.537.213t-.213.537t.213.538t.537.212t.538-.213M4 19h16z" />,
  '0 0 24 24',
  -0.25,
)

/** Mazorca de maíz con sus granos y sus hojas. TDesign Icons `corn` (MIT). */
const Elote = custom(
  <>
    <path d="M9 15c1.198-1.86 1.33-4.664.622-6.748L15 4M9 15c1.854-1.194 4.645-1.328 6.723-.63L20 9M9 15L21.219 2.791m0 0C23.076 4.66 21.289 7.391 20 9m1.219-6.209C19.355.917 16.612 2.711 15 4m5 5l-5-5m2.35 8.327l-5.687-5.692" />
    <path
      strokeLinecap="square"
      d="M4 20c3.2 4.4 8 0 10-1.5c3-2.25 4.5-2.5 4.5-2.5s-1.053-1.053-2.777-1.63c-2.078-.698-4.87-.563-6.723.63m-5 5l5-5m-5 5c-4.4-3.2 0-8 1.5-10C7.75 7 8 5.5 8 5.5s1.043 1.043 1.622 2.752c.707 2.083.576 4.887-.622 6.748"
    />
  </>,
)

/** Media luna con el repulgue ondulado, de empanada. IconOven `taco` (MIT); el trazo de origen es de 1,5 y aquí va al grosor de la guía. */
const Empanada = custom(
  <>
    <path d="M2.75 18a9.25 9.25 0 0 1 18.5 0a1 1 0 0 1-1 1H3.75a1 1 0 0 1-1-1" />
    <path d="M6.48 18a1.47 1.47 0 0 1 .74-2.76a1.47 1.47 0 0 1 2.02-2.02a1.47 1.47 0 0 1 2.76-.74a1.47 1.47 0 0 1 2.76.74a1.47 1.47 0 0 1 2.02 2.02a1.47 1.47 0 0 1 .74 2.76" />
  </>,
)

/** Tazón de fruta. Carbon `fruit-bowl` (Apache 2.0). */
const Fruta = solid(
  <path d="M26 15a6 6 0 0 0-3.107-5.253A3.98 3.98 0 0 0 24 7h-2a2 2 0 0 1-2 2a6.004 6.004 0 0 0-5.995 5.892A7 7 0 0 1 12 10a3.996 3.996 0 0 0-3-3.858V4H7v2.142A3.996 3.996 0 0 0 4 10v5H2v1a14 14 0 0 0 28 0v-1Zm-6-4a4.005 4.005 0 0 1 4 4h-8a4.005 4.005 0 0 1 4-4M6 10a2 2 0 1 1 4 0a9 9 0 0 0 1.532 5H6Zm10 18A12.017 12.017 0 0 1 4.042 17h23.917A12.017 12.017 0 0 1 16 28" />,
  '0 0 32 32',
  0.25,
)

/** Pesa rusa en contorno: el entrenamiento funcional. Iconaut `kettlebell` (MIT), escalada al alto de sus vecinos. */
const Funcional = custom(
  <>
    <path d="M7.16 21.65A7.58 7.58 0 1 1 16.84 21.65Z" />
    <path d="M7.33 9.85L6.05 5.32A2.33 2.33 0 0 1 8.3 2.35L15.74 2.4A2.33 2.33 0 0 1 17.96 5.37L16.67 9.85" />
  </>,
)

/** Salchicha en su pan, girada 45 grados. Iconify `flowbite:hotdog-outline` (MIT). */
const HotDog = custom(
  <g transform="scale(0.99525) translate(0.057 0.057) rotate(45 12 12)" strokeWidth="1.758">
    <path d="m11.5 8l1-1m-1 5.5l1-1m-1 5.5l1-1M9 20V4h-.5A3.5 3.5 0 0 0 5 7.5v9A3.5 3.5 0 0 0 8.5 20zm6 0V4h.5A3.5 3.5 0 0 1 19 7.5v9a3.5 3.5 0 0 1-3.5 3.5zm0-2V6a3 3 0 1 0-6 0v12a3 3 0 1 0 6 0" />
  </g>,
)

/** Huevo frito con su yema: Desayunos. Boxicons `egg-fried` (MIT). */
const PlatoDesayuno = solid(
  <>
    <path d="M11 9a3 3 0 1 0 0 6a3 3 0 1 0 0-6" />
    <path d="M20.95 9.73c-.6-.84-1.41-1.51-2.33-1.92c-1.35-.6-2.28-1.41-2.78-2.39c-1.09-2.17-2.9-3.36-5.23-3.42a6.21 6.21 0 0 0-6.16 4.27a6.16 6.16 0 0 0-.26 2.97c.18 1.11-.45 2.1-.84 2.59a6.19 6.19 0 0 0-1.25 5.02c.46 2.55 2.55 4.62 5.1 5.05c.36.06.73.09 1.09.09c1.58 0 3.1-.59 4.27-1.68c.77-.71 2-1.55 3.54-1.51c1.92.06 3.64-.8 4.78-2.34c1.46-1.97 1.48-4.74.06-6.74Zm-1.67 5.55c-.75 1.01-1.88 1.58-3.12 1.53c-1.74-.05-3.49.68-4.95 2.04c-.98.91-2.32 1.3-3.66 1.08c-1.73-.29-3.16-1.7-3.47-3.43c-.22-1.24.08-2.46.85-3.43c1.02-1.29 1.47-2.76 1.25-4.15c-.1-.66-.04-1.35.18-2.03c.59-1.77 2.18-2.9 4.08-2.9h.13c1.57.04 2.75.82 3.5 2.32c.7 1.41 1.96 2.52 3.75 3.32c.61.27 1.12.69 1.52 1.25c.93 1.3.91 3.1-.04 4.38Z" />
  </>,
  '0 0 24 24',
  -0.23,
)

/** Caja de jugo con popote y una gota: Jugos. UIX `juice-box` (MIT). */
const Jugo = custom(
  <>
    <path d="M8.125 7.5h5.75a2.625 2.625 0 0 1 2.625 2.625v8.75a2.625 2.625 0 0 1-2.625 2.625h-5.75A2.625 2.625 0 0 1 5.5 18.875v-8.75A2.625 2.625 0 0 1 8.125 7.5M14 7.5V4l4.5-1.5" />
    <path d="M11 11.25c1.5 2 2.75 3.5 2.75 4.75a2.75 2.75 0 0 1-5.5 0c0-1.25 1.25-2.75 2.75-4.75" />
  </>,
)

/** Brocheta de carne al estilo kebab. Lucide Lab `kebab` (ISC). */
const Kebab = custom(
  <>
    <path d="m12 12l4.2-4.2c.4-.4.4-1 .1-1.5a2.9 2.9 0 1 1 4.8.8" />
    <path d="M15.3 11.3c.9.9.9 2.5 0 3.4l-1.6 1.6c-.9.9-2.5.9-3.4 0c.9.9.9 2.5 0 3.4l-1.6 1.6c-.9.9-2.5.9-3.4 0l-2.6-2.6c-.9-.9-.9-2.5 0-3.4l1.6-1.6c.9-.9 2.5-.9 3.4 0c-.9-.9-.9-2.5 0-3.4l1.6-1.6c.9-.9 2.5-.9 3.4 0Zm-5 5l-2.6-2.6M9 15l-2 2m-5 5l2-2" />
  </>,
)

/** Nadador sobre las olas. Tabler Icons (MIT). */
/** Pelota de golf sobre su tee. Phosphor `golf` (MIT). */
const Golf = solid(
  <path d="M176 100a12 12 0 1 1-12-12a12 12 0 0 1 12 12m-44 20a12 12 0 1 0 12 12a12 12 0 0 0-12-12m84-24a88 88 0 1 1-88-88a88.1 88.1 0 0 1 88 88m-16 0a72 72 0 1 0-72 72a72.08 72.08 0 0 0 72-72m-34.86 96.53C152 197.56 139.85 200 128 200s-24-2.44-37.14-7.47a8 8 0 1 0-5.72 14.94a126 126 0 0 0 34.86 8.21V248a8 8 0 0 0 16 0v-32.32a126 126 0 0 0 34.86-8.21a8 8 0 1 0-5.72-14.94" />,
  '0 0 256 256',
  0.26,
)

const Natacion = custom(
  <>
    <path d="M15 9a1 1 0 1 0 2 0a1 1 0 1 0-2 0m-9 2l4-2l3.5 3l-1.5 2m-9 2.75A2.4 2.4 0 0 0 4 17a2.4 2.4 0 0 0 2-1a2.4 2.4 0 0 1 2-1a2.4 2.4 0 0 1 2 1a2.4 2.4 0 0 0 2 1a2.4 2.4 0 0 0 2-1a2.4 2.4 0 0 1 2-1a2.4 2.4 0 0 1 2 1a2.4 2.4 0 0 0 2 1a2.4 2.4 0 0 0 1-.25" />
  </>,
)

/** Sushi: un rollo de maki con su palillo y la salsa. Hugeicons `sushi-02` (MIT); el trazo de origen es de 1,5 y aquí va al grosor de la guía. */
const Nigiri = custom(
  <>
    <path d="M13 9a2 2 0 1 0 4 0a2 2 0 0 0-4 0Z" />
    <path d="M10 9a5 5 0 1 0 10 0a5 5 0 0 0-10 0Z" />
    <path d="M11.5 2L7.537 16.412M6 22l.825-3M22 12.5L2 18" />
  </>,
)

/** Dentadura con sus brackets y el alambre: Ortodoncia. UIX `braces-smile` (MIT); el trazo de origen es de 1,5 y aquí va al grosor de la guía. */
const Ortodoncia = custom(
  <>
    <path d="M2.5 7h19c0 6.5-4 10.5-9.5 10.5S2.5 13.5 2.5 7m2 4h15" />
    <path d="M6.25 10.25zA.75.75 0 0 1 7 11a.75.75 0 0 1-.75.75a.75.75 0 0 1-.75-.75a.75.75 0 0 1 .75-.75m3.75 0za.75.75 0 0 1 .75.75a.75.75 0 0 1-.75.75a.75.75 0 0 1-.75-.75a.75.75 0 0 1 .75-.75m4 0za.75.75 0 0 1 .75.75a.75.75 0 0 1-.75.75a.75.75 0 0 1-.75-.75a.75.75 0 0 1 .75-.75m3.75 0za.75.75 0 0 1 .75.75a.75.75 0 0 1-.75.75A.75.75 0 0 1 17 11a.75.75 0 0 1 .75-.75" />
  </>,
)

/** Pala de pádel con su pelota. Material Symbols (Apache 2.0). */
const Padel = solid(
  <>
    <path d="M7.725 17.775q-.75-.3-1.325-.875l-4.225-4.25q-.575-.575-.875-1.312T1 9.825t.3-1.512T2.175 7L5 4.175Q5.575 3.6 6.313 3.3T7.825 3t1.513.3t1.312.875L14.9 8.4q.575.575.875 1.325t.3 1.525t-.3 1.513t-.875 1.312l-.7.7l5.1 5.1q.3.3.3.713t-.3.712t-.712.3t-.713-.3l-5.1-5.1l-.7.7q-.575.575-1.312.875t-1.513.3t-1.525-.3M5.175 11.1q.325 0 .538-.212t.212-.538t-.212-.537t-.538-.213t-.537.213t-.213.537t.213.538t.537.212m1.6-1.575q.325 0 .538-.212t.212-.538t-.213-.537t-.537-.213t-.537.213t-.213.537t.213.538t.537.212m.175 3.35q.325 0 .538-.213t.212-.537t-.213-.537t-.537-.213t-.537.213t-.213.537t.213.538t.537.212m1.4-4.95q.325 0 .538-.213t.212-.537t-.213-.537t-.537-.213t-.537.213t-.213.537t.213.538t.537.212m.2 3.375q.325 0 .537-.213t.213-.537t-.213-.537T8.55 9.8t-.537.213t-.213.537t.213.538t.537.212m.15 3.35q.325 0 .538-.213t.212-.537t-.212-.537t-.538-.213t-.537.213t-.213.537t.213.538t.537.212m1.425-4.95q.325 0 .538-.213t.212-.537t-.213-.537t-.537-.213t-.537.213t-.213.537t.213.538t.537.212m.175 3.35q.325 0 .538-.213t.212-.537t-.213-.537t-.537-.213t-.537.213t-.213.537t.213.538t.537.212m1.6-1.6q.325 0 .538-.212t.212-.538t-.213-.537t-.537-.213t-.537.213t-.213.537t.213.538t.537.212M19.5 9q-1.45 0-2.475-1.025T16 5.5t1.025-2.475T19.5 2t2.475 1.025T23 5.5t-1.025 2.475T19.5 9" />
  </>,
)

/** Bolsa de papas sellada arriba y abajo, con su etiqueta. UIX `category-snacks` (MIT). El trazo de origen es de 1,5 y aquí va al grosor de la guía. */
const Papas = custom(
  <>
    <path d="m4.5 4.5l1.5-2l1.5 2l1.5-2l1.5 2l1.5-2l1.5 2l1.5-2l1.5 2l1.5-2l1.5 2c2 4.5 2 10.5 0 15l-1.5 2l-1.5-2l-1.5 2l-1.5-2l-1.5 2l-1.5-2l-1.5 2l-1.5-2l-1.5 2l-1.5-2c-2-4.5-2-10.5 0-15" />
    <path d="M7.5 12a4.5 3 0 1 0 9 0a4.5 3 0 1 0-9 0" />
  </>,
)

/** Cartón de papas a la francesa. La bolsa de papas fritas es otro dibujo, el de Botanas Preparadas. Iconify `icon-park-outline:french-fries` (Apache 2.0). */
const PapasFritas = custom(
  <g transform="scale(0.45635) translate(2.296 2.3)" strokeWidth="3.835">
    <path d="M21 22V12a2 2 0 0 0-2-2h-3a2 2 0 0 0-2 2v9m21 0v-7a2 2 0 0 0-2-2h-3a2 2 0 0 0-2 2v8m0 0V6a2 2 0 0 0-2-2h-3a2 2 0 0 0-2 2v16" />
    <path d="M7 18s7 5 17 5s17-5 17-5l-4.818 26H11.818z" />
    <ellipse cx="24" cy="33" rx="6" ry="3" />
  </g>,
)

/** Plato de espagueti, con sus bolas de pasta y su tenedor de lado: Pasta. Hugeicons `spaghetti` (MIT); el trazo de origen es de 1,5 y aquí va al grosor de la guía. */
const Pasta = custom(
  <>
    <path d="M21.292 13H2.708c-1.52 0-.224 2.238.461 2.581l2.361 1.181c.236.119.354.178.452.264c.878.776 1.038 2.143 2.148 2.737c.442.237.965.237 2.012.237h3.716c1.047 0 1.57 0 2.012-.237c1.11-.594 1.27-1.961 2.148-2.737c.098-.086.216-.145.452-.264l2.36-1.181c.686-.343 1.981-2.581.462-2.581" />
    <path d="M15 13a6 6 0 0 0-12 0" />
    <path d="M21 13c0-2.761-2.225-5-4.97-5c-.924 0-1.789.254-2.53.696M7 12.222C7 10.995 7.895 10 9 10s2 .995 2 2.222V14M9 6.556c.431-1.766 2.328-2.874 4.237-2.475c1.909.4 3.106 2.154 2.675 3.919" />
  </>,
)

/** Paleta de pickleball con su pelota, en espejo para que no se confunda con la de pádel a 14 px. Material Symbols (Apache 2.0). */
const Pickleball = solid(
  <>
    <g transform="matrix(-1 0 0 1 24 0)">
      <path d="M9.3 17.375q-1 0-1.937-.375t-1.688-1.125l-3.8-3.775q-.425-.425-.65-.987T1 9.975t.225-1.137t.65-.988L5.85 3.875q.425-.425.988-.65T7.974 3t1.138.225t.987.65l3.775 3.8q.75.75 1.125 1.688t.375 1.937q0 .9-.312 1.788T14.1 14.7l5.175 5.175q.3.3.3.713t-.3.712t-.7.3t-.7-.3L12.7 16.125q-.725.65-1.612.95t-1.788.3M19.5 9q-1.45 0-2.475-1.025T16 5.5t1.025-2.475T19.5 2t2.475 1.025T23 5.5t-1.025 2.475T19.5 9" />
    </g>
  </>,
)

/** Pelota de ejercicio: Pilates. Iconify `tabler:exercise-ball` (MIT). */
const Pilates = custom(
  <g transform="scale(0.99502) translate(0.06 0.06)" strokeWidth="1.759">
    <path d="M21.167 12A9.166 9.166 0 0 1 12 21.167A9.166 9.166 0 0 1 2.833 12A9.166 9.166 0 0 1 12 2.833A9.166 9.166 0 0 1 21.167 12" />
    <path d="M18.282 5.324c-.747 4.313-4.506 7.593-9.032 7.593a9.14 9.14 0 0 1-6.283-2.49m18.026-.214C19.052 14.51 14.729 17.5 9.708 17.5a12.3 12.3 0 0 1-5.976-1.536" />
    <path d="M4.35 6.947a6.42 6.42 0 0 0 10.268-3.734" />
  </g>,
)

/** Shaker o botella deportiva, solo el contorno: vale igual para un batido que para un local de comida alta en proteína. Material Symbols `water-bottle-outline-rounded` (Apache 2.0). */
const Proteina = solid(
  <path d="M15.175 11h-5.35q-.125.3-.3.588t-.425.487L9.825 20h5.35l.725-7.925q-.25-.225-.425-.5t-.3-.575M9.55 7l-.275 1.1q.175.2.313.425T9.825 9h5.35q.1-.25.238-.475t.312-.425L15.45 7zm.275 15q-.775 0-1.35-.513t-.65-1.287l-.775-8.65q-.025-.25.088-.462t.337-.338q.2-.125.35-.3t.15-.425q0-.225-.1-.413t-.3-.312q-.25-.125-.375-.387t-.05-.538L7.8 5.75q.075-.35.35-.55t.625-.2H11.5V4H11q-.425 0-.712-.287T10 3t.288-.712T11 2h3q.425 0 .713.288T15 3t-.288.713T14 4h-.5v1h2.725q.35 0 .613.2t.337.55l.675 2.625q.075.275-.05.538t-.375.387q-.2.1-.312.275t-.113.4q0 .275.138.463t.362.312t.35.338t.1.462l-.775 8.625q-.075.775-.65 1.3t-1.35.525zM12.5 9" />,
  '0 0 24 24',
  -0.25,
)

/** Tortilla doblada con el borde ondulado, girada 170°: Quesadillas. Keyline Icons `taco` (MIT). */
const Quesadilla = custom(
  <g transform="rotate(170 12 12)">
    <path d="M4.2377 18.08C3.7714 17.96 3.302 17.78 2.9208 17.53C2.5396 17.27 2.2506 16.93 2.1075 16.54C1.9645 16.15 1.9683 15.71 2.0943 15.27C2.2202 14.83 2.4655 14.39 2.7402 13.99C3.0149 13.59 3.314 13.24 3.543 12.91C3.7718 12.58 3.927 12.28 3.9726 11.97C4.0182 11.66 3.9547 11.32 3.8284 10.95C3.702 10.57 3.5166 10.14 3.3664 9.68C3.216 9.22 3.1052 8.73 3.1101 8.27C3.1149 7.81 3.2372 7.39 3.4856 7.05C3.7339 6.72 4.1065 6.48 4.5448 6.34C4.983 6.21 5.4829 6.17 5.9657 6.18C6.4485 6.2 6.9111 6.25 7.3103 6.26C7.7093 6.27 8.0449 6.24 8.3325 6.11C8.62 5.97 8.8623 5.74 9.1096 5.42C9.3571 5.11 9.6128 4.72 9.914 4.34C10.2153 3.97 10.5632 3.61 10.9497 3.36C11.3362 3.11 11.7593 2.98 12.1749 3C12.5905 3.03 12.9953 3.21 13.3501 3.5C13.7048 3.79 14.008 4.19 14.2629 4.6C14.5179 5.01 14.7261 5.43 14.935 5.77C15.144 6.11 15.357 6.37 15.6268 6.54C15.8966 6.7 16.2259 6.78 16.6237 6.81C17.0214 6.85 17.4872 6.85 17.968 6.89C18.4488 6.94 18.9413 7.03 19.3604 7.22C19.7796 7.4 20.1214 7.69 20.329 8.05C20.5365 8.41 20.6079 8.84 20.559 9.3C20.5099 9.76 20.3425 10.23 20.1394 10.67M5.6061 20.91L21.4225 13.53C21.9229 13.3 22.1396 12.7 21.9062 12.2C21.8544 12.09 21.7828 11.99 21.6948 11.91C18.6141 8.93 14.0165 8.16 10.1334 9.97C6.2502 11.78 3.8851 15.8 4.186 20.07C4.1946 20.19 4.2255 20.31 4.2772 20.42C4.5106 20.92 5.1057 21.14 5.6061 20.91Z" />
  </g>,
)

/** Tazón de fideos con palillos y la onda del caldo. IconOven `noodles` (MIT); el trazo de origen es de 1,5 y aquí va al grosor de la guía. */
const Ramen = custom(
  <>
    <path d="M4 10.75h16a.75.75 0 0 1 .75.8A8.75 8.75 0 0 1 16 18.7v1.55a1 1 0 0 1-1 1H9a1 1 0 0 1-1-1V18.7a8.75 8.75 0 0 1-4.75-7.15a.75.75 0 0 1 .75-.8m5.5 0L18.25 3m-5 7.75l7-5" />
    <path d="M7 14.25c.9.75 1.6.75 2.5 0s1.6-.75 2.5 0s1.6.75 2.5 0s1.6-.75 2.5 0" />
  </>,
)

/** La chaqueta del uniforme con su cinturón: Tae Kwon Do. IconOven `kimono` (MIT); el trazo de origen es de 1,5 y aquí va al grosor de la guía. */
const Taekwondo = custom(
  <>
    <path d="m3.62 5.5l3.51-2Q8 3 9 3h6q1 0 1.87.5l3.51 2q.87.5.87 1.5v4q0 1-1 1H18q-1 0-1 1v7.25q0 1-1 1H8q-1 0-1-1V13q0-1-1-1H3.75q-1 0-1-1V7q0-1 .87-1.5m5.63-2.25l4.5 8.75m1-8.75l-2.3 4.25M7 7v4.5M17 7v4.5" />
    <path d="M7 12h10v3H7z" />
  </>,
)

/** Pollo entero: el giro Pollo. Iconify `boxicons:turkey-meat` (MIT). */
const Pollo = solid(
  <>
    <path d="M3.5 8c.35 0 .66-.12.92-.32l.62.93a5.5 5.5 0 0 0-2.99 4.89c0 3 2.44 5.46 5.45 5.5h7.76c2.73 0 5.14-1.55 6.13-3.95c.48-1.15.67-2.38.58-3.64c-.27-3.71-3.24-6.86-6.92-7.34a8 8 0 0 0-7.99 3.95h-.02L6.22 6.8c.45-.26.76-.74.76-1.3c0-.83-.67-1.5-1.5-1.5c-.69 0-1.27.47-1.44 1.11A1.498 1.498 0 0 0 1.98 6.5c0 .83.67 1.5 1.5 1.5Zm4 2c1.93 0 3.5 1.57 3.5 3.5h2c0-2.4-1.55-4.44-3.7-5.19a6.02 6.02 0 0 1 5.5-2.26c2.75.36 4.98 2.72 5.18 5.5c.07.95-.08 1.87-.43 2.73c-.67 1.63-2.4 2.72-4.29 2.72H7.51c-1.91-.02-3.46-1.59-3.46-3.5S5.62 10 7.48 10z" />
  </>,
  '0.125 -0.35 23.701 23.701',
  -0.247,
)

/** Torta: telera con su jamón asomando. Dibujo propio. */
const Torta = custom(
  <g transform="scale(0.96138) translate(0.482 0.483)" strokeWidth="1.82">
    <path d="M2.5 11c0-3.3 4.2-5.5 9.5-5.5s9.5 2.2 9.5 5.5Z" />
    <path d="M7.5 8.5c2.7-.9 6.3-.9 9 0" />
    <path d="M3 11.5c0 3 3.5 4 5 .8.6 1.6 2.6 1.6 3.4 0 1.4 4.4 6.2 4.4 6.8 0 .8 1.3 2.8.8 2.8-.8" />
    <path d="M3 15.5c0 2 1.5 3 3.5 3h11c2 0 3.5-1 3.5-3" />
  </g>,
)

/** Pila de hotcakes con miel y una cereza: Waffles y Hotcakes. Hugeicons `dessert` (MIT); el trazo de origen es de 1,5 y aquí va al grosor de la guía. */
const Waffle = custom(
  <>
    <circle cx="12" cy="6" r="2" />
    <path d="M12 18c-4.97 0-9-1.79-9-4c0-.729.438-1.412 1.204-2m13.75 5c-.856.335-1.856.6-2.954.772" />
    <path d="M20.93 17.5q.07.245.07.5c0 2.21-4.03 4-9 4s-9-1.79-9-4c0-.729.438-1.412 1.204-2" />
    <path d="M14 6.099C18.008 6.503 21 9 21 12v4.5a1.5 1.5 0 0 1-3 0V15a1.5 1.5 0 0 0-3 0v2.5a1.5 1.5 0 0 1-3 0v-1c0-.505 0-.758-.033-.935c-.145-.796-.59-1.303-1.361-1.548c-.173-.054-.482-.094-1.1-.173C5.748 13.364 3 11.824 3 10c0-1.904 2.992-3.497 7-3.901M13 2c-.333.167-1 .8-1 2" />
  </>,
)

/** Jarra de jugo y plato de desayuno, con la rodaja de naranja: Brunch. Fluent UI System Icons (MDL2) `brunch` (MIT). */
const Brunch = solid(
  <path d="M1662 896q-4 72-15 140t-28 134t-40 131t-49 132q-9 23-14 51t-9 52h285v64q0 56-18 107t-52 92t-80 71t-100 42l22 136H878l16-128H320q-66 0-124-25t-102-68t-69-102t-25-125v-64h256q0-79 30-149t82-122t122-83t150-30q50 0 97 13t90 38q-27-97-43-195t-16-200q0-78 12-149t36-145h143L857 110l125-31l109 435h189q0-79 30-149t82-123t122-83t150-31q79 0 149 30t122 82t83 123t30 149q0 80-30 150t-83 122t-123 82t-150 30m2-640q-53 0-100 20t-81 56t-55 82t-20 100h208q20 64 31 125t14 129q54 0 101-20t82-55t56-81t20-100q0-53-20-99t-55-82t-81-55t-100-20M640 1280q-53 0-99 20t-82 55t-55 81t-20 100h512q0-53-20-99t-55-82t-81-55t-100-20m286 384H139q10 29 28 52t42 41t52 26t59 9h591q4-32 9-64t6-64m577 0q2 31 7 60t10 60q46-12 81-43t52-77zm33-850q0-44-3-87t-14-85H913q-9 42-13 83t-4 84q0 58 8 127t22 139t35 136t45 121q29 63 40 128t11 135q0 82-11 163t-23 162h390q-12-75-26-149t-15-152q0-27 2-57t7-62t12-62t19-55q30-70 53-139t39-138t24-142t8-150" />,
  '0 0 2048 2048',
  0.25,
)

/** Wrap con el relleno asomando. Dibujo propio. */
const Wrap = custom(
  <g transform="scale(1.1192) translate(-0.853 -1.453)" strokeWidth="1.564">
    <g transform="rotate(-35 12 12)">
      <path d="M15 7.500H7a4.500 4.500 0 0 0 0 9h8" />
      <path d="M15 7.500c1.400-1.200 3.400-.3 3.2 1.500 1.8 0 2.600 1.8 1.4 3 1.2 1.2.4 3-1.4 3 .2 1.8-1.8 2.700-3.2 1.5-1.300-1.4-2-2.800-2-4.500s.7-3.100 2-4.500Z" />
      <path d="M4.500 9.500 10 16.300" />
    </g>
  </g>,
)

/** Persona meditando sentada: Yoga. Iconify `mingcute:zazen-line` (Apache 2.0). */
const Yoga = solid(
  <>
    <path d="M13.726 18.47c.44.367.876.633 1.432.789l2.049.512c.447.082.674-.291.718-.707l-.019-.362c-.084-.4-.352-.677-.709-.854c-.449-.221-.923-.389-1.372-.612c-.963-.479-1.624-1.256-2.157-2.181c-.18-.313-.229-.665-.064-.998c.116-.236.326-.42.575-.504c1.103-.373 1.404 1.044 2.047 1.586c.472.399 1.38.686 1.82.898c1.089.524 1.866 1.584 1.885 2.818c.022 1.539-1.013 2.974-2.646 2.937l-.52-.07l-2.12-.53a5.3 5.3 0 0 1-1.1-.419c-.575-.306-1.046-.723-1.545-1.138c-.882.735-1.519 1.248-2.645 1.557l-2.12.53l-.52.07c-1.859.043-2.983-1.876-2.563-3.573c.468-1.892 1.796-2.111 3.379-2.883l.27-.165c.607-.513.775-1.733 1.763-1.669l.256.051a1 1 0 0 1 .431.287c.31.353.306.823.081 1.215l-.678 1.017a3.24 3.24 0 0 1-1.278 1.077l-1.573.699l-.209.114c-.471.31-.655.944-.422 1.458a.7.7 0 0 0 .205.286c.129.093.266.092.416.065l2.049-.512a3.45 3.45 0 0 0 1.242-.631l2.276-1.896l.193-.127c.28-.139.651-.124.947-.105c.755.05 1.269.802.866 1.5a1 1 0 0 1-.366.366Zm3.858-4.562c-.661-.374-1.227-.819-1.695-1.423c-.875-1.131-.976-2.429-2.663-2.485h-2.452a2 2 0 0 0-.557.072c-.987.268-1.257 1.059-1.748 1.873c-.199.33-.401.613-.659.9c-.41.455-.908.806-1.446 1.091l-1.917.958c-.697.294-1.493-.15-1.445-.954c.022-.371.239-.652.551-.834c.825-.483 2.045-.828 2.759-1.588c.67-.712.928-1.707 1.645-2.388c.764-.726 1.734-1.102 2.784-1.13h2.518a4.17 4.17 0 0 1 2.387.792c.768.559 1.123 1.343 1.607 2.135c.146.238.244.388.435.591c.714.76 1.934 1.105 2.759 1.588c.39.228.627.634.533 1.094c-.136.666-.837.943-1.427.694l-1.917-.958Zm-5.989-5.937c-.623-.076-1.204-.374-1.66-.798c-1.229-1.142-1.229-3.204 0-4.346a3.06 3.06 0 0 1 2.47-.798c.623.076 1.204.374 1.66.798c1.229 1.142 1.229 3.204 0 4.346a3.06 3.06 0 0 1-2.47.798m.241-3.955c-1.286.211-.967 2.18.328 1.968c1.286-.211.967-2.18-.328-1.968" />
  </>,
  '0.298 0.198 23.405 23.405',
  -0.263,
)

/** Taza con la bolsita de té colgando: Té y Matcha. Boxicons `cup-tea` (MIT). */
const Te = solid(
  <path d="M20 6h-3V5c0-.55-.45-1-1-1H3c-.55 0-1 .45-1 1v12c0 1.65 1.35 3 3 3h9c1.65 0 3-1.35 3-3v-2h3c1.1 0 2-.9 2-2V8c0-1.1-.9-2-2-2m-5 11c0 .55-.45 1-1 1H5c-.55 0-1-.45-1-1V6h6v4l-1 1v4h4v-4l-1-1V6h3zm2-4V8h3v5z" />,
  '0 0 24 24',
  -0.25,
)

/** Tazón con su brocha: el color de cabello. Iconoven `hair-dye` (MIT); el trazo de origen es de 1,5 y aquí va al grosor de la guía. */
const Tinte = custom(
  <path d="m13 8.25l5.75-5.5m-5.67 6.58l-1.16-1.16q-.42-.42-.84 0L9.92 9.33q-.42.42 0 .84l1.16 1.16q.42.42.84 0l1.16-1.16q.42-.42 0-.84M2.75 14h14.5a7.25 7.25 0 0 1-14.5 0M6 17h8" />,
)

/** Secadora de pelo: Tratamientos Capilares. Jam Icons `hairdryer` (MIT). */
const Secadora = solid(
  <path d="M6 8.286h4.017l.584.571a4 4 0 0 0 1.991 1.062l1.096.224l2.364 6.495a1 1 0 1 0 1.88-.684l-2.333-6.407l.793-.892A4 4 0 0 0 10.6 3.143l-.584.571H6zm-2 0V3.714H2v4.572zm5.2 2H2a2 2 0 0 1-2-2V3.714a2 2 0 0 1 2-2h7.2a6 6 0 0 1 8.686 8.27l1.925 5.286a3 3 0 1 1-5.638 2.052l-1.982-5.444a6 6 0 0 1-2.99-1.592zM12 5h3a1 1 0 0 1 0 2h-3a1 1 0 0 1 0-2" />,
  '0 0 24 24',
  -0.25,
)

/** Tina con burbujas: Spa. Lucide Lab `bath-bubble` (ISC). */
const BanoBurbujas = custom(
  <>
    <path d="M15 3h.01" />
    <circle cx="11.5" cy="6.5" r=".5" fill="currentColor" />
    <circle cx="16.5" cy="7.5" r=".5" fill="currentColor" />
    <path d="M2 12h6m5 3H8v-3c0-.6.4-1 1-1h3c.6 0 1 .4 1 1Zm0-3h9" />
    <path d="M4 12v5a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-5M7 19v2m10-2v2" />
  </>,
)

/** Persona boca abajo en una camilla y otra dándole masaje: Masajes. Tabler Icons `massage` (MIT). */
const Masaje = custom(
  <path d="M3 17a1 1 0 1 0 2 0a1 1 0 1 0-2 0M8 5a1 1 0 1 0 2 0a1 1 0 1 0-2 0M4 22l4-2v-3h12m-9 3h9M8 14l3-2l1-4c3 1 3 4 3 6" />,
)

/** Una bolsa de compras con su borde de toldo: el tipo Plaza (centro comercial). Icon Park `mall-bag` (Apache 2.0). */
const CentroComercial = custom48(
  <g fill="none" stroke="currentColor" strokeLinejoin="round">
    <path d="M6 12.6V41a2 2 0 0 0 2 2h32a2 2 0 0 0 2-2V12.6z" />
    <path
      strokeLinecap="round"
      d="M42 12.6L36.333 5H11.667L6 12.6v0m25.555 6.6c0 4.198-3.382 7.6-7.555 7.6s-7.556-3.402-7.556-7.6"
    />
  </g>,
)

/** Una mascarilla facial: el giro Faciales. Icon Park `mask-one` (Apache 2.0). */
const MascarillaFacial = custom48(
  <g fill="none" stroke="currentColor" strokeLinejoin="round">
    <path
      strokeLinecap="round"
      d="M7.366 16.344A21.9 21.9 0 0 0 6 24c0 2.712.486 5.297 1.366 7.655m3.906 6.487c1.658 1.842 3.638 3.327 5.838 4.34a16.4 16.4 0 0 0 13.78 0c2.2-1.013 4.18-2.498 5.838-4.34m3.906-6.487A21.9 21.9 0 0 0 42 24a21.9 21.9 0 0 0-1.366-7.656m-3.906-6.486C35.07 8.015 33.09 6.53 30.89 5.518A16.4 16.4 0 0 0 24 4c-4.97 0-9.47 2.238-12.728 5.858"
    />
    <path d="M18 23a3 3 0 1 0 0-6a3 3 0 0 0 0 6Zm12 0a3 3 0 1 0 0-6a3 3 0 0 0 0 6Zm-6 12c2.761 0 5-1.343 5-3s-2.239-3-5-3s-5 1.343-5 3s2.239 3 5 3Z" />
  </g>,
)

/** Un frasco con tapa: A Granel. Lucide Lab `jar` (ISC). */
const Frasco = custom(
  <>
    <path d="M4 3h16M5 3v1.6c0 .8-.2 1.6-.7 2.2l-.7 1C3.2 8.4 3 9.2 3 10v8c0 1.7 1.3 3 3 3h12c1.7 0 3-1.3 3-3v-8c0-.8-.2-1.6-.7-2.2l-.7-1c-.4-.7-.6-1.4-.6-2.2V3M3 13h4" />
    <rect width="10" height="7" x="7" y="10" rx="1" />
    <path d="M17 13h4" />
  </>,
)

/** Una pastilla de jabón con burbujas: Higiene Personal. Lucide Lab `soap-bar` (ISC). */
const Jabon = custom(
  <>
    <path d="M11.3 2.7c.9-.9 2.5-.9 3.4 0l5.6 5.6c.9.9.9 2.5 0 3.4l-8.6 8.6c-.9.9-2.5.9-3.4 0l-5.6-5.6c-.9-.9-.9-2.5 0-3.4Z" />
    <path d="m13 7l-6 6l3 3l6-6Z" />
    <circle cx="20.5" cy="17.5" r=".5" fill="currentColor" />
    <circle cx="17.5" cy="21.5" r=".5" fill="currentColor" />
    <path d="M22 22h.01" />
  </>,
)

/** Una caja de leche: Cremería. MingCute `milk-line` (Apache 2.0). */
const Leche = solid(
  <path d="M8.281 7.014c-.361-.439-.618-.903-.729-1.467C7.183 3.672 8.653 2.056 10.5 2h3c.349.01.694.058 1.022.181c1.503.566 2.367 2.273 1.808 3.811c-.14.386-.35.704-.609 1.019C17.648 9.435 17.976 13.022 18 16v3c-.028.938-.427 1.788-1.167 2.373c-.404.32-.916.536-1.428.598L15 22H9a3.16 3.16 0 0 1-1.708-.536C6.471 20.908 6.03 19.975 6 19v-3c.025-2.972.358-6.564 2.281-8.986m-.222 7.228c-.049.923-.05.762-.059 1.767v2.951c.01.23.057.44.195.628c.205.28.509.398.846.412h5.919c.623-.025 1.015-.418 1.04-1.04c.038-.927.011-2.313-.008-3.418c-.697-.365-1.299-.354-2.05-.17c-.451.11-.883.228-1.355.182c-.536-.052-1.026-.249-1.49-.515c-1.05-.6-1.775-1.34-3.038-.797m.267-2.158c1.27-.148 2.223.251 3.279.918c.319.201.66.464 1.038.541c.392.08.806-.12 1.187-.195c.675-.134 1.363-.155 2.035.012c-.168-1.461-.462-2.955-1.162-4.264a5.5 5.5 0 0 0-.677-1.003c-.268-.311-.667-.539-.783-.957c-.102-.367.019-.77.306-1.021c.17-.149.388-.195.563-.331a1 1 0 0 0 .274-1.242c-.185-.358-.536-.526-.926-.542h-2.919c-.337.014-.641.132-.846.412a.996.996 0 0 0 .318 1.456c.211.12.24.073.44.248c.288.251.409.654.307 1.021c-.116.418-.516.648-.784.959q-.252.296-.457.624c-.635 1.014-.981 2.195-1.193 3.364" />,
  '0 0 24 24',
  -0.25,
)

/** Un atomizador: Limpieza. Phosphor `spray-bottle` (MIT); el original es de 256. */
const Spray = solid(
  <path d="M200 80a8 8 0 0 0 8-8a56.06 56.06 0 0 0-56-56H80a16 16 0 0 0-16 16v48a24 24 0 0 1-24 24a8 8 0 0 0 0 16a40 40 0 0 0 40-40h32v24.62a23.87 23.87 0 0 1-9 18.74l-16 12.79a39.79 39.79 0 0 0-15 31.23V224a16 16 0 0 0 16 16h104a16 16 0 0 0 16-16v-12.53A270.9 270.9 0 0 0 174 80ZM80 32h72a40.08 40.08 0 0 1 39.2 32H80Zm112 179.47V224H88v-56.62a23.87 23.87 0 0 1 9-18.74l16-12.79a39.79 39.79 0 0 0 15-31.23V80h27.52A254.86 254.86 0 0 1 192 211.47" />,
  '0 0 256 256',
  0.25,
)

/** Rastrillo de afeitar: Depilación. Lucide Lab `razor` (ISC). */
const Rastrillo = custom(
  <>
    <path d="m22 11l-1.6 1.6c-.8.8-2 .8-2.8 0l-6.2-6.2c-.8-.8-.8-2 0-2.8L13 2m2.8 2.8l3.4 3.4" />
    <path d="M17 12c-1.4 1.4-3.6 1.4-4.9 0s-1.4-3.6-.1-5" />
    <path d="m11.1 10.1l-8.5 8.5a1.95 1.95 0 1 0 2.8 2.8l8.4-8.4" />
  </>,
)

/** Silueta de torso y cintura: Tratamientos Corporales. MingCute `body-line` (Apache 2.0). */
const Cuerpo = solid(
  <path d="M18.035 13.913c-2.199.588-3.698 1.618-4.457 3.827c-.235.684-.374 1.398-.467 2.115l-.065.593c-.056.594-.005 1.192-.65 1.47l-.261.073a1 1 0 0 1-.763-.213c-.418-.337-.372-.845-.418-1.33l-.065-.593a12 12 0 0 0-.316-1.628c-.691-2.494-2.151-3.654-4.605-4.314c-.216 1.612.1 3.181.77 4.654q.27.59.603 1.144c.209.347.598.746.651 1.163c.033.261-.04.53-.201.738c-.414.534-1.17.48-1.587-.007c-.224-.261-.406-.579-.582-.873a12.5 12.5 0 0 1-1.497-3.666c-.312-1.385-.343-2.854.027-4.232c.194-.724.512-1.385.788-2.08c.435-1.098.786-2.234.997-3.397c.152-.835.235-1.684.222-2.533l-.041-.833c-.055-.621-.316-1.337.277-1.787a1 1 0 0 1 1.218.006c.219.17.327.398.379.664l.115.903l.052.982c.056 2.499-.614 4.961-1.576 7.247c2.528.73 4.283 1.86 5.417 4.299c1.135-2.441 2.89-3.57 5.42-4.3c-.962-2.285-1.632-4.748-1.576-7.246l.052-.982c.06-.611.046-1.416.72-1.699a.996.996 0 0 1 1.177.309c.366.472.139 1.075.092 1.604l-.042.833c-.012.849.071 1.698.222 2.533c.212 1.163.563 2.299.998 3.397c.276.695.594 1.356.788 2.08c.369 1.378.339 2.847.027 4.232a12.5 12.5 0 0 1-1.497 3.666c-.176.294-.358.612-.582.873c-.493.576-1.409.521-1.718-.218a1 1 0 0 1-.07-.513c.053-.417.442-.816.651-1.163q.334-.555.602-1.144c.671-1.473.986-3.042.771-4.654m-6.294-3.947a1 1 0 0 1-.607-.466c-.439-.76.29-1.69 1.127-1.466c.254.068.475.238.607.466c.439.76-.29 1.69-1.127 1.466" />,
  '0 0 24 24',
  -0.24,
)

/** Rodillo de pintura: el giro Pinturas. Tabler Icons `paint` (MIT). */
const Rodillo = custom(
  <>
    <path d="M5 5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v2a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2z" />
    <path d="M19 6h1a2 2 0 0 1 2 2a5 5 0 0 1-5 5h-5v2m-2 1a1 1 0 0 1 1-1h2a1 1 0 0 1 1 1v4a1 1 0 0 1-1 1h-2a1 1 0 0 1-1-1z" />
  </>,
)

/** Silla: el giro Muebles. Material Symbols `chair` en contorno (Apache 2.0). */
const Silla = solid(
  <path d="M5 21q-.425 0-.712-.288T4 20v-1q-1.25 0-2.125-.875T1 16v-5q0-1.25.875-2.125T4 8V6q0-1.25.875-2.125T7 3h10q1.25 0 2.125.875T20 6v2q1.25 0 2.125.875T23 11v5q0 1.25-.875 2.125T20 19v1q0 .425-.288.713T19 21t-.712-.288T18 20v-1H6v1q0 .425-.288.713T5 21m-1-4h16q.425 0 .713-.288T21 16v-5q0-.425-.288-.712T20 10t-.712.288T19 11v4H5v-4q0-.425-.288-.712T4 10t-.712.288T3 11v5q0 .425.288.713T4 17m3-4h10v-2q0-.675.275-1.225T18 8.8V6q0-.425-.288-.712T17 5H7q-.425 0-.712.288T6 6v2.8q.45.425.725.975T7 11zm5 2" />,
  '0 0 24 24',
  -0.25,
)

/**
 * Lápiz y regla: la categoría Papelerías y su giro Papelería. Phosphor `pencil-ruler` (MIT). Su línea es de 1,5 px y la de
 * la guía de 2, así que lleva medio píxel de contorno.
 */
const Papeleria = solid(
  <path d="M208 32h-48a16 16 0 0 0-16 16v160a16 16 0 0 0 16 16h48a16 16 0 0 0 16-16V48a16 16 0 0 0-16-16m0 176h-48v-32h24a8 8 0 0 0 0-16h-24v-24h24a8 8 0 0 0 0-16h-24V96h24a8 8 0 0 0 0-16h-24V48h48zM77.66 26.34a8 8 0 0 0-11.32 0l-32 32A8 8 0 0 0 32 64v144a16 16 0 0 0 16 16h48a16 16 0 0 0 16-16V64a8 8 0 0 0-2.34-5.66ZM48 176V80h16v96Zm32-96h16v96H80Zm-8-36.69L92.69 64H51.31ZM48 208v-16h48v16Z" />,
  '0 0 256 256',
  0.25,
)

/** Regalo: la categoría Regalos y fiestas y su giro Regalos. Material Design Icons `gift-outline` (Apache 2.0). */
const Regalo = solid(
  <path d="M22 12v8a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-8a1 1 0 0 1-1-1V8a2 2 0 0 1 2-2h3.17A3 3 0 0 1 6 5a3 3 0 0 1 3-3c1 0 1.88.5 2.43 1.24v-.01L12 4l.57-.77v.01C13.12 2.5 14 2 15 2a3 3 0 0 1 3 3a3 3 0 0 1-.17 1H21a2 2 0 0 1 2 2v3a1 1 0 0 1-1 1M4 20h7v-8H4zm16 0v-8h-7v8zM9 4a1 1 0 0 0-1 1a1 1 0 0 0 1 1a1 1 0 0 0 1-1a1 1 0 0 0-1-1m6 0a1 1 0 0 0-1 1a1 1 0 0 0 1 1a1 1 0 0 0 1-1a1 1 0 0 0-1-1M3 8v2h8V8zm10 0v2h8V8z" />,
  '0 0 24 24',
  -0.25,
)

/** Cañón de confeti: el giro Artículos de fiesta. Phosphor `confetti` (MIT), con el mismo medio píxel de contorno. */
const Confeti = solid(
  <path d="M111.49 52.63a15.8 15.8 0 0 0-26 5.77L33 202.78A15.83 15.83 0 0 0 47.76 224a16 16 0 0 0 5.46-1l144.37-52.5a15.8 15.8 0 0 0 5.78-26Zm-8.33 135.21l-35-35l13.16-36.21l58.05 58.05Zm-55 20l14-38.41l24.45 24.45ZM156 168.64L87.36 100l13-35.87l91.43 91.43ZM160 72a37.8 37.8 0 0 1 3.84-15.58C169.14 45.83 179.14 40 192 40c6.7 0 11-2.29 13.65-7.21a22 22 0 0 0 2.35-8.85a8 8 0 0 1 16 .06c0 12.86-8.52 32-32 32c-6.7 0-11 2.29-13.65 7.21a22 22 0 0 0-2.35 8.85a8 8 0 0 1-16-.06m-24-32V16a8 8 0 0 1 16 0v24a8 8 0 0 1-16 0m101.66 82.34a8 8 0 1 1-11.32 11.31l-16-16a8 8 0 0 1 11.32-11.32Zm4.87-42.75l-24 8a8 8 0 0 1-5.06-15.18l24-8a8 8 0 0 1 5.06 15.18" />,
  '0 0 256 256',
  0.26,
)

/** Tulipán: la categoría Floristerías y su giro Floristería. Material Design Icons `flower-tulip-outline` (Apache 2.0). */
const Tulipan = solid(
  <path d="M3 13a9 9 0 0 0 9 9a9 9 0 0 0-9-9m2.44 2.44c1.91.71 3.41 2.21 4.12 4.12a7 7 0 0 1-4.12-4.12M12 22a9 9 0 0 0 9-9a9 9 0 0 0-9 9m2.42-2.43a6.88 6.88 0 0 1 4.15-4.15a7.03 7.03 0 0 1-4.15 4.15M12 14a6 6 0 0 0 6-6V3a5.9 5.9 0 0 0-2.16.39c-.55.23-1.04.57-1.45 1L12 2L9.61 4.39c-.41-.43-.9-.77-1.45-1A5.9 5.9 0 0 0 6 3v5a6 6 0 0 0 6 6M8 5.61l1.57 1.65L12 4.83l2.43 2.43L16 5.61V8a4 4 0 0 1-4 4a4 4 0 0 1-4-4z" />,
  '0 0 24 24',
  -0.24,
)

/** Compás de dibujo: la categoría Taller Creativo. Lucide `drafting-compass` (ISC). */
const Compas = custom(
  <>
    <path d="m12.99 6.74l1.93 3.44M19.136 12a10 10 0 0 1-14.271 0M21 21l-2.16-3.84M3 21l8.02-14.26" />
    <circle cx="12" cy="5" r="2" />
  </>,
)

/** Impresora: el giro Impresión. Iconoir `printer` (MIT), con el trazo de la guía en vez del de 1,5 px del original. */
const Impresora = custom(
  <path d="m17 13.01l.01-.011M7 17h10M6 10V3.6a.6.6 0 0 1 .6-.6h10.8a.6.6 0 0 1 .6.6V10m3 10.4V14a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v6.4a.6.6 0 0 0 .6.6h16.8a.6.6 0 0 0 .6-.6" />,
)

/** Sello: el giro Personalización. Lucide `stamp` (ISC). */
const Sello = custom(
  <path d="M14 13V8.5C14 7 15 7 15 5a3 3 0 0 0-6 0c0 2 1 2 1 3.5V13m10 2.5a2.5 2.5 0 0 0-2.5-2.5h-11A2.5 2.5 0 0 0 4 15.5V17a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1zM5 22h14" />,
)

/** Cúter: el giro Corte y Grabado. Iconify `energy-icons:box-cutter-20` (MIT). */
const Cutter = solid(
  <>
    <path d="M12.384 7.014a.5.5 0 0 1 .563.262l1.667 3.333a.5.5 0 0 1-.237.678l-10.834 5a.5.5 0 0 1-.657-.23L1.22 12.724a.5.5 0 0 1 .237-.678l10.833-5zm-10.04 5.723l1.218 2.438l9.926-4.58l-1.218-2.438z" />
    <path d="M17.276 4.553a.5.5 0 0 1 .659.695l-3.333 5.833l-.87-.496l2.513-4.4l-3.521 1.762l-.448-.894zm-9.166 6.25a.5.5 0 0 1 .447.894l-2.5 1.25a.5.5 0 0 1-.448-.894z" />
  </>,
  '-0.822 0.012 20.809 20.809',
  0.604,
)

/** Campanilla de servicio: el sector Servicios. Material Design Icons `room-service-outline` (Apache 2.0). */
const Servicio = solid(
  <path d="M12 5a2 2 0 0 1 2 2q0 .36-.12.69C17.95 8.5 21 11.91 21 16H3c0-4.09 3.05-7.5 7.12-8.31Q10 7.36 10 7a2 2 0 0 1 2-2m10 14H2v-2h20zM12 9.5c-3.11 0-5.75 1.89-6.66 4.5h13.32c-.91-2.61-3.55-4.5-6.66-4.5" />,
  '0 0 24 24',
  -0.25,
)

/** Boleto: el sector Entretenimiento. Lucide `ticket` (ISC). */
const Boleto = custom(
  <path d="M2 9a3 3 0 0 1 0 6v2a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-2a3 3 0 0 1 0-6V7a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2Zm11-4v2m0 10v2m0-8v2" />,
)

/** Nombre de icono a dibujo. Las claves son las de `src/data/iconos.ts`. */
/** Birrete: el sector Educación y el giro Colegio. Lucide `graduation-cap` (ISC). */
const Birrete = custom(
  <>
    <path d="M21.42 10.922a1 1 0 0 0-.019-1.838L12.83 5.18a2 2 0 0 0-1.66 0L2.6 9.08a1 1 0 0 0 0 1.832l8.57 3.908a2 2 0 0 0 1.66 0zM22 10v6" />
    <path d="M6 12.5V16a6 3 0 0 0 12 0v-3.5" />
  </>,
)

export const ICONOS: Record<string, IconComponent> = {
  acai: Acai,
  antojito: Antojito,
  arepa: Arepa,
  'artes-marciales': ArtesMarciales,
  bagel: Bagel,
  baguette: Baguette,
  ballet: Ballet,
  'bano-burbujas': BanoBurbujas,
  banknote: Banknote,
  barbell: Barbell,
  barre: Barre,
  beer: Beer,
  'biceps-flexed': BicepsFlexed,
  bike: Bike,
  birrete: Birrete,
  birria: Birria,
  boba: Boba,
  boleto: Boleto,
  bolillo: Bolillo,
  bowl: Bowl,
  'botella-de-vino': BotellaDeVino,
  boxeo: Boxeo,
  brunch: Brunch,
  'book-a': BookA,
  'cake-slice': CakeSlice,
  candy: Galleta,
  carne: Carne,
  carrito: Carrito,
  cecina: Bacon,
  'centro-comercial': CentroComercial,
  ceja: Ceja,
  cerdo: Cerdo,
  cherry: Cherry,
  chopsticks: Chopsticks,
  coffee: Coffee,
  compas: Compas,
  confeti: Confeti,
  'cooking-pot': CookingPot,
  crepa: Crepa,
  cross: Cross,
  cuadernillo: Cuadernillo,
  reformer: Reformer,
  cuerpo: Cuerpo,
  'cup-soda': CupSoda,
  cupcake: Cupcake,
  cutter: Cutter,
  danza: Danza,
  dermatology: Dermatology,
  desayuno: Desayuno,
  drumstick: Drumstick,
  elote: Elote,
  empanada: Empanada,
  'escaner-corporal': EscanerCorporal,
  esmalte: Esmalte,
  espejo: Espejo,
  estiramiento: Estiramiento,
  filete: Filete,
  fish: Fish,
  flame: Flame,
  frasco: Frasco,
  fruta: Fruta,
  funcional: Funcional,
  glasses: Glasses,
  golf: Golf,
  'gota-de-tinta': GotaDeTinta,
  hamburger: Hamburger,
  'hand-platter': HandPlatter,
  'heart-pulse': HeartPulse,
  'hot-dog': HotDog,
  'ice-cream': IceCreamCone,
  impresora: Impresora,
  italiana: Italiana,
  jabon: Jabon,
  jugo: Jugo,
  kebab: Kebab,
  labial: Labial,
  lampara: Lamp,
  'leafy-green': LeafyGreen,
  leche: Leche,
  locion: Locion,
  martillo: Hammer,
  martini: Martini,
  masaje: Masaje,
  'mascarilla-facial': MascarillaFacial,
  microscope: Microscope,
  molcajete: Molcajete,
  naranja: Naranja,
  natacion: Natacion,
  nigiri: Nigiri,
  ortodoncia: Ortodoncia,
  padel: Padel,
  pan: Pan,
  papas: Papas,
  'papas-fritas': PapasFritas,
  papeleria: Papeleria,
  parque: Parque,
  pasta: Pasta,
  'paw-print': PawPrint,
  pelotas: Pelotas,
  persianas: Blinds,
  pickleball: Pickleball,
  pilates: Pilates,
  pill: Pill,
  pizza: Pizza,
  'plato-desayuno': PlatoDesayuno,
  pollo: Pollo,
  popcorn: Popcorn,
  'poste-barberia': PosteBarberia,
  proteina: Proteina,
  'receipt-text': ReceiptText,
  quesadilla: Quesadilla,
  ramen: Ramen,
  rastrillo: Rastrillo,
  regalo: Regalo,
  rodillo: Rodillo,
  salad: Salad,
  sandwich: Sandwich,
  secadora: Secadora,
  servicio: Servicio,
  sello: Sello,
  'shopping-basket': ShoppingBasket,
  'shopping-cart': ShoppingCart,
  shrimp: Shrimp,
  silla: Silla,
  spa: Spa,
  spray: Spray,
  stethoscope: Stethoscope,
  store: Store,
  taco: Taco,
  taekwondo: Taekwondo,
  takeout: Takeout,
  fresa: Fresa,
  te: Te,
  tienda: Tienda,
  'tienda-abierta': TiendaAbierta,
  tijeras: Tijeras,
  tinte: Tinte,
  tooth: Tooth,
  torta: Torta,
  trees: Trees,
  users: Users,
  tulipan: Tulipan,
  'utensils-crossed': UtensilsCrossed,
  waffle: Waffle,
  wine: Wine,
  wrap: Wrap,
  yoga: Yoga,
}

/** ¿Hay dibujo para este nombre? Una prueba lo exige a cada icono usado en los datos. */
export function hasCategoryIcon(name: string): boolean {
  return Object.hasOwn(ICONOS, name)
}
