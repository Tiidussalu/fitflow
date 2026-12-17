import type { Food } from './types';

/**
 * Typical nutrition values for common foods (approximate, rounded; based on common
 * food-composition tables). Actual products vary — check your labels and edit as needed.
 */
export const COMMON_FOODS: Food[] = [
  { name: 'Chicken breast, cooked', serving: '100 g', calories: 165, protein: 31, carbs: 0, fat: 3.6 },
  { name: 'Salmon, cooked', serving: '100 g', calories: 206, protein: 22, carbs: 0, fat: 12 },
  { name: 'Lean beef mince 5%, cooked', serving: '100 g', calories: 170, protein: 26, carbs: 0, fat: 7 },
  { name: 'Tuna, canned in water', serving: '100 g', calories: 116, protein: 26, carbs: 0, fat: 1 },
  { name: 'Egg, large', serving: '1 egg', calories: 72, protein: 6.3, carbs: 0.4, fat: 4.8 },
  { name: 'Egg whites', serving: '100 g', calories: 52, protein: 11, carbs: 0.7, fat: 0.2 },
  { name: 'Greek yogurt 0%', serving: '170 g', calories: 100, protein: 17, carbs: 6, fat: 0.7 },
  { name: 'Cottage cheese', serving: '100 g', calories: 98, protein: 11, carbs: 3.4, fat: 4.3 },
  { name: 'Whey protein', serving: '30 g scoop', calories: 120, protein: 24, carbs: 3, fat: 1.5 },
  { name: 'Milk, semi-skimmed', serving: '250 ml', calories: 122, protein: 8.5, carbs: 12, fat: 4.5 },
  { name: 'Tofu, firm', serving: '100 g', calories: 144, protein: 15, carbs: 3, fat: 8.7 },
  { name: 'Lentils, cooked', serving: '100 g', calories: 116, protein: 9, carbs: 20, fat: 0.4 },
  { name: 'White rice, cooked', serving: '100 g', calories: 130, protein: 2.7, carbs: 28, fat: 0.3 },
  { name: 'Brown rice, cooked', serving: '100 g', calories: 123, protein: 2.7, carbs: 26, fat: 1 },
  { name: 'Pasta, cooked', serving: '100 g', calories: 158, protein: 5.8, carbs: 31, fat: 0.9 },
  { name: 'Oats, dry', serving: '50 g', calories: 190, protein: 6.5, carbs: 33, fat: 3.5 },
  { name: 'Wholegrain bread', serving: '1 slice (40 g)', calories: 100, protein: 4.5, carbs: 17, fat: 1.3 },
  { name: 'Potato, boiled', serving: '100 g', calories: 87, protein: 1.9, carbs: 20, fat: 0.1 },
  { name: 'Sweet potato, baked', serving: '100 g', calories: 90, protein: 2, carbs: 21, fat: 0.2 },
  { name: 'Banana', serving: '1 medium', calories: 105, protein: 1.3, carbs: 27, fat: 0.4 },
  { name: 'Apple', serving: '1 medium', calories: 95, protein: 0.5, carbs: 25, fat: 0.3 },
  { name: 'Blueberries', serving: '100 g', calories: 57, protein: 0.7, carbs: 14, fat: 0.3 },
  { name: 'Broccoli', serving: '100 g', calories: 35, protein: 2.4, carbs: 7, fat: 0.4 },
  { name: 'Mixed salad', serving: '100 g', calories: 20, protein: 1.5, carbs: 3, fat: 0.2 },
  { name: 'Avocado', serving: '½ fruit', calories: 120, protein: 1.5, carbs: 6, fat: 11 },
  { name: 'Olive oil', serving: '1 tbsp', calories: 119, protein: 0, carbs: 0, fat: 13.5 },
  { name: 'Peanut butter', serving: '1 tbsp (16 g)', calories: 95, protein: 3.5, carbs: 3, fat: 8 },
  { name: 'Almonds', serving: '30 g', calories: 174, protein: 6.3, carbs: 6, fat: 15 },
  { name: 'Cheddar cheese', serving: '30 g', calories: 121, protein: 7.5, carbs: 0.4, fat: 10 },
  { name: 'Dark chocolate 70%', serving: '20 g', calories: 120, protein: 1.6, carbs: 9, fat: 8.5 },
];
