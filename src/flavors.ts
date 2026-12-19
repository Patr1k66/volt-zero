export const flavors = [
  { name: 'ACID LIME', title: 'Кислый лайм', color: '#CCFF00', code: '01' },
  { name: 'SOLAR BLOOD', title: 'Красный апельсин', color: '#FF3B00', code: '02' },
  { name: 'HYPER BERRY', title: 'Ягодный микс', color: '#00E5FF', code: '03' },
]
export type Flavor = (typeof flavors)[number]
