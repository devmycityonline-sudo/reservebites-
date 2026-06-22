import { useEffect, useMemo, useState } from "react";
import type { PointerEvent as ReactPointerEvent } from "react";
import { Building2, CalendarRange, ChevronDown, ChevronRight, Globe2, ImagePlus, MapPinned, Plus, Search, Star, Store, Trash2 } from "lucide-react";
import { AnimatePresence, motion } from "framer-motion";
import { useLocation } from "react-router-dom";
import { toast } from "sonner";

import OwnerPanelLayout from "@/components/panel/OwnerPanelLayout";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";


type RestaurantStatus = "active" | "busy" | "closed" | "suspended";

type RestaurantRecord = {
  id: string;
  name: string;
  cuisine: string;
  status: RestaurantStatus;
  branches: number;
  rating: number;
  image: string;
  logo: string;
  description: string;
  phone: string;
  email: string;
  gst: string;
  fssai: string;
  address: string;
  city: string;
  state: string;
  pincode: string;
  openingHours: string;
  location: { x: number; y: number };
  revenue: number;
  liveOrders: number;
  tables: number;
  manager: string;
};

type BranchRecord = {
  id: string;
  name: string;
  address: string;
  manager: string;
  liveOrders: number;
  tables: number;
  status: RestaurantStatus;
  analyticsLink: string;
};

type RestaurantFormErrors = Partial<Record<keyof Omit<RestaurantFormState, "logo" | "coverImage" | "location">, string>> & {
  logo?: string;
  coverImage?: string;
  location?: string;
};

type RestaurantFormState = {
  name: string;
  description: string;
  cuisineType: string;
  phoneNumber: string;
  email: string;
  gstNumber: string;
  fssaiNumber: string;
  address: string;
  city: string;
  state: string;
  pincode: string;
  openingHours: string;
  logo: string | null;
  coverImage: string | null;
  location: { x: number; y: number };
};

type BranchFormState = {
  branchName: string;
  address: string;
  phone: string;
  manager: string;
  seatingCapacity: string;
  deliveryRadius: string;
  operatingHours: string;
};

const restaurantsSeed: RestaurantRecord[] = [
  {
    id: "RST-101",
    name: "Spice Garden",
    cuisine: "North Indian, Mughlai",
    status: "active",
    branches: 3,
    rating: 4.8,
    image: "https://images.unsplash.com/photo-1414235077428-338989a2e8c0?w=900&q=80&auto=format&fit=crop",
    logo: "https://images.unsplash.com/photo-1547592180-85f173990554?w=300&q=80&auto=format&fit=crop",
    description: "Premium dine-in destination with a curated banquet and express takeaway lanes.",
    phone: "9876543210",
    email: "hello@spicegarden.com",
    gst: "24AAAAA0000A1Z5",
    fssai: "12345678901234",
    address: "Satellite Road, Ahmedabad",
    city: "Ahmedabad",
    state: "Gujarat",
    pincode: "380015",
    openingHours: "10:00 AM - 11:30 PM",
    location: { x: 38, y: 56 },
    revenue: 248900,
    liveOrders: 42,
    tables: 34,
    manager: "Aditi Shah",
  },
  {
    id: "RST-102",
    name: "Bowl & Brew",
    cuisine: "Asian Fusion, Cafe",
    status: "busy",
    branches: 2,
    rating: 4.7,
    image: "https://images.unsplash.com/photo-1521017432531-fbd92d768814?w=900&q=80&auto=format&fit=crop",
    logo: "https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?w=300&q=80&auto=format&fit=crop",
    description: "Coffee, ramen, and all-day dining with fast service peaks during lunch.",
    phone: "9898001100",
    email: "team@bowlbrew.com",
    gst: "24BBBBB0000B1Z2",
    fssai: "12345678909876",
    address: "Bodakdev, Ahmedabad",
    city: "Ahmedabad",
    state: "Gujarat",
    pincode: "380054",
    openingHours: "08:30 AM - 10:30 PM",
    location: { x: 62, y: 44 },
    revenue: 194600,
    liveOrders: 58,
    tables: 28,
    manager: "Neha Patel",
  },
  {
    id: "RST-103",
    name: "Saffron Story",
    cuisine: "Modern Indian",
    status: "closed",
    branches: 1,
    rating: 4.4,
    image: "https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?w=900&q=80&auto=format&fit=crop",
    logo: "https://images.unsplash.com/photo-1458642849426-cfb724f15ef7?w=300&q=80&auto=format&fit=crop",
    description: "Seasonal tasting menus and premium private dining experiences.",
    phone: "9825412340",
    email: "reserve@saffronstory.in",
    gst: "24CCCCC0000C1Z9",
    fssai: "12345678906543",
    address: "Hazira Road, Surat",
    city: "Surat",
    state: "Gujarat",
    pincode: "395001",
    openingHours: "12:00 PM - 03:00 PM, 07:00 PM - 11:00 PM",
    location: { x: 44, y: 70 },
    revenue: 98000,
    liveOrders: 4,
    tables: 16,
    manager: "Rahul Mehta",
  },
];

