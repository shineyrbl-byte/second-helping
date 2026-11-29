// Harbour Corner Grocer, Marrow Point (fictional demo shop).
export const SHOP = {
  id: 'harbour_grocer', network: 'harbour_grocer', name: 'Harbour Corner Grocer', emoji: '🥕',
  tagline: 'Fruit, veg and everyday basics, open late.',
  address: '27 Fore Street, Marrow Point', lat: 50.1569, lon: -5.0728, phone: '01326 555 027',
  hours: [['Every day', '07:00–21:30']],
  theme: { primary: '#3d6b21', accent: '#d9822b', bg: '#f7f9f2' },
  about: 'A family grocer. Short-dated produce and dairy go to Second Helping partners each evening instead of the bin.',
  menu: [['Seasonal veg box', '£12.00'], ['Fruit bag', '£5.00'], ['Free-range eggs (6)', '£2.40'], ['Whole milk 2 L', '£1.85']],
  surplus: [
    { id: 'veg-boxes', category: 'produce', name: 'Mixed vegetable boxes', portions: 12, dietary: ['vegan', 'halal', 'kosher', 'gluten-free', 'dairy-free', 'nut-free'], allergens: [], pickupFrom: '20:00', pickupUntil: '21:15', useByDays: 3, storage: 'ambient', note: 'Each box feeds about 2 people for a day.' },
    { id: 'fruit-bags', category: 'produce', name: 'Fruit bags', portions: 15, dietary: ['vegan', 'halal', 'kosher', 'gluten-free', 'dairy-free', 'nut-free'], allergens: [], pickupFrom: '20:00', pickupUntil: '21:15', useByDays: 2, storage: 'ambient' },
    { id: 'yoghurt-pots', category: 'dairy', name: 'Natural yoghurt pots', portions: 20, dietary: ['vegetarian', 'halal', 'gluten-free', 'nut-free'], allergens: ['milk'], pickupFrom: '20:00', pickupUntil: '21:15', useByDays: 1, storage: 'chilled' },
  ],
};
