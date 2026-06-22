export interface Restaurant {
  id: string;
  name: string;
  cuisine: string[];
  rating: number;
  reviewCount: number;
  priceRange: string;
  deliveryTime: string;
  waitTime: string;
  walkingDistance: string;
  distanceKm: number; // numeric km for sorting/filtering
  distance: string;   // display string
  image: string;
  featured?: boolean;
  offer?: string;
  isVeg?: boolean;
  isOpen: boolean;
  hasDelivery: boolean;
  hasTakeaway: boolean;
  hasDineIn: boolean;
  hasDriveThrough: boolean;
  avgCostForTwo: number;
  minOrder: number;
  deliveryFee: number;
  tags: string[];
  categories: MenuCategory[];
  menu: MenuItem[];
}

export interface MenuCategory {
  id: string;
  name: string;
}

export interface MenuItem {
  id: string;
  name: string;
  description: string;
  price: number;
  image?: string;
  isVeg: boolean;
  isBestseller?: boolean;
  category: string;
}

export interface FoodCategory {
  id: string;
  name: string;
  emoji: string;
  image: string;
}

export interface SavedAddress {
  id: string;
  label: string;
  address: string;
  lat: number;
  lng: number;
}

export const cuisines = [
  "North Indian", "South Indian", "Chinese", "Italian", "Japanese",
  "Mexican", "Thai", "American", "Mediterranean", "Korean",
  "Continental", "Street Food", "Desserts", "Beverages"
];

export const foodCategories: FoodCategory[] = [
  { id: "pizza", name: "Pizza", emoji: "🍕", image: "https://source.unsplash.com/600x600/?pizza,food" },
  { id: "biryani", name: "Biryani", emoji: "🍛", image: "https://source.unsplash.com/600x600/?biryani,food" },
  { id: "burger", name: "Burger", emoji: "🍔", image: "https://source.unsplash.com/600x600/?burger,food" },
  { id: "dosa", name: "Dosa", emoji: "🫓", image: "https://source.unsplash.com/600x600/?dosa,food" },
  { id: "sushi", name: "Sushi", emoji: "🍱", image: "https://source.unsplash.com/600x600/?sushi,food" },
  { id: "pasta", name: "Pasta", emoji: "🍝", image: "https://source.unsplash.com/600x600/?pasta,food" },
  { id: "desserts", name: "Desserts", emoji: "🍰", image: "https://source.unsplash.com/600x600/?desserts,food" },
  { id: "drinks", name: "Drinks", emoji: "🥤", image: "https://source.unsplash.com/600x600/?drinks,food" },
  { id: "chinese", name: "Chinese", emoji: "🥡", image: "https://source.unsplash.com/600x600/?chinese,food" },
  { id: "rolls", name: "Rolls", emoji: "🌯", image: "https://source.unsplash.com/600x600/?rolls,food" },
];

export const savedAddresses: SavedAddress[] = [
  { id: "a1", label: "Home", address: "12, Linking Road, Bandra West, Mumbai 400050", lat: 19.0596, lng: 72.8295 },
  { id: "a2", label: "Work", address: "WeWork, BKC, Bandra Kurla Complex, Mumbai 400051", lat: 19.0665, lng: 72.8677 },
  { id: "a3", label: "Other", address: "Phoenix Palladium, Lower Parel, Mumbai 400013", lat: 18.9941, lng: 72.8261 },
];

const spiceGardenMenu: MenuItem[] = [
  { id: "sg1", name: "Butter Chicken", description: "Creamy tomato-based curry with tender chicken pieces", price: 349, isVeg: false, isBestseller: true, category: "Mains", image: "https://source.unsplash.com/600x600/?butterchicken,food" },
  { id: "sg2", name: "Paneer Tikka", description: "Marinated cottage cheese grilled to perfection", price: 279, isVeg: true, isBestseller: true, category: "Starters", image: "https://source.unsplash.com/600x600/?paneertikka,food" },
  { id: "sg3", name: "Garlic Naan", description: "Freshly baked naan with garlic butter", price: 69, isVeg: true, category: "Breads", image: "https://source.unsplash.com/600x600/?naan,food" },
  { id: "sg4", name: "Dal Makhani", description: "Slow-cooked black lentils in creamy gravy", price: 229, isVeg: true, category: "Mains", image: "https://source.unsplash.com/600x600/?dalmakhani,food" },
  { id: "sg5", name: "Chicken Biryani", description: "Fragrant basmati rice with spiced chicken", price: 329, isVeg: false, isBestseller: true, category: "Mains", image: "https://source.unsplash.com/600x600/?biryani2,food" },
  { id: "sg6", name: "Gulab Jamun", description: "Deep-fried milk dumplings in sugar syrup", price: 129, isVeg: true, category: "Desserts", image: "https://source.unsplash.com/600x600/?gulabjamun,food" },
  { id: "sg7", name: "Tandoori Chicken", description: "Clay oven roasted chicken with spices", price: 399, isVeg: false, category: "Starters", image: "https://source.unsplash.com/600x600/?tandoori,food" },
  { id: "sg8", name: "Mango Lassi", description: "Refreshing yogurt drink with mango pulp", price: 99, isVeg: true, category: "Drinks", image: "https://source.unsplash.com/600x600/?lassi,food" },
];

