// Lantern Café, Marrow Point (fictional demo shop).
export const SHOP = {
  id: 'lantern_cafe', network: 'lantern_cafe', name: 'Lantern Café', emoji: '🍲',
  tagline: 'Soups, stews and big salads by the harbour steps.',
  address: '3 Harbour Steps, Marrow Point', lat: 50.1528, lon: -5.0662, phone: '01326 555 033',
  hours: [['Mon–Sat', '08:00–20:00'], ['Sun', '09:00–16:00']],
  theme: { primary: '#1f5f5b', accent: '#e0a33a', bg: '#f4f8f6' },
  about: 'Everything is cooked here from scratch. Our halal chicken comes from a certified supplier. Unsold food is chilled straight away and shared through Second Helping.',
  menu: [['Red lentil soup', '£5.50'], ['Chicken & chickpea stew', '£8.90'], ['Roasted veg salad box', '£7.20'], ['Falafel wrap', '£6.80']],
  surplus: [
    { id: 'lentil-soup', category: 'meal', name: 'Red lentil soup (litre tubs)', portions: 16, dietary: ['vegan', 'halal', 'gluten-free', 'dairy-free', 'nut-free'], allergens: ['celery'], pickupFrom: '19:00', pickupUntil: '20:30', useByDays: 2, storage: 'chilled', note: '1 portion = 400 ml.' },
    { id: 'chicken-stew', category: 'meal', name: 'Halal chicken & chickpea stew', portions: 11, dietary: ['halal', 'gluten-free', 'dairy-free', 'nut-free'], allergens: ['celery', 'mustard'], pickupFrom: '19:00', pickupUntil: '20:30', useByDays: 1, storage: 'chilled' },
    { id: 'veg-salad-boxes', category: 'meal', name: 'Roasted veg salad boxes', portions: 7, dietary: ['vegetarian', 'halal', 'gluten-free', 'nut-free'], allergens: ['milk', 'sesame'], pickupFrom: '19:00', pickupUntil: '20:30', useByDays: 0, storage: 'chilled', note: 'Contains feta.' },
    { id: 'falafel-wraps', category: 'meal', name: 'Falafel wraps', portions: 9, dietary: ['vegan', 'halal', 'dairy-free'], allergens: ['cereals-gluten', 'sesame'], pickupFrom: '19:00', pickupUntil: '20:30', useByDays: 0, storage: 'chilled' },
  ],
};
