export type OwnerOrderType = "delivery" | "dine-in" | "takeaway" | "drive-through";

export const ownerStats = {
  todaysOrders: 124,
  revenue: 87420,
  activeTables: 18,
  pendingBookings: 11,
};

export const ownerLiveOrders = [
  { id: "RB-3019", guest: "Nihar Shah", type: "dine-in" as const, items: ["Paneer Tikka", "Mushroom Soup"], status: "Incoming", elapsedSec: 75 },
  { id: "RB-3020", guest: "Priya Nair", type: "delivery" as const, items: ["Butter Chicken", "Garlic Naan"], status: "Preparing", elapsedSec: 310 },
  { id: "RB-3021", guest: "Harsh Patel", type: "takeaway" as const, items: ["Veg Biryani", "Raita"], status: "Ready", elapsedSec: 640 },
  { id: "RB-3022", guest: "Yashika Jain", type: "drive-through" as const, items: ["Classic Burger", "Cold Coffee"], status: "Incoming", elapsedSec: 40, vehicle: "GJ01AZ9921" },
  { id: "RB-3023", guest: "Mohit Rawat", type: "dine-in" as const, items: ["Dal Makhani", "Naan"], status: "Completed", elapsedSec: 940 },
];

export const ownerRevenueSeries = {
  today: [
    { label: "10:00", value: 3800 },
    { label: "12:00", value: 9200 },
    { label: "14:00", value: 13100 },
    { label: "16:00", value: 11200 },
    { label: "18:00", value: 18600 },
    { label: "20:00", value: 21400 },
    { label: "22:00", value: 10100 },
  ],
  week: [
    { label: "Mon", value: 72200 },
    { label: "Tue", value: 69900 },
    { label: "Wed", value: 78100 },
    { label: "Thu", value: 80800 },
    { label: "Fri", value: 91200 },
    { label: "Sat", value: 104200 },
    { label: "Sun", value: 96800 },
  ],
  month: [
    { label: "W1", value: 512000 },
    { label: "W2", value: 548000 },
    { label: "W3", value: 571000 },
    { label: "W4", value: 608000 },
  ],
};

export const tableGrid = Array.from({ length: 24 }).map((_, idx) => ({
  id: `T${String(idx + 1).padStart(2, "0")}`,
  capacity: idx % 3 === 0 ? 2 : idx % 3 === 1 ? 4 : 6,
  status: idx % 5 === 0 ? "reserved" : idx % 4 === 0 ? "occupied" : "free",
  area: idx < 8 ? "Indoor" : idx < 16 ? "Patio" : "Rooftop",
  x: 20 + (idx % 6) * 100,
  y: 20 + Math.floor(idx / 6) * 90,
}));

export const ownerReviews = [
  { id: "rv-1", user: "Krunal Mehta", rating: 5, date: "2026-04-26", comment: "Seating was quick and food arrived exactly in 12 mins." },
  { id: "rv-2", user: "Sakshi Vora", rating: 4, date: "2026-04-25", comment: "Loved the discount slot, table service was smooth." },
  { id: "rv-3", user: "Rahul D", rating: 3, date: "2026-04-24", comment: "Drive-through lane was slightly delayed but staff was polite." },
  { id: "rv-4", user: "Isha Pandey", rating: 5, date: "2026-04-24", comment: "Great ambience and excellent Thai curry." },
  { id: "rv-5", user: "Aarav Jain", rating: 2, date: "2026-04-22", comment: "Takeaway token moved late, packaging quality can improve." },
];

export const ownerMenuCategories = [
  {
    id: "starters",
    name: "Starters",
    enabled: true,
    items: [
      { id: "itm-1", name: "Paneer Tikka", price: 289, veg: true, inStock: true, image: "https://images.unsplash.com/photo-1601050690597-df0568f70950?w=500&q=80&auto=format&fit=crop", description: "Smoked cottage cheese cubes", variants: [{ size: "Half", price: 189 }, { size: "Full", price: 289 }] },
      { id: "itm-2", name: "Chicken Wings", price: 329, veg: false, inStock: true, image: "https://images.unsplash.com/photo-1562967916-eb82221dfb36?w=500&q=80&auto=format&fit=crop", description: "Tangy peri peri wings", variants: [{ size: "6 pcs", price: 229 }, { size: "12 pcs", price: 329 }] },
      { id: "itm-3", name: "Corn Cheese Balls", price: 249, veg: true, inStock: false, image: "https://images.unsplash.com/photo-1541014741259-de529411b96a?w=500&q=80&auto=format&fit=crop", description: "Golden crisp corn cheese", variants: [{ size: "Regular", price: 249 }] },
    ],
  },
  {
    id: "mains",
    name: "Mains",
    enabled: true,
    items: [
      { id: "itm-4", name: "Butter Chicken", price: 399, veg: false, inStock: true, image: "https://images.unsplash.com/photo-1603894584373-5ac82b2ae398?w=500&q=80&auto=format&fit=crop", description: "Rich tomato gravy", variants: [{ size: "Half", price: 279 }, { size: "Full", price: 399 }] },
      { id: "itm-5", name: "Veg Biryani", price: 319, veg: true, inStock: true, image: "https://images.unsplash.com/photo-1512058564366-18510be2db19?w=500&q=80&auto=format&fit=crop", description: "Fragrant dum biryani", variants: [{ size: "Regular", price: 319 }] },
      { id: "itm-6", name: "Thai Green Curry", price: 359, veg: true, inStock: true, image: "https://images.unsplash.com/photo-1455619452474-d2be8b1e70cd?w=500&q=80&auto=format&fit=crop", description: "Coconut basil curry", variants: [{ size: "Regular", price: 359 }] },
    ],
  },
  {
    id: "desserts",
    name: "Desserts",
    enabled: true,
    items: [
      { id: "itm-7", name: "Chocolate Lava", price: 199, veg: true, inStock: true, image: "https://images.unsplash.com/photo-1617305855058-336d8b007e8c?w=500&q=80&auto=format&fit=crop", description: "Warm chocolate center", variants: [{ size: "Single", price: 199 }] },
      { id: "itm-8", name: "Kulfi Falooda", price: 169, veg: true, inStock: true, image: "https://images.unsplash.com/photo-1621303837174-89787a7d4729?w=500&q=80&auto=format&fit=crop", description: "Classic Indian dessert", variants: [{ size: "Regular", price: 169 }] },
    ],
  },
];

