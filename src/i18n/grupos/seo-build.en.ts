import type { GrupoSeoBuild } from './seo-build.es.ts'

export const seoBuildEn = {
  'seo.imageAlt': 'Map of Zibatá with its plazas and businesses.',
  'seo.home.description':
    'Find your next favourite place in Zibatá, with opening hours, contact details and location in one place.',
  'seo.title.zone': '{name} in {plaza} · Visit Zibatá',
  'seo.place.context': '{giros} at {lugar}.',
  'seo.place.contextLugar': 'At {lugar}.',
  // Cuando el lugar es "Zibatá" a secas: "in" y no "at".
  'seo.place.contextZibata': '{giros} in {lugar}.',
  'seo.place.contextLugarZibata': 'In {lugar}.',
  'seo.plaza.fallback': '{name}, Zibatá. What’s there, opening hours and directions.',
  'seo.nearby': 'More in {plaza}',
  'seo.whatsHere': 'What’s here',
  'seo.zones': 'The areas of Zibatá',
  'seo.categories': 'Categories',
  'seo.category.descriptionSinHorario': {
    one: '{nombre} in Zibatá. Find the place the community has to offer, with contact details and location.',
    other:
      '{nombre} in Zibatá. Discover the {count} places the community has to offer, with contact details and location.',
  },
  'seo.category.description': {
    one: '{nombre} in Zibatá. Find the place the community has to offer, with opening hours, contact details and location.',
    other:
      '{nombre} in Zibatá. Discover the {count} places the community has to offer, with opening hours, contact details and location.',
  },
  'seo.category.places': 'Places in this category',
  'seo.category.zones': 'Where to find them',
  'seo.backHome': 'See the map of Zibatá',
} satisfies GrupoSeoBuild
