/** Curated restaurant / food photography only (no offices, bikes, or generic lifestyle). */

const u = (id: string, w = 1400) =>
  `https://images.unsplash.com/${id}?auto=format&fit=crop&w=${w}&q=80`;

export const RESTAURANT_IMAGES = {
  diningPacked: u('photo-1517248135467-4c7edcad34c4'),
  fineDiningPlate: u('photo-1414235077428-338989a2e8c0'),
  waiterServing: u('photo-1559339352-11d035aa65de'),
  warmInterior: u('photo-1552566626-52f8b828add9'),
  barDining: u('photo-1555396273-367ea4eb4db5'),
  chefPlating: u('photo-1551218808-94e220e084d2'),
  kitchenPass: u('photo-1600565193348-f74bd3c7ccdf'),
  tableSpread: u('photo-1592861956120-e524fc739696'),
  gourmetFlatlay: u('photo-1504674900247-0877df9cc836'),
  freshBowl: u('photo-1540189549336-e6e99c3679fe'),
  grillPlatter: u('photo-1555939594-58d7cb561ad1'),
  pizza: u('photo-1565299624946-b28f40a0ae38'),
  outdoorPatio: u('photo-1466978913421-dad2ebd01d17'),
  openKitchen: u('photo-1577219491135-ce391730fb2c'),
} as const;

export const RESTAURANT_IMAGES_MEDIUM = {
  diningPacked: u('photo-1517248135467-4c7edcad34c4', 900),
  fineDiningPlate: u('photo-1414235077428-338989a2e8c0', 900),
  waiterServing: u('photo-1559339352-11d035aa65de', 900),
  warmInterior: u('photo-1552566626-52f8b828add9', 900),
  barDining: u('photo-1555396273-367ea4eb4db5', 900),
  chefPlating: u('photo-1551218808-94e220e084d2', 900),
  kitchenPass: u('photo-1600565193348-f74bd3c7ccdf', 900),
  tableSpread: u('photo-1592861956120-e524fc739696', 900),
  gourmetFlatlay: u('photo-1504674900247-0877df9cc836', 900),
} as const;
