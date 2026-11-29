// The "need" argument shared by list_surplus on the page and on the bridge (one definition, so they stay identical).
import { DIETARY, ALLERGENS, CATEGORIES } from '../kit/surplus.js';
export const NEED_PROPERTIES = {
  categories: { type: 'array', maxItems: 5, items: { type: 'string', enum: CATEGORIES }, description: 'Kinds of food wanted (meal, bakery, produce, dairy, snack). Leave out for any.' },
  dietary: { type: 'array', maxItems: 7, items: { type: 'string', enum: DIETARY }, description: 'Dietary needs every item must meet, from the request. Leave out for none.' },
  avoidAllergens: { type: 'array', maxItems: 14, items: { type: 'string', enum: ALLERGENS }, description: 'Allergens to avoid (UK/EU allergen names). Leave out for none.' },
  pickupBy: { type: 'string', minLength: 5, maxLength: 5, description: 'Latest time the collector can start a pickup, HH:MM 24-hour, Marrow Point time. Leave out if not given.' },
};
