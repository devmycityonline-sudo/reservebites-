export const deliveryAgentStats = {
  activeDeliveries: 3,
  earningsToday: 1840,
  tipsToday: 320,
  onTimeRate: 97,
};

export const deliveryAgentLocation = {
  area: "Satellite",
  city: "Ahmedabad",
};

export const activeAssignment = {
  id: "DEL-4210",
  restaurant: {
    name: "Spice Garden",
    address: "Satellite Road, Ahmedabad",
    distanceKm: 2.4,
  },
  customer: {
    name: "Riya Mehta",
    address: "Shivalik Arc, Bopal",
    phone: "9898001100",
  },
  items: ["Paneer Tikka", "Veg Biryani", "Mango Lassi"],
  earnings: 165,
  tip: 25,
  etaMin: 18,
  status: "Assigned" as const,
  orderValue: 548,
};

export const assignmentSteps = ["Assigned", "Picked Up", "On the Way", "Delivered"] as const;

export const incomingOrder = {
  id: "IN-9921",
  restaurant: "Bowl & Brew",
  distanceKm: 3.1,
  earnings: 142,
  etaMin: 24,
  countdownSec: 10,
};

export const deliveryHistory = [
  {
    id: "H-1001",
    restaurant: "Spice Garden",
    area: "Bopal",
    amount: 168,
    date: "2026-05-19",
    status: "Delivered" as const,
    durationMin: 24,
    breakdown: { base: 145, tips: 23, surge: 0 },
    route: "Satellite Road → S.G. Highway → Bopal",
  },
  {
    id: "H-1002",
    restaurant: "Burger Foundry",
    area: "Prahladnagar",
    amount: 122,
    date: "2026-05-18",
    status: "Delayed" as const,
    durationMin: 31,
    breakdown: { base: 112, tips: 10, surge: 0 },
    route: "Drive-thru pickup → Jodhpur Crossroads",
  },
  {
    id: "H-1003",
    restaurant: "The Curry Dock",
    area: "Navrangpura",
    amount: 98,
    date: "2026-05-18",
    status: "Cancelled" as const,
    durationMin: 0,
    breakdown: { base: 0, tips: 0, surge: 0 },
    route: "Cancelled before pickup",
  },
  {
    id: "H-1004",
    restaurant: "Saffron Story",
    area: "Vastrapur",
    amount: 176,
    date: "2026-05-17",
    status: "Delivered" as const,
    durationMin: 26,
    breakdown: { base: 150, tips: 16, surge: 10 },
    route: "Restaurant → Vastrapur Lakefront",
  },
];

export const earningsSeries = {
  today: [
    { label: "8 AM", value: 120 },
    { label: "10 AM", value: 340 },
    { label: "12 PM", value: 580 },
    { label: "2 PM", value: 420 },
    { label: "4 PM", value: 650 },
    { label: "6 PM", value: 760 },
    { label: "8 PM", value: 540 },
  ],
  week: [
    { label: "Mon", value: 1180 },
    { label: "Tue", value: 1540 },
    { label: "Wed", value: 1460 },
    { label: "Thu", value: 1700 },
    { label: "Fri", value: 1890 },
    { label: "Sat", value: 2140 },
    { label: "Sun", value: 1620 },
  ],
  month: [
    { label: "W1", value: 6800 },
    { label: "W2", value: 7420 },
    { label: "W3", value: 8090 },
    { label: "W4", value: 9630 },
  ],
};

export const profileSeed = {
  name: "Aarav Patel",
  email: "aarav.patel@reservebites.com",
  phone: "9876504321",
  vehicleType: "Scooter",
  rating: 4.9,
  totalDeliveries: 1842,
  activeSince: "2025-02-14",
  successRate: 98.7,
};
