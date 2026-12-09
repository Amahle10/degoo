export const demoStore = {
  name: 'The Kota Spot',
  slug: 'the-kota-spot',
  category: 'Takeaway',
  logo: '',
  address: 'Soweto, Johannesburg',
  phone: '',
  whatsapp: '',
  collection: true,
  delivery: true,
  paused: false,
  demo: true,
  hours: Array.from({ length: 7 }, (_, day) => ({ day, open: '00:00', close: '00:00' })),
  areas: [
    { name: 'Soweto', price: 2500 },
    { name: 'Diepkloof', price: 3500 },
  ],
  categories: ['Kotas', 'Sides', 'Drinks'],
}
export const demoProducts = [
  {
    name: 'The Original Kota',
    description: 'A quarter loaf loaded with slap chips, grilled polony, cheese and our house sauce.',
    category: 'Kotas',
    price: 5500,
    image: '/images/kota.webp',
  },
  {
    name: 'The Big Kota',
    description: 'A fully loaded kota with a beef patty, egg, chips, cheese and tangy atchar.',
    category: 'Kotas',
    price: 7900,
    image: '/images/kota.webp',
  },
  {
    name: 'Slap Chips',
    description: 'Thick-cut potato chips, tossed with salt and a splash of vinegar.',
    category: 'Sides',
    price: 2800,
    image: '/images/slap-chips.webp',
  },
  {
    name: 'Ginger Beer',
    description: 'A cold bottle of spicy, sweet ginger beer.',
    category: 'Drinks',
    price: 2200,
    image: '/images/ginger-beer.webp',
  },
].map((p) => ({
  ...p,
  available: true,
  removals: p.category === 'Kotas' ? ['Cheese', 'House sauce'] : [],
  extras:
    p.category === 'Kotas'
      ? [
          { name: 'Fried egg', price: 800 },
          { name: 'Extra cheese', price: 700 },
          { name: 'Atchar', price: 500 },
        ]
      : [],
  portions:
    p.category === 'Drinks'
      ? []
      : [
          { name: 'Regular', price: 0 },
          { name: 'Large', price: 1500 },
        ],
}))
