// Built-in USDA-referenced whole-food & staple nutrition database
// All nutritional values are per 100g:
// cal: kcal, pro: g, carb: g, fat: g, fiber: g, sodium: mg, sugar: g
// servings: optional common household measures converted to grams

window.BUILTIN_FOODS = [
  // ==================== PROTEINS & MEAT ====================
  {
    id: "usda-chicken-breast-raw",
    name: "Chicken Breast, Skinless, Raw",
    category: "Proteins",
    cal: 120, pro: 22.5, carb: 0, fat: 2.6, fiber: 0, sodium: 45, sugar: 0,
    servings: [{ label: "1 medium breast", grams: 174 }]
  },
  {
    id: "usda-chicken-breast-cooked",
    name: "Chicken Breast, Skinless, Cooked (Grilled/Baked)",
    category: "Proteins",
    cal: 165, pro: 31.0, carb: 0, fat: 3.6, fiber: 0, sodium: 74, sugar: 0,
    servings: [{ label: "1 cooked breast", grams: 140 }]
  },
  {
    id: "usda-chicken-thigh-raw",
    name: "Chicken Thigh, Boneless Skinless, Raw",
    category: "Proteins",
    cal: 121, pro: 19.7, carb: 0, fat: 4.1, fiber: 0, sodium: 86, sugar: 0,
    servings: [{ label: "1 thigh (raw)", grams: 115 }]
  },
  {
    id: "usda-chicken-thigh-cooked",
    name: "Chicken Thigh, Boneless Skinless, Cooked",
    category: "Proteins",
    cal: 179, pro: 24.8, carb: 0, fat: 8.2, fiber: 0, sodium: 95, sugar: 0,
    servings: [{ label: "1 cooked thigh", grams: 85 }]
  },
  {
    id: "usda-turkey-breast-raw",
    name: "Ground Turkey, 93% Lean / 7% Fat, Raw",
    category: "Proteins",
    cal: 150, pro: 19.7, carb: 0, fat: 7.7, fiber: 0, sodium: 70, sugar: 0,
    servings: [{ label: "4 oz portion", grams: 113 }]
  },
  {
    id: "usda-turkey-breast-cooked",
    name: "Ground Turkey, 93% Lean / 7% Fat, Cooked",
    category: "Proteins",
    cal: 203, pro: 27.1, carb: 0, fat: 9.8, fiber: 0, sodium: 98, sugar: 0,
    servings: [{ label: "1 cup crumbled", grams: 140 }]
  },
  {
    id: "usda-turkey-deli",
    name: "Turkey Breast, Deli Sliced",
    category: "Proteins",
    cal: 104, pro: 18.2, carb: 3.5, fat: 1.7, fiber: 0, sodium: 810, sugar: 1.5,
    servings: [{ label: "1 slice", grams: 28 }, { label: "2 slices", grams: 56 }]
  },
  {
    id: "usda-beef-93-7-raw",
    name: "Ground Beef, 93% Lean / 7% Fat, Raw",
    category: "Proteins",
    cal: 152, pro: 20.9, carb: 0, fat: 7.0, fiber: 0, sodium: 66, sugar: 0,
    servings: [{ label: "4 oz patty (raw)", grams: 113 }]
  },
  {
    id: "usda-beef-93-7-cooked",
    name: "Ground Beef, 93% Lean / 7% Fat, Cooked",
    category: "Proteins",
    cal: 209, pro: 26.1, carb: 0, fat: 10.8, fiber: 0, sodium: 79, sugar: 0,
    servings: [{ label: "1 cooked patty", grams: 85 }]
  },
  {
    id: "usda-beef-85-15-raw",
    name: "Ground Beef, 85% Lean / 15% Fat, Raw",
    category: "Proteins",
    cal: 215, pro: 18.6, carb: 0, fat: 15.0, fiber: 0, sodium: 66, sugar: 0,
    servings: [{ label: "4 oz patty (raw)", grams: 113 }]
  },
  {
    id: "usda-beef-85-15-cooked",
    name: "Ground Beef, 85% Lean / 15% Fat, Cooked",
    category: "Proteins",
    cal: 250, pro: 25.9, carb: 0, fat: 15.4, fiber: 0, sodium: 72, sugar: 0,
    servings: [{ label: "1 cooked patty", grams: 85 }]
  },
  {
    id: "usda-sirloin-cooked",
    name: "Beef Top Sirloin Steak, Lean, Cooked",
    category: "Proteins",
    cal: 183, pro: 29.4, carb: 0, fat: 6.4, fiber: 0, sodium: 60, sugar: 0,
    servings: [{ label: "6 oz steak", grams: 170 }]
  },
  {
    id: "usda-ribeye-cooked",
    name: "Beef Ribeye Steak, Cooked",
    category: "Proteins",
    cal: 291, pro: 24.4, carb: 0, fat: 20.8, fiber: 0, sodium: 54, sugar: 0,
    servings: [{ label: "6 oz steak", grams: 170 }]
  },
  {
    id: "usda-pork-tenderloin-cooked",
    name: "Pork Tenderloin, Lean, Cooked",
    category: "Proteins",
    cal: 143, pro: 26.2, carb: 0, fat: 3.5, fiber: 0, sodium: 57, sugar: 0,
    servings: [{ label: "4 oz portion", grams: 113 }]
  },
  {
    id: "usda-bacon-cooked",
    name: "Pork Bacon, Pan-Fried",
    category: "Proteins",
    cal: 468, pro: 33.9, carb: 1.3, fat: 35.1, fiber: 0, sodium: 1684, sugar: 0,
    servings: [{ label: "1 slice cooked", grams: 8 }, { label: "2 slices cooked", grams: 16 }]
  },
  {
    id: "usda-salmon-raw",
    name: "Salmon, Atlantic, Raw",
    category: "Proteins",
    cal: 208, pro: 20.4, carb: 0, fat: 13.4, fiber: 0, sodium: 59, sugar: 0,
    servings: [{ label: "1 fillet (6 oz)", grams: 170 }]
  },
  {
    id: "usda-salmon-cooked",
    name: "Salmon, Atlantic, Cooked (Baked/Grilled)",
    category: "Proteins",
    cal: 206, pro: 22.1, carb: 0, fat: 12.4, fiber: 0, sodium: 61, sugar: 0,
    servings: [{ label: "1 cooked fillet", grams: 154 }]
  },
  {
    id: "usda-tuna-canned-water",
    name: "Tuna, Light, Canned in Water (Drained)",
    category: "Proteins",
    cal: 86, pro: 19.4, carb: 0, fat: 0.8, fiber: 0, sodium: 247, sugar: 0,
    servings: [{ label: "1 drained can (5 oz)", grams: 112 }]
  },
  {
    id: "usda-cod-cooked",
    name: "Cod, Atlantic, Cooked",
    category: "Proteins",
    cal: 105, pro: 22.8, carb: 0, fat: 0.9, fiber: 0, sodium: 78, sugar: 0,
    servings: [{ label: "1 fillet", grams: 150 }]
  },
  {
    id: "usda-tilapia-cooked",
    name: "Tilapia, Cooked",
    category: "Proteins",
    cal: 128, pro: 26.2, carb: 0, fat: 2.7, fiber: 0, sodium: 56, sugar: 0,
    servings: [{ label: "1 fillet", grams: 115 }]
  },
  {
    id: "usda-shrimp-cooked",
    name: "Shrimp, Cooked (Boiled/Steamed)",
    category: "Proteins",
    cal: 99, pro: 24.0, carb: 0.2, fat: 0.3, fiber: 0, sodium: 111, sugar: 0,
    servings: [{ label: "10 large shrimp", grams: 85 }]
  },
  {
    id: "usda-egg-whole",
    name: "Egg, Whole, Raw or Boiled",
    category: "Proteins",
    cal: 143, pro: 12.6, carb: 0.7, fat: 9.5, fiber: 0, sodium: 142, sugar: 0.4,
    servings: [{ label: "1 large egg", grams: 50 }, { label: "2 large eggs", grams: 100 }]
  },
  {
    id: "usda-egg-whites",
    name: "Egg Whites, Liquid or Fresh",
    category: "Proteins",
    cal: 52, pro: 10.9, carb: 0.7, fat: 0.2, fiber: 0, sodium: 166, sugar: 0.7,
    servings: [{ label: "1 large egg white", grams: 33 }, { label: "3 tbsp (liquid)", grams: 46 }]
  },
  {
    id: "usda-tofu-firm",
    name: "Tofu, Extra Firm",
    category: "Proteins",
    cal: 83, pro: 10.0, carb: 1.2, fat: 4.5, fiber: 0.9, sodium: 12, sugar: 0.5,
    servings: [{ label: "3 oz portion", grams: 85 }, { label: "1/2 block", grams: 200 }]
  },
  {
    id: "usda-tempeh",
    name: "Tempeh, Plain",
    category: "Proteins",
    cal: 192, pro: 20.3, carb: 7.6, fat: 10.8, fiber: 4.0, sodium: 9, sugar: 0,
    servings: [{ label: "3 oz portion", grams: 85 }]
  },
  {
    id: "usda-whey-protein",
    name: "Whey Protein Isolate Powder",
    category: "Proteins",
    cal: 375, pro: 81.3, carb: 6.3, fat: 3.1, fiber: 0, sodium: 250, sugar: 3.1,
    servings: [{ label: "1 scoop", grams: 32 }]
  },
  {
    id: "usda-casein-protein",
    name: "Casein Protein Powder",
    category: "Proteins",
    cal: 364, pro: 72.7, carb: 9.1, fat: 3.0, fiber: 3.0, sodium: 390, sugar: 3.0,
    servings: [{ label: "1 scoop", grams: 33 }]
  },
  {
    id: "usda-greek-yogurt-0",
    name: "Greek Yogurt, Plain, Nonfat (0%)",
    category: "Proteins",
    cal: 59, pro: 10.2, carb: 3.6, fat: 0.4, fiber: 0, sodium: 36, sugar: 3.2,
    servings: [{ label: "3/4 cup", grams: 170 }, { label: "1 cup", grams: 227 }]
  },
  {
    id: "usda-greek-yogurt-2",
    name: "Greek Yogurt, Plain, Lowfat (2%)",
    category: "Proteins",
    cal: 73, pro: 9.9, carb: 3.9, fat: 1.9, fiber: 0, sodium: 34, sugar: 3.5,
    servings: [{ label: "3/4 cup", grams: 170 }, { label: "1 cup", grams: 227 }]
  },
  {
    id: "usda-greek-yogurt-whole",
    name: "Greek Yogurt, Plain, Whole Milk (5%)",
    category: "Proteins",
    cal: 97, pro: 9.0, carb: 4.0, fat: 5.0, fiber: 0, sodium: 35, sugar: 4.0,
    servings: [{ label: "3/4 cup", grams: 170 }]
  },
  {
    id: "usda-cottage-cheese-2",
    name: "Cottage Cheese, Lowfat (2%)",
    category: "Proteins",
    cal: 81, pro: 10.4, carb: 4.8, fat: 2.3, fiber: 0, sodium: 321, sugar: 4.0,
    servings: [{ label: "1/2 cup", grams: 113 }, { label: "1 cup", grams: 226 }]
  },
  {
    id: "usda-beef-jerky",
    name: "Beef Jerky, Original",
    category: "Proteins",
    cal: 410, pro: 33.2, carb: 11.0, fat: 25.6, fiber: 1.8, sodium: 1800, sugar: 9.0,
    servings: [{ label: "1 oz serving", grams: 28 }]
  },

  // ==================== GRAINS, STARCHES & BREADS ====================
  {
    id: "usda-white-rice-dry",
    name: "White Rice, Long-Grain, Dry (Uncooked)",
    category: "Grains & Starches",
    cal: 365, pro: 7.1, carb: 80.0, fat: 0.7, fiber: 1.3, sodium: 5, sugar: 0.1,
    servings: [{ label: "1/4 cup dry", grams: 45 }, { label: "1/2 cup dry", grams: 90 }]
  },
  {
    id: "usda-white-rice-cooked",
    name: "White Rice, Long-Grain, Cooked",
    category: "Grains & Starches",
    cal: 130, pro: 2.7, carb: 28.2, fat: 0.3, fiber: 0.4, sodium: 1, sugar: 0.1,
    servings: [{ label: "1 cup cooked", grams: 158 }]
  },
  {
    id: "usda-jasmine-rice-cooked",
    name: "Jasmine Rice, Cooked",
    category: "Grains & Starches",
    cal: 129, pro: 2.6, carb: 28.1, fat: 0.3, fiber: 0.4, sodium: 1, sugar: 0.1,
    servings: [{ label: "1 cup cooked", grams: 158 }]
  },
  {
    id: "usda-brown-rice-dry",
    name: "Brown Rice, Long-Grain, Dry (Uncooked)",
    category: "Grains & Starches",
    cal: 367, pro: 7.5, carb: 76.2, fat: 3.2, fiber: 3.6, sodium: 4, sugar: 0.7,
    servings: [{ label: "1/4 cup dry", grams: 45 }]
  },
  {
    id: "usda-brown-rice-cooked",
    name: "Brown Rice, Long-Grain, Cooked",
    category: "Grains & Starches",
    cal: 123, pro: 2.7, carb: 25.6, fat: 1.0, fiber: 1.6, sodium: 4, sugar: 0.2,
    servings: [{ label: "1 cup cooked", grams: 195 }]
  },
  {
    id: "usda-rolled-oats-dry",
    name: "Oats, Rolled / Old-Fashioned, Dry",
    category: "Grains & Starches",
    cal: 379, pro: 13.2, carb: 67.7, fat: 6.5, fiber: 10.1, sodium: 6, sugar: 1.0,
    servings: [{ label: "1/2 cup dry", grams: 40 }, { label: "1 cup dry", grams: 80 }]
  },
  {
    id: "usda-cream-of-rice-dry",
    name: "Cream of Rice, Dry",
    category: "Grains & Starches",
    cal: 370, pro: 6.7, carb: 82.2, fat: 0.5, fiber: 1.1, sodium: 0, sugar: 0,
    servings: [{ label: "1/4 cup dry", grams: 45 }]
  },
  {
    id: "usda-quinoa-dry",
    name: "Quinoa, Dry (Uncooked)",
    category: "Grains & Starches",
    cal: 368, pro: 14.1, carb: 64.2, fat: 6.1, fiber: 7.0, sodium: 5, sugar: 0,
    servings: [{ label: "1/4 cup dry", grams: 43 }]
  },
  {
    id: "usda-quinoa-cooked",
    name: "Quinoa, Cooked",
    category: "Grains & Starches",
    cal: 120, pro: 4.4, carb: 21.3, fat: 1.9, fiber: 2.8, sodium: 7, sugar: 0.9,
    servings: [{ label: "1 cup cooked", grams: 185 }]
  },
  {
    id: "usda-pasta-dry",
    name: "Pasta, Dry (Uncooked)",
    category: "Grains & Starches",
    cal: 371, pro: 13.0, carb: 74.7, fat: 1.5, fiber: 3.2, sodium: 6, sugar: 2.7,
    servings: [{ label: "2 oz dry serving", grams: 56 }]
  },
  {
    id: "usda-pasta-cooked",
    name: "Pasta, Cooked (Al Dente)",
    category: "Grains & Starches",
    cal: 158, pro: 5.8, carb: 30.9, fat: 0.9, fiber: 1.8, sodium: 1, sugar: 0.6,
    servings: [{ label: "1 cup cooked", grams: 140 }]
  },
  {
    id: "usda-potato-russet-raw",
    name: "Potato, Russet, Flesh & Skin, Raw",
    category: "Grains & Starches",
    cal: 79, pro: 2.1, carb: 18.1, fat: 0.1, fiber: 1.3, sodium: 5, sugar: 0.6,
    servings: [{ label: "1 medium potato", grams: 213 }]
  },
  {
    id: "usda-potato-russet-baked",
    name: "Potato, Russet, Baked (With Skin)",
    category: "Grains & Starches",
    cal: 97, pro: 2.6, carb: 21.4, fat: 0.1, fiber: 2.3, sodium: 10, sugar: 1.1,
    servings: [{ label: "1 medium baked", grams: 173 }]
  },
  {
    id: "usda-sweet-potato-raw",
    name: "Sweet Potato, Raw",
    category: "Grains & Starches",
    cal: 86, pro: 1.6, carb: 20.1, fat: 0.1, fiber: 3.0, sodium: 55, sugar: 4.2,
    servings: [{ label: "1 medium (raw)", grams: 130 }]
  },
  {
    id: "usda-sweet-potato-baked",
    name: "Sweet Potato, Baked (In Skin)",
    category: "Grains & Starches",
    cal: 90, pro: 2.0, carb: 20.7, fat: 0.2, fiber: 3.3, sodium: 36, sugar: 6.5,
    servings: [{ label: "1 medium baked", grams: 114 }]
  },
  {
    id: "usda-bread-sourdough",
    name: "Bread, Sourdough",
    category: "Grains & Starches",
    cal: 272, pro: 10.8, carb: 51.9, fat: 2.4, fiber: 2.2, sodium: 602, sugar: 2.5,
    servings: [{ label: "1 medium slice", grams: 45 }, { label: "1 thick slice", grams: 64 }]
  },
  {
    id: "usda-bread-whole-wheat",
    name: "Bread, 100% Whole Wheat",
    category: "Grains & Starches",
    cal: 252, pro: 12.5, carb: 42.7, fat: 3.5, fiber: 6.0, sodium: 455, sugar: 4.3,
    servings: [{ label: "1 slice", grams: 32 }, { label: "2 slices", grams: 64 }]
  },
  {
    id: "usda-bread-white",
    name: "Bread, White Sandwich",
    category: "Grains & Starches",
    cal: 266, pro: 8.9, carb: 49.4, fat: 3.3, fiber: 2.7, sodium: 490, sugar: 5.7,
    servings: [{ label: "1 slice", grams: 28 }]
  },
  {
    id: "usda-bagel-plain",
    name: "Bagel, Plain",
    category: "Grains & Starches",
    cal: 257, pro: 10.0, carb: 50.5, fat: 1.6, fiber: 2.3, sodium: 430, sugar: 5.1,
    servings: [{ label: "1 medium bagel", grams: 98 }]
  },
  {
    id: "usda-english-muffin",
    name: "English Muffin, Plain",
    category: "Grains & Starches",
    cal: 227, pro: 8.7, carb: 44.2, fat: 1.7, fiber: 3.4, sodium: 418, sugar: 3.3,
    servings: [{ label: "1 muffin", grams: 57 }]
  },
  {
    id: "usda-tortilla-flour",
    name: "Tortilla, Flour (Burrito/Taco)",
    category: "Grains & Starches",
    cal: 306, pro: 8.2, carb: 51.2, fat: 7.7, fiber: 2.6, sodium: 688, sugar: 2.4,
    servings: [{ label: "1 medium (8 in)", grams: 45 }, { label: "1 large (10 in)", grams: 65 }]
  },
  {
    id: "usda-tortilla-corn",
    name: "Tortilla, Corn",
    category: "Grains & Starches",
    cal: 218, pro: 5.7, carb: 44.6, fat: 2.9, fiber: 6.3, sodium: 45, sugar: 0.9,
    servings: [{ label: "1 tortilla (6 in)", grams: 24 }]
  },
  {
    id: "usda-rice-cakes",
    name: "Rice Cakes, Plain, Lightly Salted",
    category: "Grains & Starches",
    cal: 387, pro: 8.2, carb: 81.5, fat: 2.8, fiber: 4.2, sodium: 326, sugar: 0.9,
    servings: [{ label: "1 cake", grams: 9 }, { label: "2 cakes", grams: 18 }]
  },
  {
    id: "usda-granola",
    name: "Granola, Rolled Oats & Honey",
    category: "Grains & Starches",
    cal: 471, pro: 10.2, carb: 64.4, fat: 20.1, fiber: 6.9, sodium: 145, sugar: 19.8,
    servings: [{ label: "1/3 cup", grams: 35 }, { label: "1/2 cup", grams: 55 }]
  },
  {
    id: "usda-popcorn-airpopped",
    name: "Popcorn, Air-Popped, Plain",
    category: "Grains & Starches",
    cal: 387, pro: 12.9, carb: 77.8, fat: 4.5, fiber: 14.5, sodium: 8, sugar: 0.9,
    servings: [{ label: "3 cups popped", grams: 24 }]
  },

  // ==================== FRUITS ====================
  {
    id: "usda-banana",
    name: "Banana, Raw (Peeled)",
    category: "Fruits",
    cal: 89, pro: 1.1, carb: 22.8, fat: 0.3, fiber: 2.6, sodium: 1, sugar: 12.2,
    servings: [{ label: "1 medium banana", grams: 118 }, { label: "1 large banana", grams: 136 }]
  },
  {
    id: "usda-apple",
    name: "Apple, Raw (With Skin)",
    category: "Fruits",
    cal: 52, pro: 0.3, carb: 13.8, fat: 0.2, fiber: 2.4, sodium: 1, sugar: 10.4,
    servings: [{ label: "1 medium apple", grams: 182 }]
  },
  {
    id: "usda-blueberries",
    name: "Blueberries, Raw or Frozen",
    category: "Fruits",
    cal: 57, pro: 0.7, carb: 14.5, fat: 0.3, fiber: 2.4, sodium: 1, sugar: 10.0,
    servings: [{ label: "1 cup", grams: 148 }]
  },
  {
    id: "usda-strawberries",
    name: "Strawberries, Raw or Frozen",
    category: "Fruits",
    cal: 32, pro: 0.7, carb: 7.7, fat: 0.3, fiber: 2.0, sodium: 1, sugar: 4.9,
    servings: [{ label: "1 cup halved", grams: 152 }]
  },
  {
    id: "usda-raspberries",
    name: "Raspberries, Raw",
    category: "Fruits",
    cal: 52, pro: 1.2, carb: 11.9, fat: 0.7, fiber: 6.5, sodium: 1, sugar: 4.4,
    servings: [{ label: "1 cup", grams: 123 }]
  },
  {
    id: "usda-blackberries",
    name: "Blackberries, Raw",
    category: "Fruits",
    cal: 43, pro: 1.4, carb: 9.6, fat: 0.5, fiber: 5.3, sodium: 1, sugar: 4.9,
    servings: [{ label: "1 cup", grams: 144 }]
  },
  {
    id: "usda-avocado",
    name: "Avocado, Hass, Raw (Flesh)",
    category: "Fruits",
    cal: 160, pro: 2.0, carb: 8.5, fat: 14.7, fiber: 6.7, sodium: 7, sugar: 0.7,
    servings: [{ label: "1/2 medium avocado", grams: 75 }, { label: "1 medium avocado", grams: 150 }]
  },
  {
    id: "usda-orange",
    name: "Orange, Navel, Raw (Peeled)",
    category: "Fruits",
    cal: 49, pro: 0.9, carb: 12.5, fat: 0.2, fiber: 2.2, sodium: 1, sugar: 8.5,
    servings: [{ label: "1 medium orange", grams: 140 }]
  },
  {
    id: "usda-grapes",
    name: "Grapes, Red or Green, Raw",
    category: "Fruits",
    cal: 69, pro: 0.7, carb: 18.1, fat: 0.2, fiber: 0.9, sodium: 2, sugar: 15.5,
    servings: [{ label: "1 cup", grams: 151 }]
  },
  {
    id: "usda-mango",
    name: "Mango, Raw (Flesh)",
    category: "Fruits",
    cal: 60, pro: 0.8, carb: 15.0, fat: 0.4, fiber: 1.6, sodium: 1, sugar: 13.7,
    servings: [{ label: "1 cup chunks", grams: 165 }]
  },
  {
    id: "usda-pineapple",
    name: "Pineapple, Raw (Chunks)",
    category: "Fruits",
    cal: 50, pro: 0.5, carb: 13.1, fat: 0.1, fiber: 1.4, sodium: 1, sugar: 9.9,
    servings: [{ label: "1 cup chunks", grams: 165 }]
  },
  {
    id: "usda-watermelon",
    name: "Watermelon, Raw",
    category: "Fruits",
    cal: 30, pro: 0.6, carb: 7.6, fat: 0.2, fiber: 0.4, sodium: 1, sugar: 6.2,
    servings: [{ label: "1 cup diced", grams: 152 }]
  },
  {
    id: "usda-kiwi",
    name: "Kiwifruit, Green, Raw (Peeled)",
    category: "Fruits",
    cal: 61, pro: 1.1, carb: 14.7, fat: 0.5, fiber: 3.0, sodium: 3, sugar: 9.0,
    servings: [{ label: "1 medium kiwi", grams: 75 }]
  },
  {
    id: "usda-dates-medjool",
    name: "Dates, Medjool, Pitted",
    category: "Fruits",
    cal: 277, pro: 1.8, carb: 75.0, fat: 0.2, fiber: 6.7, sodium: 1, sugar: 66.5,
    servings: [{ label: "1 Medjool date", grams: 24 }]
  },
  {
    id: "usda-raisins",
    name: "Raisins, Seedless",
    category: "Fruits",
    cal: 299, pro: 3.1, carb: 79.2, fat: 0.5, fiber: 3.7, sodium: 11, sugar: 59.2,
    servings: [{ label: "1/4 cup", grams: 40 }]
  },

  // ==================== VEGETABLES ====================
  {
    id: "usda-broccoli-raw",
    name: "Broccoli, Raw",
    category: "Vegetables",
    cal: 34, pro: 2.8, carb: 6.6, fat: 0.4, fiber: 2.6, sodium: 33, sugar: 1.7,
    servings: [{ label: "1 cup chopped", grams: 91 }]
  },
  {
    id: "usda-broccoli-cooked",
    name: "Broccoli, Steamed / Boiled",
    category: "Vegetables",
    cal: 35, pro: 2.4, carb: 7.2, fat: 0.4, fiber: 3.3, sodium: 41, sugar: 1.4,
    servings: [{ label: "1 cup cooked", grams: 156 }]
  },
  {
    id: "usda-spinach-raw",
    name: "Spinach, Baby / Raw",
    category: "Vegetables",
    cal: 23, pro: 2.9, carb: 3.6, fat: 0.4, fiber: 2.2, sodium: 79, sugar: 0.4,
    servings: [{ label: "1 cup raw", grams: 30 }, { label: "2 cups raw", grams: 60 }]
  },
  {
    id: "usda-romaine",
    name: "Romaine Lettuce, Raw",
    category: "Vegetables",
    cal: 17, pro: 1.2, carb: 3.3, fat: 0.3, fiber: 2.1, sodium: 8, sugar: 1.2,
    servings: [{ label: "1 cup shredded", grams: 47 }]
  },
  {
    id: "usda-spring-mix",
    name: "Mixed Salad Greens / Spring Mix",
    category: "Vegetables",
    cal: 20, pro: 2.0, carb: 3.5, fat: 0.3, fiber: 2.0, sodium: 35, sugar: 0.8,
    servings: [{ label: "2 cups", grams: 60 }]
  },
  {
    id: "usda-asparagus",
    name: "Asparagus, Raw",
    category: "Vegetables",
    cal: 20, pro: 2.2, carb: 3.9, fat: 0.1, fiber: 2.1, sodium: 2, sugar: 1.9,
    servings: [{ label: "6 medium spears", grams: 96 }]
  },
  {
    id: "usda-green-beans",
    name: "Green Beans, Raw or Steamed",
    category: "Vegetables",
    cal: 31, pro: 1.8, carb: 7.0, fat: 0.2, fiber: 2.7, sodium: 6, sugar: 3.3,
    servings: [{ label: "1 cup", grams: 110 }]
  },
  {
    id: "usda-carrots",
    name: "Carrots, Raw",
    category: "Vegetables",
    cal: 41, pro: 0.9, carb: 9.6, fat: 0.2, fiber: 2.8, sodium: 69, sugar: 4.7,
    servings: [{ label: "1 medium carrot", grams: 61 }, { label: "10 baby carrots", grams: 85 }]
  },
  {
    id: "usda-bell-pepper-red",
    name: "Bell Pepper, Red, Raw",
    category: "Vegetables",
    cal: 31, pro: 1.0, carb: 6.0, fat: 0.3, fiber: 2.1, sodium: 4, sugar: 4.2,
    servings: [{ label: "1 medium pepper", grams: 119 }]
  },
  {
    id: "usda-onion",
    name: "Onion, Yellow or Red, Raw",
    category: "Vegetables",
    cal: 40, pro: 1.1, carb: 9.3, fat: 0.1, fiber: 1.7, sodium: 4, sugar: 4.2,
    servings: [{ label: "1/2 cup chopped", grams: 80 }, { label: "1 medium onion", grams: 110 }]
  },
  {
    id: "usda-tomato",
    name: "Tomato, Red, Raw",
    category: "Vegetables",
    cal: 18, pro: 0.9, carb: 3.9, fat: 0.2, fiber: 1.2, sodium: 5, sugar: 2.6,
    servings: [{ label: "1 medium tomato", grams: 123 }, { label: "1 cup cherry", grams: 149 }]
  },
  {
    id: "usda-cucumber",
    name: "Cucumber, Raw (With Peel)",
    category: "Vegetables",
    cal: 15, pro: 0.7, carb: 3.6, fat: 0.1, fiber: 0.5, sodium: 2, sugar: 1.7,
    servings: [{ label: "1 cup sliced", grams: 104 }]
  },
  {
    id: "usda-zucchini",
    name: "Zucchini, Raw",
    category: "Vegetables",
    cal: 17, pro: 1.2, carb: 3.1, fat: 0.3, fiber: 1.0, sodium: 8, sugar: 2.5,
    servings: [{ label: "1 medium zucchini", grams: 196 }]
  },
  {
    id: "usda-mushrooms",
    name: "Mushrooms, White / Cremini, Raw",
    category: "Vegetables",
    cal: 22, pro: 3.1, carb: 3.3, fat: 0.3, fiber: 1.0, sodium: 5, sugar: 2.0,
    servings: [{ label: "1 cup sliced", grams: 70 }]
  },
  {
    id: "usda-cauliflower",
    name: "Cauliflower, Raw or Riced",
    category: "Vegetables",
    cal: 25, pro: 1.9, carb: 5.0, fat: 0.3, fiber: 2.0, sodium: 30, sugar: 1.9,
    servings: [{ label: "1 cup florets", grams: 107 }]
  },
  {
    id: "usda-brussels-sprouts",
    name: "Brussels Sprouts, Raw",
    category: "Vegetables",
    cal: 43, pro: 3.4, carb: 9.0, fat: 0.3, fiber: 3.8, sodium: 25, sugar: 2.2,
    servings: [{ label: "1 cup", grams: 88 }]
  },
  {
    id: "usda-edamame",
    name: "Edamame, Shelled, Cooked",
    category: "Vegetables",
    cal: 121, pro: 11.9, carb: 8.9, fat: 5.2, fiber: 5.2, sodium: 6, sugar: 2.2,
    servings: [{ label: "1/2 cup shelled", grams: 78 }, { label: "1 cup shelled", grams: 155 }]
  },
  {
    id: "usda-corn-sweet",
    name: "Sweet Corn, Yellow, Cooked",
    category: "Vegetables",
    cal: 96, pro: 3.4, carb: 21.0, fat: 1.5, fiber: 2.4, sodium: 1, sugar: 4.5,
    servings: [{ label: "1/2 cup kernels", grams: 82 }]
  },
  {
    id: "usda-peas-green",
    name: "Green Peas, Cooked",
    category: "Vegetables",
    cal: 84, pro: 5.4, carb: 15.6, fat: 0.2, fiber: 5.5, sodium: 3, sugar: 5.9,
    servings: [{ label: "1/2 cup", grams: 80 }]
  },
  {
    id: "usda-celery",
    name: "Celery, Raw",
    category: "Vegetables",
    cal: 14, pro: 0.7, carb: 3.0, fat: 0.2, fiber: 1.6, sodium: 80, sugar: 1.3,
    servings: [{ label: "2 medium stalks", grams: 80 }]
  },

  // ==================== LEGUMES & BEANS ====================
  {
    id: "usda-black-beans-cooked",
    name: "Black Beans, Cooked / Canned (Drained & Rinsed)",
    category: "Legumes",
    cal: 132, pro: 8.9, carb: 23.7, fat: 0.5, fiber: 8.7, sodium: 130, sugar: 0.3,
    servings: [{ label: "1/2 cup", grams: 86 }, { label: "1 cup", grams: 172 }]
  },
  {
    id: "usda-chickpeas-cooked",
    name: "Chickpeas (Garbanzo Beans), Cooked / Canned (Drained)",
    category: "Legumes",
    cal: 164, pro: 8.9, carb: 27.4, fat: 2.6, fiber: 7.6, sodium: 120, sugar: 4.8,
    servings: [{ label: "1/2 cup", grams: 82 }, { label: "1 cup", grams: 164 }]
  },
  {
    id: "usda-lentils-cooked",
    name: "Lentils, Brown/Green, Cooked",
    category: "Legumes",
    cal: 116, pro: 9.0, carb: 20.1, fat: 0.4, fiber: 7.9, sodium: 2, sugar: 1.8,
    servings: [{ label: "1/2 cup cooked", grams: 99 }, { label: "1 cup cooked", grams: 198 }]
  },
  {
    id: "usda-kidney-beans-cooked",
    name: "Kidney Beans, Red, Cooked / Canned (Drained)",
    category: "Legumes",
    cal: 127, pro: 8.7, carb: 22.8, fat: 0.5, fiber: 6.4, sodium: 125, sugar: 0.3,
    servings: [{ label: "1/2 cup", grams: 88 }]
  },
  {
    id: "usda-pinto-beans-cooked",
    name: "Pinto Beans, Cooked",
    category: "Legumes",
    cal: 143, pro: 9.0, carb: 26.2, fat: 0.7, fiber: 9.0, sodium: 1, sugar: 0.3,
    servings: [{ label: "1/2 cup", grams: 86 }]
  },

  // ==================== DAIRY & ALTERNATIVES ====================
  {
    id: "usda-milk-whole",
    name: "Milk, Whole (3.25% Milkfat)",
    category: "Dairy",
    cal: 61, pro: 3.2, carb: 4.8, fat: 3.3, fiber: 0, sodium: 43, sugar: 5.1,
    servings: [{ label: "1 cup (8 fl oz)", grams: 244 }]
  },
  {
    id: "usda-milk-2pct",
    name: "Milk, Reduced Fat (2%)",
    category: "Dairy",
    cal: 50, pro: 3.3, carb: 4.8, fat: 2.0, fiber: 0, sodium: 47, sugar: 5.1,
    servings: [{ label: "1 cup (8 fl oz)", grams: 244 }]
  },
  {
    id: "usda-milk-skim",
    name: "Milk, Skim / Fat-Free",
    category: "Dairy",
    cal: 34, pro: 3.4, carb: 5.0, fat: 0.1, fiber: 0, sodium: 42, sugar: 5.1,
    servings: [{ label: "1 cup (8 fl oz)", grams: 245 }]
  },
  {
    id: "usda-fairlife-2pct",
    name: "Ultra-Filtered Milk, 2% (High Protein)",
    category: "Dairy",
    cal: 50, pro: 5.4, carb: 2.5, fat: 1.9, fiber: 0, sodium: 50, sugar: 2.5,
    servings: [{ label: "1 cup (240 mL)", grams: 240 }]
  },
  {
    id: "usda-almond-milk-unsweet",
    name: "Almond Milk, Unsweetened",
    category: "Dairy",
    cal: 15, pro: 0.6, carb: 0.6, fat: 1.2, fiber: 0.4, sodium: 72, sugar: 0,
    servings: [{ label: "1 cup (240 mL)", grams: 240 }]
  },
  {
    id: "usda-oat-milk",
    name: "Oat Milk, Unsweetened / Original",
    category: "Dairy",
    cal: 48, pro: 1.0, carb: 6.7, fat: 2.1, fiber: 0.8, sodium: 45, sugar: 2.9,
    servings: [{ label: "1 cup (240 mL)", grams: 240 }]
  },
  {
    id: "usda-cheddar",
    name: "Cheese, Cheddar",
    category: "Dairy",
    cal: 403, pro: 22.9, carb: 3.1, fat: 33.3, fiber: 0, sodium: 653, sugar: 0.5,
    servings: [{ label: "1 oz / 1 slice", grams: 28 }, { label: "1/4 cup shredded", grams: 28 }]
  },
  {
    id: "usda-mozzarella-part-skim",
    name: "Cheese, Mozzarella, Part-Skim",
    category: "Dairy",
    cal: 254, pro: 24.3, carb: 2.8, fat: 15.9, fiber: 0, sodium: 619, sugar: 1.1,
    servings: [{ label: "1 oz / 1 string stick", grams: 28 }]
  },
  {
    id: "usda-parmesan",
    name: "Cheese, Parmesan, Grated",
    category: "Dairy",
    cal: 420, pro: 28.4, carb: 13.9, fat: 27.8, fiber: 0, sodium: 1804, sugar: 0.1,
    servings: [{ label: "1 tbsp", grams: 5 }, { label: "1 oz", grams: 28 }]
  },
  {
    id: "usda-feta",
    name: "Cheese, Feta, Crumbled",
    category: "Dairy",
    cal: 265, pro: 14.2, carb: 3.9, fat: 21.5, fiber: 0, sodium: 1140, sugar: 0,
    servings: [{ label: "1 oz (1/4 cup)", grams: 28 }]
  },
  {
    id: "usda-cream-cheese",
    name: "Cream Cheese, Regular",
    category: "Dairy",
    cal: 342, pro: 5.9, carb: 4.1, fat: 34.2, fiber: 0, sodium: 321, sugar: 3.2,
    servings: [{ label: "1 tbsp", grams: 14.5 }, { label: "2 tbsp (1 oz)", grams: 29 }]
  },
  {
    id: "usda-butter",
    name: "Butter, Salted",
    category: "Dairy",
    cal: 717, pro: 0.9, carb: 0.1, fat: 81.1, fiber: 0, sodium: 643, sugar: 0.1,
    servings: [{ label: "1 tsp", grams: 4.7 }, { label: "1 tbsp", grams: 14.2 }]
  },
  {
    id: "usda-sour-cream",
    name: "Sour Cream, Regular",
    category: "Dairy",
    cal: 198, pro: 2.4, carb: 4.6, fat: 19.4, fiber: 0, sodium: 31, sugar: 3.4,
    servings: [{ label: "2 tbsp", grams: 29 }]
  },

  // ==================== FATS, OILS, NUTS & SEEDS ====================
  {
    id: "usda-olive-oil",
    name: "Olive Oil, Extra Virgin",
    category: "Fats & Nuts",
    cal: 884, pro: 0, carb: 0, fat: 100.0, fiber: 0, sodium: 2, sugar: 0,
    servings: [{ label: "1 tsp", grams: 4.5 }, { label: "1 tbsp", grams: 13.5 }]
  },
  {
    id: "usda-avocado-oil",
    name: "Avocado Oil",
    category: "Fats & Nuts",
    cal: 884, pro: 0, carb: 0, fat: 100.0, fiber: 0, sodium: 0, sugar: 0,
    servings: [{ label: "1 tsp", grams: 4.7 }, { label: "1 tbsp", grams: 14 }]
  },
  {
    id: "usda-coconut-oil",
    name: "Coconut Oil",
    category: "Fats & Nuts",
    cal: 892, pro: 0, carb: 0, fat: 99.1, fiber: 0, sodium: 0, sugar: 0,
    servings: [{ label: "1 tbsp", grams: 13.6 }]
  },
  {
    id: "usda-peanut-butter",
    name: "Peanut Butter, Smooth (Natural)",
    category: "Fats & Nuts",
    cal: 588, pro: 25.1, carb: 20.0, fat: 50.4, fiber: 6.0, sodium: 152, sugar: 6.3,
    servings: [{ label: "1 tbsp", grams: 16 }, { label: "2 tbsp", grams: 32 }]
  },
  {
    id: "usda-pb-powder",
    name: "Peanut Butter Powder (Defatted / PB2)",
    category: "Fats & Nuts",
    cal: 462, pro: 46.2, carb: 38.5, fat: 11.5, fiber: 7.7, sodium: 538, sugar: 15.4,
    servings: [{ label: "2 tbsp", grams: 13 }]
  },
  {
    id: "usda-almond-butter",
    name: "Almond Butter, Plain",
    category: "Fats & Nuts",
    cal: 614, pro: 21.0, carb: 18.8, fat: 55.5, fiber: 10.3, sodium: 7, sugar: 4.4,
    servings: [{ label: "1 tbsp", grams: 16 }, { label: "2 tbsp", grams: 32 }]
  },
  {
    id: "usda-almonds",
    name: "Almonds, Raw or Dry Roasted",
    category: "Fats & Nuts",
    cal: 579, pro: 21.2, carb: 21.6, fat: 49.9, fiber: 12.5, sodium: 1, sugar: 4.4,
    servings: [{ label: "1 oz (~23 almonds)", grams: 28 }]
  },
  {
    id: "usda-walnuts",
    name: "Walnuts, Raw Halves",
    category: "Fats & Nuts",
    cal: 654, pro: 15.2, carb: 13.7, fat: 65.2, fiber: 6.7, sodium: 2, sugar: 2.6,
    servings: [{ label: "1 oz (~14 halves)", grams: 28 }]
  },
  {
    id: "usda-cashews",
    name: "Cashews, Dry Roasted",
    category: "Fats & Nuts",
    cal: 574, pro: 15.3, carb: 32.7, fat: 46.4, fiber: 3.0, sodium: 16, sugar: 5.0,
    servings: [{ label: "1 oz (~18 nuts)", grams: 28 }]
  },
  {
    id: "usda-peanuts",
    name: "Peanuts, Dry Roasted",
    category: "Fats & Nuts",
    cal: 587, pro: 24.4, carb: 21.3, fat: 49.7, fiber: 8.4, sodium: 6, sugar: 4.9,
    servings: [{ label: "1 oz", grams: 28 }]
  },
  {
    id: "usda-chia-seeds",
    name: "Chia Seeds, Dried",
    category: "Fats & Nuts",
    cal: 486, pro: 16.5, carb: 42.1, fat: 30.7, fiber: 34.4, sodium: 16, sugar: 0,
    servings: [{ label: "1 tbsp", grams: 12 }, { label: "2 tbsp", grams: 24 }]
  },
  {
    id: "usda-flaxseed",
    name: "Flaxseed, Ground",
    category: "Fats & Nuts",
    cal: 534, pro: 18.3, carb: 28.9, fat: 42.2, fiber: 27.3, sodium: 30, sugar: 1.6,
    servings: [{ label: "1 tbsp", grams: 7 }, { label: "2 tbsp", grams: 14 }]
  },
  {
    id: "usda-pumpkin-seeds",
    name: "Pumpkin Seeds (Pepitas), Shelled",
    category: "Fats & Nuts",
    cal: 559, pro: 30.2, carb: 10.7, fat: 49.1, fiber: 6.0, sodium: 7, sugar: 1.4,
    servings: [{ label: "1 oz", grams: 28 }]
  },
  {
    id: "usda-tahini",
    name: "Tahini (Sesame Seed Paste)",
    category: "Fats & Nuts",
    cal: 595, pro: 17.0, carb: 21.2, fat: 53.8, fiber: 9.3, sodium: 115, sugar: 0.5,
    servings: [{ label: "1 tbsp", grams: 15 }]
  },

  // ==================== CONDIMENTS, SWEETENERS & EXTRAS ====================
  {
    id: "usda-honey",
    name: "Honey, Pure",
    category: "Condiments & Extras",
    cal: 304, pro: 0.3, carb: 82.4, fat: 0, fiber: 0.2, sodium: 4, sugar: 82.1,
    servings: [{ label: "1 tsp", grams: 7 }, { label: "1 tbsp", grams: 21 }]
  },
  {
    id: "usda-maple-syrup",
    name: "Maple Syrup, Pure",
    category: "Condiments & Extras",
    cal: 260, pro: 0, carb: 67.0, fat: 0.1, fiber: 0, sodium: 12, sugar: 60.5,
    servings: [{ label: "1 tbsp", grams: 20 }, { label: "2 tbsp", grams: 40 }]
  },
  {
    id: "usda-sugar-white",
    name: "Sugar, Granulated White",
    category: "Condiments & Extras",
    cal: 387, pro: 0, carb: 100.0, fat: 0, fiber: 0, sodium: 1, sugar: 99.8,
    servings: [{ label: "1 tsp", grams: 4.2 }, { label: "1 tbsp", grams: 12.6 }]
  },
  {
    id: "usda-ketchup",
    name: "Ketchup, Tomato",
    category: "Condiments & Extras",
    cal: 112, pro: 1.0, carb: 27.4, fat: 0.1, fiber: 0.3, sodium: 907, sugar: 21.3,
    servings: [{ label: "1 tbsp", grams: 17 }]
  },
  {
    id: "usda-bbq-sauce",
    name: "BBQ Sauce, Classic",
    category: "Condiments & Extras",
    cal: 172, pro: 0.8, carb: 40.8, fat: 0.6, fiber: 0.9, sodium: 1027, sugar: 33.2,
    servings: [{ label: "2 tbsp", grams: 34 }]
  },
  {
    id: "usda-soy-sauce",
    name: "Soy Sauce, Regular",
    category: "Condiments & Extras",
    cal: 53, pro: 8.1, carb: 4.9, fat: 0.6, fiber: 0.8, sodium: 5493, sugar: 0.4,
    servings: [{ label: "1 tbsp", grams: 16 }]
  },
  {
    id: "usda-soy-sauce-low",
    name: "Soy Sauce, Reduced Sodium",
    category: "Condiments & Extras",
    cal: 60, pro: 7.0, carb: 6.0, fat: 0, fiber: 0, sodium: 3590, sugar: 0.5,
    servings: [{ label: "1 tbsp", grams: 16 }]
  },
  {
    id: "usda-mayo",
    name: "Mayonnaise, Regular",
    category: "Condiments & Extras",
    cal: 680, pro: 1.0, carb: 0.6, fat: 74.9, fiber: 0, sodium: 635, sugar: 0.6,
    servings: [{ label: "1 tbsp", grams: 14 }]
  },
  {
    id: "usda-mayo-light",
    name: "Mayonnaise, Light",
    category: "Condiments & Extras",
    cal: 233, pro: 0.9, carb: 7.4, fat: 22.1, fiber: 0, sodium: 730, sugar: 2.3,
    servings: [{ label: "1 tbsp", grams: 15 }]
  },
  {
    id: "usda-mustard",
    name: "Mustard, Yellow or Dijon",
    category: "Condiments & Extras",
    cal: 66, pro: 4.4, carb: 5.3, fat: 3.3, fiber: 3.3, sodium: 1135, sugar: 0.9,
    servings: [{ label: "1 tsp", grams: 5 }, { label: "1 tbsp", grams: 15 }]
  },
  {
    id: "usda-salsa",
    name: "Salsa, Tomato, Fresh / Jarred",
    category: "Condiments & Extras",
    cal: 29, pro: 1.5, carb: 6.7, fat: 0.2, fiber: 1.9, sodium: 711, sugar: 4.0,
    servings: [{ label: "2 tbsp", grams: 32 }]
  },
  {
    id: "usda-hummus",
    name: "Hummus, Classic",
    category: "Condiments & Extras",
    cal: 229, pro: 7.4, carb: 14.9, fat: 17.1, fiber: 5.4, sodium: 438, sugar: 0.5,
    servings: [{ label: "2 tbsp", grams: 30 }]
  },
  {
    id: "usda-marinara",
    name: "Marinara Pasta Sauce",
    category: "Condiments & Extras",
    cal: 51, pro: 1.4, carb: 7.3, fat: 1.6, fiber: 1.7, sodium: 419, sugar: 4.5,
    servings: [{ label: "1/2 cup", grams: 125 }]
  },
  {
    id: "usda-dark-chocolate-70",
    name: "Dark Chocolate, 70-85% Cacao",
    category: "Condiments & Extras",
    cal: 598, pro: 7.8, carb: 45.9, fat: 42.6, fiber: 10.9, sodium: 20, sugar: 24.0,
    servings: [{ label: "1 oz (3 squares)", grams: 28 }]
  },
  {
    id: "usda-cocoa-powder",
    name: "Cocoa Powder, Unsweetened",
    category: "Condiments & Extras",
    cal: 228, pro: 19.6, carb: 57.9, fat: 13.7, fiber: 37.0, sodium: 21, sugar: 1.8,
    servings: [{ label: "1 tbsp", grams: 5.4 }]
  },
  {
    id: "usda-coffee-black",
    name: "Coffee, Brewed, Black",
    category: "Condiments & Extras",
    cal: 1, pro: 0.1, carb: 0, fat: 0, fiber: 0, sodium: 2, sugar: 0,
    servings: [{ label: "1 cup (8 fl oz)", grams: 240 }]
  },
  {
    id: "usda-half-and-half",
    name: "Half and Half Creamer",
    category: "Condiments & Extras",
    cal: 131, pro: 3.1, carb: 4.3, fat: 11.5, fiber: 0, sodium: 41, sugar: 4.1,
    servings: [{ label: "1 tbsp", grams: 15 }, { label: "2 tbsp", grams: 30 }]
  },
  {
    id: "usda-hot-sauce",
    name: "Hot Sauce (Tabasco / Frank's / Sriracha-style)",
    category: "Condiments & Extras",
    cal: 11, pro: 0.5, carb: 1.8, fat: 0.4, fiber: 0.6, sodium: 2640, sugar: 0.9,
    servings: [{ label: "1 tsp", grams: 5 }]
  }
];