export const restaurants: Restaurant[] = [
  {
    id: "1", name: "Spice Garden", cuisine: ["North Indian", "Mughlai"],
    rating: 4.5, reviewCount: 1240, priceRange: "₹₹",
    deliveryTime: "25-30 min", waitTime: "~10 min", walkingDistance: "12 min walk", distanceKm: 1.2, distance: "1.2 km",
    image: "https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?w=600",
    featured: true, offer: "50% OFF up to ₹100",
    isOpen: true, hasDelivery: true, hasTakeaway: true, hasDineIn: true, hasDriveThrough: false,
    avgCostForTwo: 600, minOrder: 199, deliveryFee: 30,
    tags: ["Trending", "Offers Available"],
    categories: [
      { id: "starters", name: "Starters" },
      { id: "mains", name: "Mains" },
      { id: "breads", name: "Breads" },
      { id: "desserts", name: "Desserts" },
      { id: "drinks", name: "Drinks" },
    ],
    menu: spiceGardenMenu,
  },
  {
    id: "2", name: "Pizza Paradise", cuisine: ["Italian", "Continental"],
    rating: 4.3, reviewCount: 890, priceRange: "₹₹₹",
    deliveryTime: "30-35 min", waitTime: "~12 min", walkingDistance: "20 min walk", distanceKm: 2.1, distance: "2.1 km",
    image: "https://images.unsplash.com/photo-1555396273-367ea4eb4db5?w=600",
    offer: "FREE delivery",
    isOpen: true, hasDelivery: true, hasTakeaway: true, hasDineIn: true, hasDriveThrough: false,
    avgCostForTwo: 900, minOrder: 299, deliveryFee: 0,
    tags: ["Offers Available"],
    categories: [{ id: "starters", name: "Starters" }, { id: "mains", name: "Mains" }, { id: "desserts", name: "Desserts" }, { id: "drinks", name: "Drinks" }],
    menu: [
      { id: "pp1", name: "Margherita Pizza", description: "Classic tomato and mozzarella", price: 349, isVeg: true, isBestseller: true, category: "Mains", image: "https://source.unsplash.com/600x600/?margherita,food" },
      { id: "pp2", name: "Pepperoni Pizza", description: "Loaded with pepperoni slices", price: 449, isVeg: false, isBestseller: true, category: "Mains", image: "https://source.unsplash.com/600x600/?pepperoni,food" },
      { id: "pp3", name: "Garlic Bread", description: "Toasted bread with garlic butter", price: 149, isVeg: true, category: "Starters", image: "https://source.unsplash.com/600x600/?garlicbread,food" },
      { id: "pp4", name: "Tiramisu", description: "Classic Italian dessert", price: 199, isVeg: true, category: "Desserts", image: "https://source.unsplash.com/600x600/?tiramisu,food" },
    ],
  },
  {
    id: "3", name: "Dragon Wok", cuisine: ["Chinese", "Thai"],
    rating: 4.1, reviewCount: 670, priceRange: "₹₹",
    deliveryTime: "20-25 min", waitTime: "~8 min", walkingDistance: "8 min walk", distanceKm: 0.8, distance: "0.8 km",
    image: "https://images.unsplash.com/photo-1552566626-52f8b828add9?w=600",
    featured: true,
    isOpen: true, hasDelivery: true, hasTakeaway: true, hasDineIn: false, hasDriveThrough: true,
    avgCostForTwo: 500, minOrder: 149, deliveryFee: 30,
    tags: ["Trending"],
    categories: [{ id: "starters", name: "Starters" }, { id: "mains", name: "Mains" }, { id: "drinks", name: "Drinks" }],
    menu: [
      { id: "dw1", name: "Veg Manchurian", description: "Crispy vegetable balls in spicy sauce", price: 199, isVeg: true, isBestseller: true, category: "Starters", image: "https://source.unsplash.com/600x600/?manchurian,food" },
      { id: "dw2", name: "Chicken Fried Rice", description: "Wok-tossed rice with chicken", price: 249, isVeg: false, isBestseller: true, category: "Mains", image: "https://source.unsplash.com/600x600/?friedrice,food" },
      { id: "dw3", name: "Pad Thai", description: "Classic Thai noodles", price: 299, isVeg: false, category: "Mains", image: "https://source.unsplash.com/600x600/?padthai,food" },
    ],
  },
  {
    id: "4", name: "Green Bowl", cuisine: ["Salads", "Healthy"],
    rating: 4.6, reviewCount: 430, priceRange: "₹₹₹",
    deliveryTime: "15-20 min", waitTime: "~9 min", walkingDistance: "15 min walk", distanceKm: 1.5, distance: "1.5 km",
    image: "https://images.unsplash.com/photo-1466978913421-dad2ebd01d17?w=600",
    isVeg: true, offer: "20% OFF",
    isOpen: true, hasDelivery: true, hasTakeaway: true, hasDineIn: true, hasDriveThrough: false,
    avgCostForTwo: 700, minOrder: 249, deliveryFee: 30,
    tags: ["Pure Veg", "Offers Available"],
    categories: [{ id: "starters", name: "Starters" }, { id: "mains", name: "Mains" }, { id: "drinks", name: "Drinks" }],
    menu: [
      { id: "gb1", name: "Caesar Salad", description: "Romaine lettuce with caesar dressing", price: 299, isVeg: true, isBestseller: true, category: "Mains", image: "https://source.unsplash.com/600x600/?caesar,food" },
      { id: "gb2", name: "Quinoa Bowl", description: "Protein-packed quinoa with veggies", price: 349, isVeg: true, category: "Mains", image: "https://source.unsplash.com/600x600/?quinoa,food" },
      { id: "gb3", name: "Green Smoothie", description: "Spinach, banana, and almond milk", price: 199, isVeg: true, category: "Drinks", image: "https://source.unsplash.com/600x600/?smoothie,food" },
    ],
  },
  {
    id: "5", name: "Burger Barn", cuisine: ["American", "Fast Food"],
    rating: 4.0, reviewCount: 1100, priceRange: "₹",
    deliveryTime: "15-20 min", waitTime: "~6 min", walkingDistance: "5 min walk", distanceKm: 0.5, distance: "0.5 km",
    image: "https://images.unsplash.com/photo-1514933651103-005eec06c04b?w=600",
    offer: "Buy 1 Get 1 FREE",
    isOpen: true, hasDelivery: true, hasTakeaway: true, hasDineIn: false, hasDriveThrough: true,
    avgCostForTwo: 400, minOrder: 99, deliveryFee: 30,
    tags: ["Offers Available", "Trending"],
    categories: [{ id: "starters", name: "Starters" }, { id: "mains", name: "Mains" }, { id: "drinks", name: "Drinks" }],
    menu: [
      { id: "bb1", name: "Classic Burger", description: "Beef patty with lettuce and tomato", price: 199, isVeg: false, isBestseller: true, category: "Mains", image: "https://source.unsplash.com/600x600/?classicburger,food" },
      { id: "bb2", name: "Veggie Burger", description: "Crispy veggie patty with special sauce", price: 169, isVeg: true, isBestseller: true, category: "Mains", image: "https://source.unsplash.com/600x600/?veggieburger,food" },
      { id: "bb3", name: "Loaded Fries", description: "Fries with cheese and jalapeños", price: 149, isVeg: true, category: "Starters", image: "https://source.unsplash.com/600x600/?loadedfries,food" },
      { id: "bb4", name: "Chocolate Shake", description: "Thick creamy chocolate milkshake", price: 149, isVeg: true, category: "Drinks", image: "https://source.unsplash.com/600x600/?chocshake,food" },
    ],
  },
  {
    id: "6", name: "Sushi Station", cuisine: ["Japanese", "Korean"],
    rating: 4.7, reviewCount: 320, priceRange: "₹₹₹₹",
    deliveryTime: "35-40 min", waitTime: "~14 min", walkingDistance: "30 min walk", distanceKm: 3.2, distance: "3.2 km",
    image: "https://images.unsplash.com/photo-1559329007-40df8a9345d8?w=600",
    featured: true,
    isOpen: true, hasDelivery: true, hasTakeaway: true, hasDineIn: true, hasDriveThrough: false,
    avgCostForTwo: 1400, minOrder: 499, deliveryFee: 60,
    tags: ["Trending"],
    categories: [{ id: "starters", name: "Starters" }, { id: "mains", name: "Mains" }, { id: "desserts", name: "Desserts" }, { id: "drinks", name: "Drinks" }],
    menu: [
      { id: "ss1", name: "Salmon Nigiri", description: "Fresh salmon over seasoned rice", price: 399, isVeg: false, isBestseller: true, category: "Mains", image: "https://source.unsplash.com/600x600/?nigiri,food" },
      { id: "ss2", name: "Dragon Roll", description: "Shrimp tempura with avocado", price: 549, isVeg: false, isBestseller: true, category: "Mains", image: "https://source.unsplash.com/600x600/?dragonroll,food" },
      { id: "ss3", name: "Edamame", description: "Steamed salted soybeans", price: 199, isVeg: true, category: "Starters", image: "https://source.unsplash.com/600x600/?edamame,food" },
      { id: "ss4", name: "Mochi Ice Cream", description: "Japanese rice cake with ice cream", price: 249, isVeg: true, category: "Desserts", image: "https://source.unsplash.com/600x600/?mochi,food" },
    ],
  },
  {
    id: "7", name: "Dosa Corner", cuisine: ["South Indian"],
    rating: 4.4, reviewCount: 2100, priceRange: "₹",
    deliveryTime: "20-25 min", waitTime: "~11 min", walkingDistance: "10 min walk", distanceKm: 1.0, distance: "1.0 km",
    image: "https://images.unsplash.com/photo-1537047902294-62a40c20a6ae?w=600",
    isVeg: true,
    isOpen: false, hasDelivery: true, hasTakeaway: true, hasDineIn: true, hasDriveThrough: false,
    avgCostForTwo: 300, minOrder: 99, deliveryFee: 30,
    tags: ["Pure Veg"],
    categories: [{ id: "starters", name: "Starters" }, { id: "mains", name: "Mains" }, { id: "drinks", name: "Drinks" }],
    menu: [
      { id: "dc1", name: "Masala Dosa", description: "Crispy dosa with spiced potato filling", price: 129, isVeg: true, isBestseller: true, category: "Mains", image: "https://source.unsplash.com/600x600/?masaladosa,food" },
      { id: "dc2", name: "Idli Sambar", description: "Steamed rice cakes with lentil soup", price: 89, isVeg: true, isBestseller: true, category: "Mains", image: "https://source.unsplash.com/600x600/?idli,food" },
      { id: "dc3", name: "Filter Coffee", description: "Traditional South Indian coffee", price: 49, isVeg: true, category: "Drinks", image: "https://source.unsplash.com/600x600/?filtercoffee,food" },
    ],
  },
  {
    id: "8", name: "Taco Bell Express", cuisine: ["Mexican"],
    rating: 3.9, reviewCount: 560, priceRange: "₹₹",
    deliveryTime: "25-30 min", waitTime: "~9 min", walkingDistance: "22 min walk", distanceKm: 2.5, distance: "2.5 km",
    image: "https://images.unsplash.com/photo-1590846406792-0adc7f938f1d?w=600",
    offer: "Flat ₹150 OFF",
    isOpen: true, hasDelivery: true, hasTakeaway: true, hasDineIn: false, hasDriveThrough: true,
    avgCostForTwo: 500, minOrder: 149, deliveryFee: 30,
    tags: ["Offers Available"],
    categories: [{ id: "starters", name: "Starters" }, { id: "mains", name: "Mains" }, { id: "drinks", name: "Drinks" }],
    menu: [
      { id: "tb1", name: "Crunchy Taco", description: "Seasoned beef in a crispy shell", price: 149, isVeg: false, isBestseller: true, category: "Mains", image: "https://source.unsplash.com/600x600/?taco,food" },
      { id: "tb2", name: "Bean Burrito", description: "Warm tortilla with refried beans", price: 179, isVeg: true, category: "Mains", image: "https://source.unsplash.com/600x600/?burrito,food" },
      { id: "tb3", name: "Nachos", description: "Tortilla chips with salsa and cheese", price: 199, isVeg: true, category: "Starters", image: "https://source.unsplash.com/600x600/?nachos,food" },
    ],
  },
];

// Legacy export for backward compat
export const menuItems: MenuItem[] = restaurants.flatMap((r) => r.menu);

export const categories = [
  { id: "delivery", label: "Delivery", icon: "Bike" },
  { id: "dineout", label: "Dine-Out", icon: "UtensilsCrossed" },
  { id: "takeaway", label: "Takeaway", icon: "ShoppingBag" },
  { id: "drivethrough", label: "Drive-Through", icon: "Car" },
];