const branchSeed: Record<string, BranchRecord[]> = {
  "RST-101": [
    { id: "BR-101A", name: "MG Road Branch", address: "MG Road, Ahmedabad", manager: "Aditi Shah", liveOrders: 18, tables: 14, status: "active", analyticsLink: "/restaurant-panel/analytics" },
    { id: "BR-101B", name: "Satellite Branch", address: "Satellite Circle, Ahmedabad", manager: "Kunal Desai", liveOrders: 11, tables: 10, status: "busy", analyticsLink: "/restaurant-panel/analytics" },
    { id: "BR-101C", name: "Airport Kiosk", address: "Airport Arrival, Ahmedabad", manager: "Riya Bhatt", liveOrders: 6, tables: 5, status: "closed", analyticsLink: "/restaurant-panel/analytics" },
  ],
  "RST-102": [
    { id: "BR-102A", name: "Bodakdev Lounge", address: "Bodakdev, Ahmedabad", manager: "Neha Patel", liveOrders: 24, tables: 12, status: "busy", analyticsLink: "/restaurant-panel/analytics" },
    { id: "BR-102B", name: "Drive-to Cafe", address: "SG Highway, Ahmedabad", manager: "Parth Shah", liveOrders: 9, tables: 8, status: "active", analyticsLink: "/restaurant-panel/analytics" },
  ],
  "RST-103": [
    { id: "BR-103A", name: "Hazira Dining", address: "Hazira Road, Surat", manager: "Rahul Mehta", liveOrders: 4, tables: 16, status: "closed", analyticsLink: "/restaurant-panel/analytics" },
  ],
};

const statusTone: Record<RestaurantStatus, "green" | "amber" | "slate" | "red"> = {
  active: "green",
  busy: "amber",
  closed: "slate",
  suspended: "red",
};

const statusLabel: Record<RestaurantStatus, string> = {
  active: "Active",
  busy: "Busy",
  closed: "Closed",
  suspended: "Suspended",
};

const defaultRestaurantForm: RestaurantFormState = {
  name: "",
  description: "",
  cuisineType: "",
  phoneNumber: "",
  email: "",
  gstNumber: "",
  fssaiNumber: "",
  address: "",
  city: "",
  state: "",
  pincode: "",
  openingHours: "",
  logo: null,
  coverImage: null,
  location: { x: 48, y: 46 },
};

const defaultBranchForm: BranchFormState = {
  branchName: "",
  address: "",
  phone: "",
  manager: "",
  seatingCapacity: "",
  deliveryRadius: "",
  operatingHours: "",
};