export const ownerReservations = [
  { id: "BK-881", guest: "Nisha Mehta", phone: "9876543210", date: "2026-04-28", time: "08:00 PM", guests: 4, offer: "Flat 20% off", status: "pending" },
  { id: "BK-882", guest: "Kush Shah", phone: "9822001133", date: "2026-04-28", time: "08:30 PM", guests: 2, offer: "Flat 15% off", status: "confirmed" },
  { id: "BK-883", guest: "Roshni Rao", phone: "9988997766", date: "2026-04-28", time: "09:00 PM", guests: 6, offer: "Happy Hour", status: "seated" },
  { id: "BK-884", guest: "Jay Patel", phone: "9777776655", date: "2026-04-28", time: "07:30 PM", guests: 3, offer: "Flat 10%", status: "cancelled" },
  { id: "BK-885", guest: "Aisha Khan", phone: "9666644401", date: "2026-04-29", time: "01:00 PM", guests: 5, offer: "Lunch Saver", status: "pending" },
];

export const pickupPipeline = [
  { id: "PU-191", token: "A21", mode: "takeaway", countdownMin: 11, status: "Received", vehicle: "-" },
  { id: "PU-192", token: "D08", mode: "drive-through", countdownMin: 6, status: "Preparing", vehicle: "GJ-01-QC-4141" },
  { id: "PU-193", token: "A22", mode: "takeaway", countdownMin: 3, status: "Ready", vehicle: "-" },
  { id: "PU-194", token: "D09", mode: "drive-through", countdownMin: 1, status: "Picked Up", vehicle: "GJ-27-KK-9002" },
];

export const ownerOffers = [
  { id: "OF-91", name: "Flat 20% Dinner", type: "percent", value: 20, orderTypes: ["dine-in"], usage: 287, status: "active" },
  { id: "OF-92", name: "BOGO Burger", type: "bogo", value: 1, orderTypes: ["delivery", "takeaway"], usage: 142, status: "scheduled" },
  { id: "OF-93", name: "Flat Rs 100 Off", type: "flat", value: 100, orderTypes: ["drive-through", "takeaway"], usage: 389, status: "expired" },
];

export const adminStats = {
  restaurants: 1824,
  users: 521004,
  ordersToday: 48492,
  revenueToday: 18750000,
  pendingApprovals: 38,
};

export const adminRevenueTrend = [
  { label: "Mon", delivery: 21, dineIn: 8, takeaway: 6 },
  { label: "Tue", delivery: 24, dineIn: 9, takeaway: 7 },
  { label: "Wed", delivery: 22, dineIn: 8, takeaway: 7.5 },
  { label: "Thu", delivery: 26, dineIn: 10, takeaway: 8.2 },
  { label: "Fri", delivery: 30, dineIn: 12, takeaway: 9.5 },
  { label: "Sat", delivery: 34, dineIn: 15, takeaway: 11.2 },
  { label: "Sun", delivery: 31, dineIn: 14, takeaway: 10.5 },
];

export const adminRestaurants = [
  { id: "RST-501", name: "Spice Garden", owner: "Nirav Patel", city: "Ahmedabad", status: "active", rating: 4.5, ordersToday: 219, revenue: 178900 },
  { id: "RST-502", name: "Saffron Story", owner: "Nina Kapoor", city: "Surat", status: "pending", rating: 4.2, ordersToday: 112, revenue: 92400 },
  { id: "RST-503", name: "Wok Nation", owner: "Rakesh Jain", city: "Vadodara", status: "suspended", rating: 3.8, ordersToday: 41, revenue: 28600 },
  { id: "RST-504", name: "Bowl & Brew", owner: "Divya Nair", city: "Ahmedabad", status: "active", rating: 4.7, ordersToday: 291, revenue: 221400 },
  { id: "RST-505", name: "Burger Foundry", owner: "Arjun Menon", city: "Rajkot", status: "active", rating: 4.1, ordersToday: 132, revenue: 88400 },
  { id: "RST-506", name: "The Curry Dock", owner: "Komal Shah", city: "Ahmedabad", status: "pending", rating: 4.0, ordersToday: 63, revenue: 43200 },
];

