// Crumb & Kettle Bakery, Marrow Point (fictional demo shop).
export const SHOP = {
  id: 'crumb_and_kettle', network: 'crumb_and_kettle', name: 'Crumb & Kettle Bakery', emoji: '🥖',
  tagline: 'Sourdough, pasties and buns, baked on Quay Street since 2009.',
  address: '14 Quay Street, Marrow Point', lat: 50.1545, lon: -5.0700, phone: '01326 555 014',
  hours: [['Mon–Fri', '07:00–18:30'], ['Sat', '08:00–17:00'], ['Sun', 'closed']],
  theme: { primary: '#8a4b14', accent: '#c47a2c', bg: '#fbf6ef' },
  about: 'We bake every morning and never sell yesterday\'s bread. Whatever is left at closing goes to Second Helping partners: food banks, shelters and the community fridge.',
  menu: [['Sourdough loaf', '£4.20'], ['Vegetable pasty', '£3.80'], ['Cornish pasty', '£4.10'], ['Cinnamon bun', '£2.60'], ['Seeded rye', '£4.50']],
  surplus: [
    { id: 'sourdough-loaves', category: 'bakery', name: 'Sourdough loaves', portions: 9, dietary: ['vegan', 'halal', 'dairy-free', 'nut-free'], allergens: ['cereals-gluten'], pickupFrom: '18:30', pickupUntil: '19:30', useByDays: 1, storage: 'ambient', note: 'Whole loaves, about 8 slices each.' },
    { id: 'vegetable-pasties', category: 'meal', name: 'Vegetable pasties', portions: 14, dietary: ['vegetarian', 'halal', 'nut-free'], allergens: ['cereals-gluten', 'milk', 'eggs'], pickupFrom: '18:30', pickupUntil: '19:30', useByDays: 0, storage: 'ambient', note: 'Reheat to 75°C.' },
    { id: 'cornish-pasties', category: 'meal', name: 'Cornish pasties (beef)', portions: 6, dietary: ['nut-free'], allergens: ['cereals-gluten', 'milk', 'eggs'], pickupFrom: '18:30', pickupUntil: '19:30', useByDays: 0, storage: 'ambient' },
    { id: 'cinnamon-buns', category: 'snack', name: 'Cinnamon buns', portions: 18, dietary: ['vegetarian'], allergens: ['cereals-gluten', 'milk', 'eggs', 'soya'], pickupFrom: '18:30', pickupUntil: '19:30', useByDays: 1, storage: 'ambient' },
  ],
};
