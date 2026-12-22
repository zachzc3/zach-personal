// Store products and meal ideas.
// Product values are per label serving, copied from the store's own product page on CHECKED.
// Order: grams, calories, protein, carbs, fat, fiber, sodium (mg), sugar, then package grams.
(() => {
  "use strict";
  const CHECKED = "Dec 22, 2026";
  const TJ = "https://www.traderjoes.com/home/products/pdp/";
  const SAMS = "https://www.samsclub.com/ip/";
  const SAMS_DELIVERY = "https://instacart.samsclub.com/store/sams-club/products/";
  const STORES = { tj: "Trader Joe's", sams: "Sam's Club" };

  const product = (id, store, name, serving, v, pack, url) => {
    const [grams, cal, pro, carb, fat, fiber, sodium, sugar] = v;
    const per100 = n => (n / grams) * 100;
    return {
      id, store, url, name: `${name} (${STORES[store]})`, category: "Store Products", pack,
      cal: per100(cal), pro: per100(pro), carb: per100(carb), fat: per100(fat),
      fiber: per100(fiber), sodium: per100(sodium), sugar: per100(sugar),
      servings: [{ label: serving, grams }]
    };
  };

  const products = [
    product("tj-chicken-strips", "tj", "Grilled Chicken Strips", "3 oz", [84, 110, 20, 2, 2.5, 0, 230, 0], 454, TJ + "grilled-chicken-strips-075767"),
    product("tj-greek-yogurt", "tj", "Greek Nonfat Yogurt, Plain", "3/4 cup", [170, 110, 17, 7, 0, 0, 75, 5], 907, TJ + "greek-nonfat-yogurt-plain-095732"),
    product("tj-basmati", "tj", "Organic Basmati Rice, Frozen", "1 cup", [142, 180, 4, 41, 0, 0, 0, 0], 850, TJ + "rice-basmati-organic-082778"),
    // The lentils label doesn't list sugar, so it is counted as 0
    product("tj-lentils", "tj", "Steamed Lentils", "1/2 cup", [100, 120, 10, 21, 0.5, 6, 230, 0], 499, TJ + "steamed-lentils-090240"),
    product("tj-edamame", "tj", "Shelled Edamame with Sea Salt", "1/2 cup", [85, 100, 9, 10, 3, 6, 160, 0], 255, TJ + "shelled-edamame-068709"),
    product("tj-italian-sausage", "tj", "Sweet Italian Chicken Sausage", "1 link", [90, 110, 17, 1, 3.5, 0, 490, 1], 454, TJ + "sweet-italian-chicken-sausage-075087"),
    product("tj-blackened-salmon", "tj", "Blackened Salmon Fillet", "4 oz", [113, 230, 23, 1, 15, 0, 240, 0], 176, TJ + "blackened-salmon-seasoned-boneless-fillet-078215"),
    product("tj-red-shrimp", "tj", "Argentinian Red Shrimp, Raw", "about 6 shrimp", [113, 60, 14, 0, 0.5, 0, 320, 0], 454, TJ + "wild-raw-argentinian-red-shrimp-071696"),
    product("tj-verdant-veggies", "tj", "Verdant Veggie Variety, Frozen", "2/3 cup", [85, 50, 2, 8, 1, 3, 210, 2], 454, TJ + "verdant-veggie-variety-081772"),
    product("tj-roasted-greens", "tj", "Roasted Green Vegetables", "3/4 cup", [85, 70, 2, 6, 3.5, 3, 230, 2], 340, TJ + "roasted-green-vegetables-081060"),

    // These listings leave the unit off the serving size. Grams come from package weight and servings per package.
    product("sams-alaskan-salmon", "sams", "Marinated Alaskan Salmon", "1 portion", [170, 240, 30, 1, 13, 1, 570, 0], 1021, SAMS_DELIVERY + "22687810-member-s-mark-marinated-boneless-portions-alaskan-salmon-2-25-lb"),
    product("sams-pulled-chicken", "sams", "Pulled Rotisserie Chicken", "3 oz", [85, 140, 23, 2, 4, 0, 680, 0], 907, SAMS + "members-mark-pulled-rotisserie-chicken-32-oz/18694758559"),
    product("sams-chicken-bites", "sams", "Grilled Chicken Bites, Frozen", "3 oz", [85, 110, 16, 2, 3.5, 0, 630, 1], 1361, SAMS_DELIVERY + "40482918-grill-breast-bites-1-each"),
    product("sams-egg-whites", "sams", "Liquid Egg Whites", "3 tbsp", [46, 20, 5, 0, 0, 0, 80, 0], 2722, SAMS_DELIVERY + "24471240-member-s-mark-100-liquid-egg-whites-6-ct"),
    product("sams-greek-yogurt", "sams", "Nonfat Greek Yogurt, Plain", "3/4 cup", [170, 100, 18, 6, 0, 0, 55, 6], 1134, SAMS_DELIVERY + "20530381-member-s-mark-plain-nonfat-greek-yogurt-40-oz"),
    product("sams-shake", "sams", "High Protein Shake, Chocolate", "1 bottle", [325, 160, 30, 5, 3, 3, 180, 1], 4875, SAMS_DELIVERY + "23167942-member-s-mark-chocolate-flavored-protein-shake-11-fl-oz"),
    product("sams-turkey", "sams", "Oven Roasted Turkey Breast, Sliced", "1 serving", [62, 60, 12, 1, 0, 0, 620, 1], 624, SAMS_DELIVERY + "18019276-member-s-mark-oven-roasted-turkey-breast-each")
  ];

  // items: [food id, grams]. Everything is weighed as bought: raw meat, dry rice, frozen vegetables.
  const meal = (id, store, slots, name, how, items) => ({ id, store, slots, name, how, items });
  const u = name => `usda-${name}`;
  const LD = ["lunch", "dinner"];
  const meals = [
    meal("tj-yogurt-bowl", "tj", ["breakfast"], "Greek yogurt and oat bowl", "Stir the oats and chia into the yogurt, then top with berries. It can sit overnight.",
      [["tj-greek-yogurt", 255], [u("rolled-oats-dry"), 40], [u("blueberries"), 100], [u("chia-seeds"), 12]]),
    meal("tj-sausage-eggs", "tj", ["breakfast"], "Chicken sausage and eggs", "Brown the sausage, scramble the eggs with the spinach, and serve with toast.",
      [["tj-italian-sausage", 90], [u("egg-whole"), 100], [u("spinach-raw"), 60], [u("bread-whole-wheat"), 32]]),
    meal("tj-lentil-bowl", "tj", LD, "Chicken and lentil bowl", "Heat the chicken and lentils, then add the greens, cucumber and hummus.",
      [["tj-chicken-strips", 168], ["tj-lentils", 150], [u("spring-mix"), 60], [u("cucumber"), 100], [u("hummus"), 30]]),
    meal("tj-chicken-wrap", "tj", LD, "Chicken avocado wrap", "Heat the chicken, then wrap it up with the greens, avocado and salsa.",
      [["tj-chicken-strips", 126], [u("tortilla-flour"), 65], [u("spring-mix"), 30], [u("avocado"), 50], [u("salsa"), 32]]),
    meal("tj-salmon-rice", "tj", LD, "Blackened salmon with rice and greens", "Pan-sear or bake the salmon until cooked through. Heat the rice and vegetables from frozen.",
      [["tj-blackened-salmon", 176], ["tj-basmati", 142], ["tj-roasted-greens", 85]]),
    meal("tj-shrimp-rice", "tj", LD, "Shrimp and rice with green vegetables", "Sauté the thawed shrimp in the oil until opaque, then add the vegetables and rice.",
      [["tj-red-shrimp", 226], ["tj-basmati", 142], ["tj-verdant-veggies", 170], [u("olive-oil"), 9]]),
    meal("tj-sausage-pasta", "tj", LD, "Italian sausage pasta", "Boil the pasta. Brown the sliced sausage, add the sauce and vegetables, and toss together.",
      [["tj-italian-sausage", 180], [u("pasta-dry"), 56], [u("marinara"), 125], ["tj-roasted-greens", 85]]),
    meal("tj-edamame-apple", "tj", ["snacks"], "Edamame and an apple", "Thaw or microwave the edamame.",
      [["tj-edamame", 85], [u("apple"), 182]]),
    meal("tj-yogurt-berries", "tj", ["snacks", "breakfast"], "Greek yogurt and strawberries", "Slice the strawberries over the yogurt.",
      [["tj-greek-yogurt", 170], [u("strawberries"), 152]]),

    meal("sams-egg-scramble", "sams", ["breakfast"], "Egg white scramble and toast", "Cook the pepper, add the spinach, egg and egg whites, and serve with toast.",
      [["sams-egg-whites", 184], [u("egg-whole"), 50], [u("bell-pepper-red"), 60], [u("spinach-raw"), 30], [u("bread-whole-wheat"), 64]]),
    meal("sams-shake-oats", "sams", ["breakfast"], "Protein shake oats and banana", "Use the shake in place of milk to cook or soak the oats, then top with banana.",
      [["sams-shake", 325], [u("rolled-oats-dry"), 40], [u("banana"), 118]]),
    meal("sams-chicken-bean-bowl", "sams", LD, "Rotisserie chicken and black bean bowl", "Cook the rice, warm the chicken and beans, and top with salsa and avocado.",
      [["sams-pulled-chicken", 128], [u("black-beans-cooked"), 130], [u("white-rice-dry"), 45], [u("salsa"), 32], [u("avocado"), 50]]),
    meal("sams-turkey-sandwich", "sams", LD, "Turkey and cheese sandwich with an apple", "Build the sandwich and add plenty of greens.",
      [["sams-turkey", 124], [u("bread-whole-wheat"), 64], [u("mozzarella-part-skim"), 28], [u("spring-mix"), 30], [u("apple"), 182]]),
    meal("sams-greek-salad", "sams", LD, "Grilled chicken Greek salad", "Heat the chicken and serve it over the vegetables with feta and olive oil.",
      [["sams-chicken-bites", 170], [u("spring-mix"), 90], [u("cucumber"), 100], [u("tomato"), 120], [u("feta"), 28], [u("olive-oil"), 9]]),
    meal("sams-salmon-potato", "sams", LD, "Alaskan salmon with sweet potato and broccoli", "Roast the cubed sweet potato first, then add the broccoli and salmon until the fish is cooked through.",
      [["sams-alaskan-salmon", 170], [u("sweet-potato-raw"), 200], [u("broccoli-raw"), 180]]),
    meal("sams-beef-broccoli", "sams", LD, "Ground beef, broccoli and rice", "Cook the rice. Brown the beef fully, add the broccoli and soy sauce, and serve over the rice.",
      [[u("beef-93-7-raw"), 150], [u("broccoli-raw"), 200], [u("white-rice-dry"), 50], [u("soy-sauce-low"), 16]]),
    meal("sams-chicken-potato", "sams", LD, "Rotisserie chicken, potatoes and green beans", "Roast or microwave the potatoes, steam the beans, and warm the chicken.",
      [["sams-pulled-chicken", 128], [u("potato-russet-raw"), 280], [u("green-beans"), 150], [u("olive-oil"), 9]]),
    meal("sams-shake", "sams", ["snacks"], "Protein shake", "Chill it and go.", [["sams-shake", 325]]),
    meal("sams-yogurt-berries", "sams", ["snacks", "breakfast"], "Greek yogurt and blueberries", "Top the yogurt with the berries.",
      [["sams-greek-yogurt", 170], [u("blueberries"), 100]])
  ];

  // Things bought by the piece rather than by weight
  const pieces = {
    [u("egg-whole")]: ["egg", 50], [u("banana")]: ["banana", 118], [u("apple")]: ["apple", 182],
    [u("avocado")]: ["avocado", 150], [u("tortilla-flour")]: ["large tortilla", 65], [u("bread-whole-wheat")]: ["slice", 32]
  };
  // Shorter names for the shopping list
  const plain = {
    [u("egg-whole")]: "Eggs", [u("rolled-oats-dry")]: "Rolled oats", [u("blueberries")]: "Blueberries", [u("chia-seeds")]: "Chia seeds",
    [u("spinach-raw")]: "Baby spinach", [u("bread-whole-wheat")]: "Whole wheat bread", [u("spring-mix")]: "Salad greens", [u("cucumber")]: "Cucumber",
    [u("hummus")]: "Hummus", [u("tortilla-flour")]: "Flour tortillas (10 in)", [u("avocado")]: "Avocado", [u("salsa")]: "Salsa", [u("olive-oil")]: "Olive oil",
    [u("pasta-dry")]: "Pasta", [u("marinara")]: "Marinara sauce", [u("apple")]: "Apples", [u("strawberries")]: "Strawberries", [u("bell-pepper-red")]: "Red bell pepper",
    [u("banana")]: "Bananas", [u("black-beans-cooked")]: "Black beans, canned (drained weight)", [u("white-rice-dry")]: "White rice", [u("mozzarella-part-skim")]: "Part-skim mozzarella",
    [u("tomato")]: "Tomatoes", [u("feta")]: "Feta", [u("sweet-potato-raw")]: "Sweet potatoes", [u("broccoli-raw")]: "Broccoli", [u("beef-93-7-raw")]: "Ground beef, 93% lean",
    [u("soy-sauce-low")]: "Reduced-sodium soy sauce", [u("potato-russet-raw")]: "Russet potatoes", [u("green-beans")]: "Green beans"
  };

  window.STORE_FOODS = products;
  window.MEAL_IDEAS = { meals, pieces, plain, stores: STORES, checked: CHECKED };
})();