export const adminUsers = [
  { id: "USR-401", name: "Rohit Shah", email: "rohit.shah@example.com", phone: "9898001100", joined: "2025-11-22", totalOrders: 88, status: "active" },
  { id: "USR-402", name: "Maya Iyer", email: "maya.iyer@example.com", phone: "9825412340", joined: "2026-01-03", totalOrders: 31, status: "active" },
  { id: "USR-403", name: "Rina Das", email: "rina.das@example.com", phone: "9011223344", joined: "2025-08-17", totalOrders: 12, status: "blocked" },
  { id: "USR-404", name: "Saurav Singh", email: "saurav.singh@example.com", phone: "9099988877", joined: "2025-09-10", totalOrders: 53, status: "active" },
  { id: "USR-405", name: "Asha Verma", email: "asha.verma@example.com", phone: "9376622110", joined: "2026-02-18", totalOrders: 9, status: "active" },
];

export const adminOrders = [
  { id: "ORD-9001", restaurant: "Spice Garden", city: "Ahmedabad", orderType: "delivery", status: "completed", amount: 799, createdAt: "2026-04-27 12:14" },
  { id: "ORD-9002", restaurant: "Saffron Story", city: "Surat", orderType: "dine-in", status: "pending", amount: 1499, createdAt: "2026-04-27 12:17" },
  { id: "ORD-9003", restaurant: "Burger Foundry", city: "Rajkot", orderType: "takeaway", status: "in-progress", amount: 459, createdAt: "2026-04-27 12:19" },
  { id: "ORD-9004", restaurant: "Wok Nation", city: "Vadodara", orderType: "drive-through", status: "cancelled", amount: 619, createdAt: "2026-04-27 12:20" },
  { id: "ORD-9005", restaurant: "Bowl & Brew", city: "Ahmedabad", orderType: "delivery", status: "completed", amount: 1139, createdAt: "2026-04-27 12:21" },
  { id: "ORD-9006", restaurant: "Spice Garden", city: "Ahmedabad", orderType: "dine-in", status: "completed", amount: 1789, createdAt: "2026-04-27 12:23" },
];

export const adminFinancialRows = [
  { restaurant: "Spice Garden", orders: 612, revenue: 487500, commission: 68250, payout: "pending" },
  { restaurant: "Bowl & Brew", orders: 548, revenue: 431200, commission: 60368, payout: "paid" },
  { restaurant: "Wok Nation", orders: 303, revenue: 213900, commission: 29946, payout: "hold" },
  { restaurant: "Burger Foundry", orders: 451, revenue: 292100, commission: 40894, payout: "pending" },
];

export const adminAgents = [
  { id: "AG-101", name: "Amit Rana", city: "Ahmedabad", status: "online", deliveriesToday: 21, rating: 4.8, earnings: 1480 },
  { id: "AG-102", name: "Kiran Solanki", city: "Surat", status: "on-delivery", deliveriesToday: 16, rating: 4.6, earnings: 1230 },
  { id: "AG-103", name: "Milan Joshi", city: "Ahmedabad", status: "offline", deliveriesToday: 11, rating: 4.4, earnings: 760 },
  { id: "AG-104", name: "Rehan Khan", city: "Vadodara", status: "online", deliveriesToday: 19, rating: 4.7, earnings: 1360 },
];

export const adminSupportTickets = [
  { id: "SUP-8801", user: "Rohit Shah", issue: "Refund not received for cancelled order", assignee: "Megha", status: "Open", priority: "High" },
  { id: "SUP-8802", user: "Maya Iyer", issue: "Wrong item delivered", assignee: "Kabir", status: "In Progress", priority: "Medium" },
  { id: "SUP-8803", user: "Asha Verma", issue: "Restaurant did not honor offer", assignee: "Anita", status: "Resolved", priority: "Low" },
];

export const adminTopRestaurants = [
  { name: "Bowl & Brew", city: "Ahmedabad", orders: 3210, revenue: 2410000 },
  { name: "Spice Garden", city: "Ahmedabad", orders: 2980, revenue: 2260000 },
  { name: "Saffron Story", city: "Surat", orders: 2450, revenue: 1840000 },
  { name: "Wok Nation", city: "Vadodara", orders: 1920, revenue: 1380000 },
];

export const peakHourHeatmap = [
  [2, 4, 6, 8, 12, 16, 22],
  [3, 5, 7, 10, 14, 18, 25],
  [4, 6, 9, 13, 18, 24, 31],
  [5, 7, 11, 14, 20, 27, 36],
  [6, 9, 12, 18, 24, 32, 40],
  [8, 12, 16, 21, 28, 36, 45],
  [7, 10, 14, 20, 26, 33, 39],
];