const OwnerRestaurantsManagement = () => {
  const { pathname } = useLocation();
  const isBranchesView = pathname.includes("branches");
  const [restaurants, setRestaurants] = useState(restaurantsSeed);
  const [selectedId, setSelectedId] = useState(restaurantsSeed[0].id);
  const [expandedRestaurants, setExpandedRestaurants] = useState<Record<string, boolean>>({ [restaurantsSeed[0].id]: true });
  const [addRestaurantOpen, setAddRestaurantOpen] = useState(pathname.endsWith("/add"));
  const [addBranchOpen, setAddBranchOpen] = useState(pathname.endsWith("/branches/add"));
  const [switchingBranch, setSwitchingBranch] = useState<string | null>(null);
  const [restaurantForm, setRestaurantForm] = useState<RestaurantFormState>(defaultRestaurantForm);
  const [branchForm, setBranchForm] = useState<BranchFormState>(defaultBranchForm);
  const [restaurantErrors, setRestaurantErrors] = useState<RestaurantFormErrors>({});
  const [restaurantSaving, setRestaurantSaving] = useState(false);
  const [branchErrors, setBranchErrors] = useState<Partial<Record<keyof BranchFormState, string>>>({});
  const [branchSaving, setBranchSaving] = useState(false);
  const [previewLogo, setPreviewLogo] = useState<string | null>(null);
  const [previewCover, setPreviewCover] = useState<string | null>(null);
  const [mapDragActive, setMapDragActive] = useState(false);

  const selectedRestaurant = useMemo(() => restaurants.find((item) => item.id === selectedId) ?? restaurants[0], [restaurants, selectedId]);
  const selectedBranches = branchSeed[selectedRestaurant.id] ?? [];

  useEffect(() => {
    setAddRestaurantOpen(pathname.endsWith("/add"));
    setAddBranchOpen(pathname.endsWith("/branches/add"));
  }, [pathname]);

  useEffect(() => {
    setExpandedRestaurants((prev) => ({ ...prev, [selectedRestaurant.id]: true }));
  }, [selectedRestaurant.id]);

  const toggleRestaurant = (id: string) => {
    setExpandedRestaurants((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const updateRestaurant = (id: string, patch: Partial<RestaurantRecord>) => {
    setRestaurants((prev) => prev.map((item) => (item.id === id ? { ...item, ...patch } : item)));
  };

  const handleBranchSwitch = (restaurantId: string, branchName: string) => {
    setSwitchingBranch(`${restaurantId}-${branchName}`);
    window.setTimeout(() => {
      setSelectedId(restaurantId);
      toast.success(`Switched to ${branchName}`);
      setSwitchingBranch(null);
    }, 700);
  };

  const validateRestaurant = () => {
    const errors: RestaurantFormErrors = {};
    if (!restaurantForm.name.trim()) errors.name = "Restaurant name is required";
    if (!restaurantForm.description.trim()) errors.description = "Description is required";
    if (!restaurantForm.cuisineType.trim()) errors.cuisineType = "Cuisine type is required";
    if (!/^\d{10}$/.test(restaurantForm.phoneNumber)) errors.phoneNumber = "Phone number must be 10 digits";
    if (!/^\S+@\S+\.\S+$/.test(restaurantForm.email)) errors.email = "Enter a valid email";
    if (!restaurantForm.gstNumber.trim()) errors.gstNumber = "GST number is required";
    if (!restaurantForm.fssaiNumber.trim()) errors.fssaiNumber = "FSSAI number is required";
    if (!restaurantForm.address.trim()) errors.address = "Address is required";
    if (!restaurantForm.city.trim()) errors.city = "City is required";
    if (!restaurantForm.state.trim()) errors.state = "State is required";
    if (!/^\d{6}$/.test(restaurantForm.pincode)) errors.pincode = "Pincode must be 6 digits";
    if (!restaurantForm.openingHours.trim()) errors.openingHours = "Opening hours are required";
    if (!restaurantForm.logo) errors.logo = "Upload a logo";
    if (!restaurantForm.coverImage) errors.coverImage = "Upload a cover image";
    if (!restaurantForm.location) errors.location = "Choose a map location";
    setRestaurantErrors(errors);
    return errors;
  };

  const validateBranch = () => {
    const errors: Partial<Record<keyof BranchFormState, string>> = {};
    if (!branchForm.branchName.trim()) errors.branchName = "Branch name is required";
    if (!branchForm.address.trim()) errors.address = "Address is required";
    if (!/^\d{10}$/.test(branchForm.phone)) errors.phone = "Phone must be 10 digits";
    if (!branchForm.manager.trim()) errors.manager = "Manager is required";
    if (!branchForm.seatingCapacity.trim()) errors.seatingCapacity = "Seating capacity is required";
    if (!branchForm.deliveryRadius.trim()) errors.deliveryRadius = "Delivery radius is required";
    if (!branchForm.operatingHours.trim()) errors.operatingHours = "Operating hours are required";
    setBranchErrors(errors);
    return errors;
  };

  const submitRestaurant = () => {
    const errors = validateRestaurant();
    if (Object.keys(errors).length > 0) {
      toast.error("Fix the highlighted restaurant fields");
      return;
    }

    setRestaurantSaving(true);
    window.setTimeout(() => {
      const id = `RST-${String(restaurants.length + 101).padStart(3, "0")}`;
      setRestaurants((prev) => [
        {
          ...prev[0],
          id,
          name: restaurantForm.name,
          cuisine: restaurantForm.cuisineType,
          status: "active",
          branches: 1,
          rating: 5,
          image: previewCover ?? prev[0].image,
          logo: previewLogo ?? prev[0].logo,
          description: restaurantForm.description,
          phone: restaurantForm.phoneNumber,
          email: restaurantForm.email,
          gst: restaurantForm.gstNumber,
          fssai: restaurantForm.fssaiNumber,
          address: restaurantForm.address,
          city: restaurantForm.city,
          state: restaurantForm.state,
          pincode: restaurantForm.pincode,
          openingHours: restaurantForm.openingHours,
          location: restaurantForm.location,
          revenue: 0,
          liveOrders: 0,
          tables: 0,
          manager: "Pending Assignment",
        },
        ...prev,
      ]);
      setSelectedId(id);
      setRestaurantForm(defaultRestaurantForm);
      setPreviewLogo(null);
      setPreviewCover(null);
      setRestaurantSaving(false);
      setAddRestaurantOpen(false);
      toast.success("Restaurant created");
    }, 900);
  };

  const submitBranch = () => {
    const errors = validateBranch();
    if (Object.keys(errors).length > 0) {
      toast.error("Fix the highlighted branch fields");
      return;
    }

    setBranchSaving(true);
    window.setTimeout(() => {
      toast.success("Branch created");
      setBranchSaving(false);
      setAddBranchOpen(false);
      setBranchForm(defaultBranchForm);
    }, 900);
  };

  const onUpload = (kind: "logo" | "cover", file: File | null) => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    if (kind === "logo") {
      setPreviewLogo(url);
      setRestaurantForm((prev) => ({ ...prev, logo: url }));
      setRestaurantErrors((prev) => ({ ...prev, logo: undefined }));
    } else {
      setPreviewCover(url);
      setRestaurantForm((prev) => ({ ...prev, coverImage: url }));
      setRestaurantErrors((prev) => ({ ...prev, coverImage: undefined }));
    }
  };

  const mapPointer = (event: ReactPointerEvent<HTMLDivElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const x = Math.min(92, Math.max(8, ((event.clientX - rect.left) / rect.width) * 100));
    const y = Math.min(92, Math.max(8, ((event.clientY - rect.top) / rect.height) * 100));
    setRestaurantForm((prev) => ({ ...prev, location: { x, y } }));
    setRestaurantErrors((prev) => ({ ...prev, location: undefined }));
  };

  const branchRows = useMemo(
    () => restaurants.map((restaurant) => ({ restaurant, branches: branchSeed[restaurant.id] ?? [] })),
    [restaurants],
  );

  return (
    <OwnerPanelLayout>
      <motion.div className="space-y-6" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25 }}>
        <div className="sticky top-4 z-10 flex items-start justify-between gap-3 rounded-3xl border border-orange-100 bg-white/95 p-4 shadow-sm backdrop-blur-md">
          <div>
            <p className="inline-flex items-center gap-2 rounded-full bg-orange-50 px-3 py-1 text-xs font-semibold uppercase tracking-[0.18em] text-orange-600">
              <Building2 className="h-3.5 w-3.5" /> Restaurant Hub
            </p>
            <h1 className="mt-2 text-2xl font-bold text-slate-800">Restaurant Management</h1>
            <p className="mt-1 max-w-2xl text-sm text-slate-500">
              {isBranchesView
                ? "Review and manage every branch in one place with quick actions for switch, analytics, and lifecycle updates."
                : "Manage restaurants and review operational health from one premium control center."}
            </p>
          </div>

          <div className="flex flex-col items-end gap-2">
            <Button
              className="rounded-2xl bg-orange-500 px-5 py-3 text-white shadow-lg shadow-orange-100 transition-all duration-300 hover:scale-[1.02] hover:bg-orange-600 active:scale-[0.98]"
              onClick={() => (isBranchesView ? setAddBranchOpen(true) : setAddRestaurantOpen(true))}
            >
              <Plus className="mr-2 h-4 w-4" /> {isBranchesView ? "Add Branch" : "Add Restaurant"}
            </Button>
            <div className="text-xs text-slate-400">Sticky top-right CTA</div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 rounded-2xl bg-white p-2 shadow-sm">
          <div className="ml-auto hidden rounded-full bg-orange-50 px-3 py-2 text-xs font-semibold text-orange-700 md:inline-flex">
            <Store className="mr-2 h-3.5 w-3.5" />
            {isBranchesView
              ? `${Object.values(branchSeed).flat().length} branches across ${restaurants.length} restaurants`
              : `${restaurants.length} restaurants`}
          </div>
        </div>

        <AnimatePresence mode="wait">
          {!isBranchesView ? (
            <motion.div
              key="restaurants-view"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.22 }}
              className="grid gap-4 lg:grid-cols-[360px_1fr]"
            >
              <div className="space-y-4">
                <div className="rounded-2xl bg-white p-4 shadow-sm">
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <Input placeholder="Search restaurants" className="h-11 rounded-xl border-slate-200 pl-10" />
                  </div>
                </div>

                <div className="space-y-3">
                  {restaurants.map((restaurant) => {
                    const isSelected = selectedRestaurant.id === restaurant.id;
                    return (
                      <motion.button
                        key={restaurant.id}
                        type="button"
                        whileHover={{ y: -3 }}
                        onClick={() => setSelectedId(restaurant.id)}
                        className={cn(
                          "group w-full rounded-3xl border bg-white p-4 text-left shadow-sm transition-all duration-300",
                          isSelected ? "border-orange-400 shadow-lg shadow-orange-100" : "border-slate-100 hover:border-orange-200 hover:shadow-lg hover:shadow-orange-100/60",
                        )}
                      >
                        <div className="flex items-start gap-3">
                          <img src={restaurant.logo} alt={restaurant.name} className="h-14 w-14 rounded-2xl object-cover transition-transform duration-300 group-hover:scale-105" />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-2">
                              <div>
                                <p className="truncate text-base font-bold text-slate-800">{restaurant.name}</p>
                                <p className="text-xs text-slate-500">{restaurant.cuisine}</p>
                              </div>
                              <span
                                className={cn(
                                  "inline-flex rounded-full px-2 py-1 text-[11px] font-semibold",
                                  restaurant.status === "active"
                                    ? "bg-green-100 text-green-700"
                                    : restaurant.status === "busy"
                                      ? "bg-orange-100 text-orange-700"
                                      : restaurant.status === "closed"
                                        ? "bg-slate-100 text-slate-600"
                                        : "bg-red-100 text-red-700",
                                )}
                              >
                                {statusLabel[restaurant.status]}
                              </span>
                            </div>
                            <div className="mt-3 grid grid-cols-2 gap-2 text-xs text-slate-500">
                              <span>City: {restaurant.city}</span>
                              <span>Rating: {restaurant.rating.toFixed(1)}</span>
                              <span>Live orders: {restaurant.liveOrders}</span>
                              <span>Tables: {restaurant.tables}</span>
                            </div>
                          </div>
                        </div>
                      </motion.button>
                    );
                  })}
                </div>
              </div>

              <motion.div
                key={selectedRestaurant.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.2 }}
                className="space-y-4 rounded-3xl bg-white p-4 shadow-sm"
              >
                <div className="overflow-hidden rounded-3xl border border-slate-100 bg-slate-50">
                  <img src={selectedRestaurant.image} alt={selectedRestaurant.name} className="h-56 w-full object-cover" />
                </div>

                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="inline-flex items-center gap-2 rounded-full bg-orange-50 px-3 py-1 text-xs font-semibold text-orange-600">
                      <Star className="h-3.5 w-3.5" /> {selectedRestaurant.rating.toFixed(1)} rating
                    </div>
                    <h2 className="mt-3 text-2xl font-bold text-slate-800">{selectedRestaurant.name}</h2>
                    <p className="mt-1 text-sm text-slate-500">{selectedRestaurant.cuisine}</p>
                  </div>

                  <span
                    className={cn(
                      "inline-flex rounded-full px-3 py-1 text-xs font-semibold",
                      selectedRestaurant.status === "active"
                        ? "bg-green-100 text-green-700"
                        : selectedRestaurant.status === "busy"
                          ? "bg-orange-100 text-orange-700"
                          : selectedRestaurant.status === "closed"
                            ? "bg-slate-100 text-slate-600"
                            : "bg-red-100 text-red-700",
                    )}
                  >
                    {statusLabel[selectedRestaurant.status]}
                  </span>
                </div>

                <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
                  {[
                    { label: "Revenue", value: `Rs ${selectedRestaurant.revenue.toLocaleString()}` },
                    { label: "Live Orders", value: selectedRestaurant.liveOrders },
                    { label: "Tables", value: selectedRestaurant.tables },
                    { label: "Status", value: statusLabel[selectedRestaurant.status] },
                  ].map((item) => (
                    <div key={item.label} className="rounded-2xl border border-slate-100 bg-gradient-to-br from-white to-orange-50/40 p-4">
                      <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">{item.label}</p>
                      <p className="mt-2 text-lg font-bold text-slate-800">{item.value}</p>
                    </div>
                  ))}
                </div>

                <div className="grid gap-4 lg:grid-cols-[1fr_280px]">
                  <div className="space-y-4 rounded-2xl border border-slate-100 p-4">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-bold uppercase tracking-wide text-slate-500">Details</h3>
                      <span className="text-xs text-slate-400">Updated live</span>
                    </div>
                    <div className="grid gap-2 text-sm text-slate-600 sm:grid-cols-2">
                      <p><span className="font-semibold text-slate-800">Manager:</span> {selectedRestaurant.manager}</p>
                      <p><span className="font-semibold text-slate-800">Phone:</span> {selectedRestaurant.phone}</p>
                      <p><span className="font-semibold text-slate-800">Email:</span> {selectedRestaurant.email}</p>
                      <p><span className="font-semibold text-slate-800">GST:</span> {selectedRestaurant.gst}</p>
                      <p><span className="font-semibold text-slate-800">FSSAI:</span> {selectedRestaurant.fssai}</p>
                      <p><span className="font-semibold text-slate-800">Hours:</span> {selectedRestaurant.openingHours}</p>
                      <p className="sm:col-span-2"><span className="font-semibold text-slate-800">Address:</span> {selectedRestaurant.address}, {selectedRestaurant.city}, {selectedRestaurant.state} - {selectedRestaurant.pincode}</p>
                      <p className="sm:col-span-2"><span className="font-semibold text-slate-800">Description:</span> {selectedRestaurant.description}</p>
                    </div>
                  </div>

                  <div className="space-y-3 rounded-2xl border border-slate-100 p-4">
                    <h3 className="text-sm font-bold uppercase tracking-wide text-slate-500">Quick Actions</h3>
                    <Button variant="outline" className="w-full justify-start rounded-xl border-orange-200 transition-all duration-300 hover:bg-orange-50" onClick={() => updateRestaurant(selectedRestaurant.id, { status: selectedRestaurant.status === "active" ? "busy" : "active" })}>
                      <Globe2 className="mr-2 h-4 w-4" /> Open Dashboard
                    </Button>
                    <Button variant="outline" className="w-full justify-start rounded-xl border-orange-200 transition-all duration-300 hover:bg-orange-50" onClick={() => toast.info("Restaurant edit flow can be connected here") }>
                      <ChevronRight className="mr-2 h-4 w-4" /> Edit Restaurant
                    </Button>
                    <Button variant="outline" className="w-full justify-start rounded-xl border-red-200 text-red-600 transition-all duration-300 hover:bg-red-50" onClick={() => setRestaurants((prev) => prev.filter((item) => item.id !== selectedRestaurant.id))}>
                      <Trash2 className="mr-2 h-4 w-4" /> Delete Restaurant
                    </Button>
                  </div>
                </div>
              </motion.div>
            </motion.div>
          ) : (
            <motion.div
              key="branches-view"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.22 }}
              className="space-y-4"
            >
              {branchRows.map(({ restaurant, branches }) => {
                const open = Boolean(expandedRestaurants[restaurant.id]);
                return (
                  <div key={restaurant.id} className="overflow-hidden rounded-3xl bg-white shadow-sm">
                    <button
                      type="button"
                      onClick={() => toggleRestaurant(restaurant.id)}
                      className="flex w-full items-center justify-between gap-4 p-4 text-left transition-all duration-300 hover:bg-orange-50/50"
                    >
                      <div className="flex items-center gap-3">
                        <img src={restaurant.logo} alt={restaurant.name} className="h-12 w-12 rounded-2xl object-cover" />
                        <div>
                          <p className="font-bold text-slate-800">{restaurant.name}</p>
                          <p className="text-sm text-slate-500">{restaurant.cuisine}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="rounded-full bg-orange-50 px-3 py-1 text-xs font-semibold text-orange-700">{branches.length} branches</span>
                        <ChevronDown className={cn("h-4 w-4 text-slate-400 transition-transform duration-300", open && "rotate-180")} />
                      </div>
                    </button>

                    <AnimatePresence initial={false}>
                      {open ? (
                        <motion.div
                          initial={{ height: 0, opacity: 0 }}
                          animate={{ height: "auto", opacity: 1 }}
                          exit={{ height: 0, opacity: 0 }}
                          transition={{ duration: 0.22 }}
                          className="overflow-hidden border-t border-slate-100"
                        >
                          <div className="grid gap-3 p-4 md:grid-cols-2 xl:grid-cols-3">
                            {branches.map((branch, index) => (
                              <motion.div
                                key={branch.id}
                                initial={{ opacity: 0, y: 8 }}
                                animate={{ opacity: 1, y: 0 }}
                                transition={{ delay: index * 0.06 }}
                                className="rounded-2xl border border-slate-100 bg-gradient-to-br from-white to-orange-50/40 p-4 shadow-sm transition-all duration-300 hover:-translate-y-1 hover:border-orange-200 hover:shadow-lg hover:shadow-orange-100/60"
                              >
                                <div className="flex items-start justify-between gap-3">
                                  <div>
                                    <p className="font-semibold text-slate-800">{branch.name}</p>
                                    <p className="mt-1 text-sm text-slate-500">{branch.address}</p>
                                  </div>
                                  <span className={cn("inline-flex rounded-full px-2 py-1 text-[11px] font-semibold", branch.status === "active" ? "bg-green-100 text-green-700" : branch.status === "busy" ? "bg-orange-100 text-orange-700" : branch.status === "closed" ? "bg-slate-100 text-slate-600" : "bg-red-100 text-red-700")}>{statusLabel[branch.status]}</span>
                                </div>

                                <div className="mt-3 grid grid-cols-2 gap-2 text-xs text-slate-500">
                                  <span>Manager: {branch.manager}</span>
                                  <span>Live Orders: {branch.liveOrders}</span>
                                  <span>Tables: {branch.tables}</span>
                                  <span>Status: {branch.status}</span>
                                </div>

                                <div className="mt-4 grid gap-2">
                                  <Button className="justify-start rounded-xl bg-orange-500 text-white transition-all duration-300 hover:scale-[1.02] hover:bg-orange-600" onClick={() => handleBranchSwitch(restaurant.id, branch.name)}>
                                    <Store className="mr-2 h-4 w-4" /> Switch To Branch
                                  </Button>
                                  <div className="grid grid-cols-3 gap-2">
                                    <Button variant="outline" className="rounded-xl transition-all duration-300 hover:bg-orange-50">Edit</Button>
                                    <Button variant="outline" className="rounded-xl transition-all duration-300 hover:bg-orange-50">Delete</Button>
                                    <Button variant="outline" className="rounded-xl transition-all duration-300 hover:bg-orange-50">
                                      Analytics
                                    </Button>
                                  </div>
                                </div>
                              </motion.div>
                            ))}
                          </div>
                        </motion.div>
                      ) : null}
                    </AnimatePresence>
                  </div>
                );
              })}
            </motion.div>
          )}
        </AnimatePresence>

        {restaurants.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-orange-200 bg-orange-50/60 p-10 text-center">
            <Building2 className="mx-auto h-10 w-10 text-orange-500" />
            <p className="mt-3 text-xl font-bold text-slate-800">Add Your First Restaurant</p>
            <p className="mt-1 text-sm text-slate-500">Start by creating a brand and then add branches under it.</p>
            <Button className="mt-5 rounded-2xl bg-orange-500 text-white transition-all duration-300 hover:scale-[1.02] hover:bg-orange-600" onClick={() => setAddRestaurantOpen(true)}>
              Add Restaurant
            </Button>
          </div>
        ) : null}
      </motion.div>

      <Dialog open={addRestaurantOpen} onOpenChange={setAddRestaurantOpen}>
        <DialogContent className="modal-entrance max-h-[92vh] w-[calc(100vw-1rem)] overflow-y-auto rounded-3xl border-orange-100 md:max-w-5xl">
          <DialogHeader>
            <DialogTitle>Add Restaurant</DialogTitle>
          </DialogHeader>

          <div className="grid gap-5 xl:grid-cols-[1fr_360px]">
            <div className="space-y-4">
              <div className="grid gap-3 md:grid-cols-2">
                {[
                  ["name", "Restaurant Name"],
                  ["cuisineType", "Cuisine Type"],
                  ["phoneNumber", "Phone Number"],
                  ["email", "Email"],
                  ["gstNumber", "GST Number"],
                  ["fssaiNumber", "FSSAI Number"],
                  ["city", "City"],
                  ["state", "State"],
                  ["pincode", "Pincode"],
                  ["openingHours", "Opening Hours"],
                ].map(([key, label]) => (
                  <div key={key} className={cn((restaurantErrors as Record<string, string | undefined>)[key] ? "field-shake" : "") }>
                    <Input
                      value={restaurantForm[key as keyof RestaurantFormState] as string}
                      onChange={(event) => {
                        const value = event.target.value;
                        setRestaurantForm((prev) => ({ ...prev, [key]: key === "phoneNumber" || key === "pincode" ? value.replace(/[^\d]/g, "").slice(0, key === "phoneNumber" ? 10 : 6) : value } as RestaurantFormState));
                        setRestaurantErrors((prev) => ({ ...prev, [key]: undefined }));
                      }}
                      placeholder={label}
                      className={cn((restaurantErrors as Record<string, string | undefined>)[key] ? "border-red-500" : "")}
                    />
                    {(restaurantErrors as Record<string, string | undefined>)[key] ? <p className="mt-1 text-xs text-red-500">{(restaurantErrors as Record<string, string | undefined>)[key]}</p> : null}
                  </div>
                ))}
              </div>

              <div className={cn(restaurantErrors.description ? "field-shake" : "") }>
                <Textarea
                  value={restaurantForm.description}
                  onChange={(event) => {
                    setRestaurantForm((prev) => ({ ...prev, description: event.target.value }));
                    setRestaurantErrors((prev) => ({ ...prev, description: undefined }));
                  }}
                  placeholder="Description"
                  className={cn(restaurantErrors.description ? "border-red-500" : "")}
                />
                {restaurantErrors.description ? <p className="mt-1 text-xs text-red-500">{restaurantErrors.description}</p> : null}
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                <label className="group cursor-pointer rounded-3xl border-2 border-dashed border-orange-200 bg-orange-50/60 p-4 text-center transition-all duration-300 hover:-translate-y-1 hover:border-orange-400 hover:shadow-lg hover:shadow-orange-100/70">
                  <ImagePlus className="mx-auto h-6 w-6 text-orange-500" />
                  <p className="mt-2 text-sm font-semibold text-slate-800">Upload Logo</p>
                  <p className="text-xs text-slate-500">PNG, JPG, SVG</p>
                  <input type="file" accept="image/*" className="hidden" onChange={(event) => onUpload("logo", event.target.files?.[0] ?? null)} />
                  {previewLogo ? <motion.img initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} src={previewLogo} alt="Logo preview" className="mx-auto mt-3 h-20 w-20 rounded-2xl object-cover" /> : null}
                  {restaurantErrors.logo ? <p className="mt-2 text-xs text-red-500">{restaurantErrors.logo}</p> : null}
                </label>

                <label className="group cursor-pointer rounded-3xl border-2 border-dashed border-orange-200 bg-orange-50/60 p-4 text-center transition-all duration-300 hover:-translate-y-1 hover:border-orange-400 hover:shadow-lg hover:shadow-orange-100/70">
                  <ImagePlus className="mx-auto h-6 w-6 text-orange-500" />
                  <p className="mt-2 text-sm font-semibold text-slate-800">Upload Cover Image</p>
                  <p className="text-xs text-slate-500">Large banner image</p>
                  <input type="file" accept="image/*" className="hidden" onChange={(event) => onUpload("cover", event.target.files?.[0] ?? null)} />
                  {previewCover ? <motion.img initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} src={previewCover} alt="Cover preview" className="mx-auto mt-3 h-20 w-full rounded-2xl object-cover" /> : null}
                  {restaurantErrors.coverImage ? <p className="mt-2 text-xs text-red-500">{restaurantErrors.coverImage}</p> : null}
                </label>
              </div>

              <div className={cn("rounded-3xl border border-orange-100 bg-gradient-to-br from-white to-orange-50/40 p-4", restaurantErrors.location ? "field-shake" : "") }>
                <div className="mb-2 flex items-center justify-between">
                  <h3 className="text-sm font-bold uppercase tracking-wide text-slate-500">Map Picker</h3>
                  <span className="text-xs text-slate-400">Tap anywhere to set the marker</span>
                </div>
                <div
                  className="relative h-64 overflow-hidden rounded-2xl border border-dashed border-orange-200 bg-[radial-gradient(circle_at_top,#fff7ed_0%,#ffffff_40%,#fff_100%)]"
                  onPointerDown={(event) => {
                    setMapDragActive(true);
                    mapPointer(event);
                  }}
                  onPointerMove={(event) => {
                    if (!mapDragActive) return;
                    mapPointer(event);
                  }}
                  onPointerUp={() => setMapDragActive(false)}
                >
                  <div className="pointer-events-none absolute inset-0 opacity-25 [background-image:linear-gradient(rgba(249,115,22,0.12)_1px,transparent_1px),linear-gradient(90deg,rgba(249,115,22,0.12)_1px,transparent_1px)] [background-size:32px_32px]" />
                  <div
                    className="absolute grid h-8 w-8 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-orange-500 text-white shadow-lg shadow-orange-200 transition-all duration-200"
                    style={{ left: `${restaurantForm.location.x}%`, top: `${restaurantForm.location.y}%` }}
                  >
                    <MapPinned className="h-4 w-4" />
                  </div>
                </div>
                {restaurantErrors.location ? <p className="mt-2 text-xs text-red-500">{restaurantErrors.location}</p> : null}
              </div>
            </div>

            <div className="space-y-4 rounded-3xl border border-slate-100 bg-slate-50 p-4">
              <div className="rounded-2xl bg-white p-4 shadow-sm">
                <h3 className="text-sm font-bold uppercase tracking-wide text-slate-500">Restaurant Summary</h3>
                <div className="mt-3 space-y-2 text-sm text-slate-600">
                  <p><span className="font-semibold text-slate-800">Name:</span> {restaurantForm.name || "Preview"}</p>
                  <p><span className="font-semibold text-slate-800">Cuisine:</span> {restaurantForm.cuisineType || "Cuisine type"}</p>
                  <p><span className="font-semibold text-slate-800">City:</span> {restaurantForm.city || "City"}</p>
                  <p><span className="font-semibold text-slate-800">Hours:</span> {restaurantForm.openingHours || "Opening hours"}</p>
                </div>
              </div>

              <div className="rounded-2xl bg-white p-4 shadow-sm">
                <h3 className="text-sm font-bold uppercase tracking-wide text-slate-500">Validation</h3>
                <p className="mt-2 text-sm text-slate-500">Inline errors appear as soon as the save action runs.</p>
              </div>
            </div>
          </div>

          <DialogFooter className="gap-2 sm:gap-2">
            <Button variant="outline" className="rounded-2xl" onClick={() => setAddRestaurantOpen(false)}>
              Cancel
            </Button>
            <Button
              className="rounded-2xl bg-gradient-to-r from-orange-500 to-amber-500 text-white shadow-lg shadow-orange-100 transition-all duration-300 hover:scale-[1.02] hover:from-orange-600 hover:to-amber-600 active:scale-[0.98]"
              onClick={submitRestaurant}
              disabled={restaurantSaving}
            >
              {restaurantSaving ? (
                <span className="inline-flex items-center gap-2">
                  <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" /> Saving...
                </span>
              ) : (
                <span className="inline-flex items-center gap-2"><CalendarRange className="h-4 w-4" /> Save Restaurant</span>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={addBranchOpen} onOpenChange={setAddBranchOpen}>
        <DialogContent className="modal-entrance max-h-[92vh] w-[calc(100vw-1rem)] overflow-y-auto rounded-3xl border-orange-100 md:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Add Branch</DialogTitle>
          </DialogHeader>
          <div className="grid gap-3 md:grid-cols-2">
            {[
              ["branchName", "Branch Name"],
              ["address", "Address"],
              ["phone", "Phone"],
              ["manager", "Manager"],
              ["seatingCapacity", "Seating Capacity"],
              ["deliveryRadius", "Delivery Radius"],
              ["operatingHours", "Operating Hours"],
            ].map(([key, label]) => (
              <div key={key} className={cn((branchErrors as Record<string, string | undefined>)[key] ? "field-shake" : "") }>
                <Input
                  value={branchForm[key as keyof BranchFormState] as string}
                  onChange={(event) => {
                    const value = event.target.value;
                    setBranchForm((prev) => ({ ...prev, [key]: key === "phone" ? value.replace(/[^\d]/g, "").slice(0, 10) : value } as BranchFormState));
                    setBranchErrors((prev) => ({ ...prev, [key]: undefined }));
                  }}
                  placeholder={label}
                  className={cn((branchErrors as Record<string, string | undefined>)[key] ? "border-red-500" : "")}
                />
                {(branchErrors as Record<string, string | undefined>)[key] ? <p className="mt-1 text-xs text-red-500">{(branchErrors as Record<string, string | undefined>)[key]}</p> : null}
              </div>
            ))}
          </div>
          <DialogFooter>
            <Button variant="outline" className="rounded-2xl" onClick={() => setAddBranchOpen(false)}>
              Cancel
            </Button>
            <Button
              className="rounded-2xl bg-orange-500 text-white transition-all duration-300 hover:scale-[1.02] hover:bg-orange-600 active:scale-[0.98]"
              onClick={submitBranch}
              disabled={branchSaving}
            >
              {branchSaving ? (
                <span className="inline-flex items-center gap-2">
                  <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" /> Saving...
                </span>
              ) : (
                <span className="inline-flex items-center gap-2"><Plus className="h-4 w-4" /> Save Branch</span>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {switchingBranch ? (
        <div className="fixed inset-0 z-[60] grid place-items-center bg-slate-950/30 backdrop-blur-sm">
          <motion.div initial={{ opacity: 0, scale: 0.92 }} animate={{ opacity: 1, scale: 1 }} className="rounded-3xl bg-white p-6 text-center shadow-2xl">
            <div className="mx-auto mb-3 h-12 w-12 animate-spin rounded-full border-4 border-orange-100 border-t-orange-500" />
            <p className="text-lg font-bold text-slate-800">Switching branch</p>
            <p className="mt-1 text-sm text-slate-500">Updating dashboard context globally with a smooth fade transition.</p>
          </motion.div>
        </div>
      ) : null}
    </OwnerPanelLayout>
  );
};

export default OwnerRestaurantsManagement;
