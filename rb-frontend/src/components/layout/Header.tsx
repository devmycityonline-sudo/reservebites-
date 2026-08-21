import { useEffect, useRef, useState } from "react";
import { Search, MapPin, ShoppingCart, Loader2, Navigation, ChevronDown, UserCircle, X, SlidersHorizontal } from "lucide-react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/components/auth/AuthContext";
import { useAuthModal } from "@/context/AuthModalContext";
import { useCartContext } from "@/components/cart/CartContext";
import { useLocation2, GEOLOCATION_OPTIONS, reverseGeocode, type LocationData } from "@/components/location/LocationContext";
import { getHeaderLocationDisplay } from "@/lib/headerLocationDisplay";
import { getBranchCities } from "@/lib/branchCitiesCache";
import { CITIES_BY_STATE } from "@/constants/indianGeo";
import { normalizeGeocodedLocation } from "@/lib/reverseGeocode";
import { olaAutocomplete, type OlaPlaceSuggestion } from "@/lib/olaMaps";

const KNOWN_INDIA_CITIES = Object.values(CITIES_BY_STATE).flat();
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import CustomerNotificationBell from "@/components/layout/CustomerNotificationBell";
import { isSuperAdminRole, type SessionRole } from "@/lib/auth";

const HEADER_SEARCH_MIN_LENGTH = 2;
const HEADER_SEARCH_DEBOUNCE_MS = 400;

const Header = () => {
  const navigate = useNavigate();
  const routerLocation = useLocation();
  const { isAuthenticated, user, activeRole, logout, logoutRoleStayOnPage } = useAuth();
  const { openLogin, openSignup } = useAuthModal();
  const { totalItems } = useCartContext();
  const { location, status, setManualLocation, history, locationPickerRequestId, cityBrowseFallback, locationFailureReason } = useLocation2();
  const [locationOpen, setLocationOpen] = useState(false);

  const [query, setQuery] = useState("");
  const [searchTerm, setSearchTerm] = useState("");
  const debouncedSearchTerm = useDebouncedValue(searchTerm.trim(), HEADER_SEARCH_DEBOUNCE_MS);
  const [results, setResults] = useState<OlaPlaceSuggestion[]>([]);
  const [searching, setSearching] = useState(false);
  const [gpsLoading, setGpsLoading] = useState(false);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Close location picker on outside click
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setLocationOpen(false);
        setQuery("");
        setResults([]);
      }
    };

    if (locationOpen) {
      document.addEventListener("mousedown", handler);
    }

    return () => document.removeEventListener("mousedown", handler);
  }, [locationOpen]);

  useEffect(() => {
    if (locationPickerRequestId > 0) {
      setLocationOpen(true);
    }
  }, [locationPickerRequestId]);

  // Debounced Ola Maps autocomplete
  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    abortRef.current?.abort();
    if (query.trim().length < 2) {
      setResults([]);
      setSearching(false);
      return;
    }
    debounceRef.current = setTimeout(async () => {
      const controller = new AbortController();
      abortRef.current = controller;
      setSearching(true);
      try {
        const data = await olaAutocomplete(query, { signal: controller.signal, limit: 8 });
        if (controller.signal.aborted) return;
        setResults(data);
      } catch {
        if (!controller.signal.aborted) setResults([]);
      } finally {
        if (!controller.signal.aborted) setSearching(false);
      }
    }, 350);
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
      abortRef.current?.abort();
    };
  }, [query]);

  // Keep header search in sync when /search URL changes (e.g. from search page input)
  useEffect(() => {
    if (routerLocation.pathname !== "/search") return;
    const urlQuery = new URLSearchParams(routerLocation.search).get("q") ?? "";
    setSearchTerm(urlQuery);
  }, [routerLocation.pathname, routerLocation.search]);

  // Live search: navigate to /search as the user types (no Enter required)
  useEffect(() => {
    const trimmed = debouncedSearchTerm;
    if (trimmed.length < HEADER_SEARCH_MIN_LENGTH) {
      if (routerLocation.pathname === "/search" && !trimmed) {
        navigate("/search", { replace: true });
      }
      return;
    }

    const target = `/search?q=${encodeURIComponent(trimmed)}`;
    const current = `${routerLocation.pathname}${routerLocation.search}`;
    if (current !== target) {
      navigate(target, { replace: routerLocation.pathname === "/search" });
    }
  }, [debouncedSearchTerm, routerLocation.pathname, routerLocation.search, navigate]);

  const handleResultSelect = (result: OlaPlaceSuggestion) => {
    const area = result.area || result.mainText;
    const city = result.city || area;
    const loc: LocationData = { lat: result.lat, lng: result.lng, area, city };
    setManualLocation(loc);
    setQuery("");
    setResults([]);
    setLocationOpen(false);
    toast.success(`Location set to ${area}`);
  };

  const handleGpsClick = () => {
    if (!navigator.geolocation) {
      toast.error("Geolocation is not supported by your browser");
      return;
    }
    setGpsLoading(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const { latitude: lat, longitude: lng } = pos.coords;
          const geocoded = await reverseGeocode(lat, lng);
          const branchCities = await getBranchCities().catch(() => [] as string[]);
          const knownCities = [...new Set([...KNOWN_INDIA_CITIES, ...branchCities])];
          const { area, city } = normalizeGeocodedLocation(geocoded.area, geocoded.city, knownCities);
          setManualLocation({ lat, lng, area, city });
          toast.success(`Location set to ${area}, ${city}`);
          setLocationOpen(false);
        } catch {
          toast.error("Could not get location. Try again.");
        } finally {
          setGpsLoading(false);
        }
      },
      (err) => {
        setGpsLoading(false);
        if (err.code === 1) toast.error("Location permission denied. Please allow in browser settings.");
        else if (err.code === 2) toast.error("Location unavailable. Try again.");
        else toast.error("Request timed out. Try again.");
      },
      GEOLOCATION_OPTIONS,
    );
  };

  const handleHistorySelect = (loc: LocationData) => {
    setManualLocation(loc);
    setLocationOpen(false);
    toast.success(`Location set to ${loc.area}`);
  };

  const handleSearchSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const trimmed = searchTerm.trim();
    if (trimmed.length < HEADER_SEARCH_MIN_LENGTH) return;
    navigate(`/search?q=${encodeURIComponent(trimmed)}`);
  };

  const clearHeaderSearch = () => {
    setSearchTerm("");
    if (routerLocation.pathname === "/search") {
      navigate("/search", { replace: true });
    }
  };

  const initials = user?.full_name
    ? user.full_name.split(" ").map((p) => p[0]).join("").slice(0, 2).toUpperCase()
    : "RB";

  const locationDisplay = getHeaderLocationDisplay(location, status, cityBrowseFallback, locationFailureReason);

  const handleProfileLogout = () => {
    if (activeRole && activeRole !== "customer") {
      const roleMap: Record<"admin" | "owner" | "delivery", SessionRole> = {
        admin: user?.role === "area_admin" ? "area_admin" : "super_admin",
        owner: "restaurant_owner",
        delivery: "delivery_agent",
      };
      void logoutRoleStayOnPage(roleMap[activeRole]);
      return;
    }
    void logout("/");
  };

  const isSuperAdminSession =
    activeRole === "admin" && isSuperAdminRole(user?.role, user?.is_super_admin === true);
  const adminSessionLabel = isSuperAdminSession ? "Super Admin" : "Area Admin";
  const adminPanelPath = isSuperAdminSession ? "/admin" : "/admin/restaurants/pending";

  const profileMenuItems = isAuthenticated ? (
    <>
      <div className="hidden px-2 py-1.5 md:block">
        <p className="text-sm font-semibold text-foreground">{user?.full_name}</p>
        <p className="text-xs text-muted-foreground truncate">{user?.email}</p>
        {activeRole === "admin" ? (
          <p className="mt-1 inline-flex rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-600">
            {adminSessionLabel}
          </p>
        ) : null}
      </div>
      <DropdownMenuSeparator className="hidden md:block" />

      {activeRole === "admin" ? (
        <DropdownMenuItem onClick={() => navigate(adminPanelPath)}>Admin Panel</DropdownMenuItem>
      ) : activeRole === "owner" ? (
        <DropdownMenuItem onClick={() => navigate("/restaurant-panel")}>Restaurant Panel</DropdownMenuItem>
      ) : activeRole === "delivery" ? (
        <DropdownMenuItem onClick={() => navigate("/delivery-agent")}>Delivery Dashboard</DropdownMenuItem>
      ) : activeRole === "customer" ? (
        <>
          <DropdownMenuItem onClick={() => navigate("/orders")}>My Orders</DropdownMenuItem>
          <DropdownMenuItem onClick={() => navigate("/reservations")}>My Reservations</DropdownMenuItem>
          <DropdownMenuItem onClick={() => navigate("/profile")}>My Profile</DropdownMenuItem>
        </>
      ) : null}

      <DropdownMenuSeparator />
      <DropdownMenuItem onClick={handleProfileLogout} className="text-destructive focus:text-destructive">
        Logout
      </DropdownMenuItem>
    </>
  ) : (
    <>
      <DropdownMenuItem onClick={() => openLogin()}>Login</DropdownMenuItem>
      <DropdownMenuItem onClick={() => openSignup()}>Sign Up</DropdownMenuItem>
    </>
  );

  return (
    <>
      <header className="fixed top-0 left-0 right-0 z-50 bg-white/95 backdrop-blur-md shadow-md border-b border-gray-100">
        <div className="w-full px-4 md:px-8 py-4 flex flex-col md:flex-row md:items-center gap-2 md:gap-8">
          <div className="w-full md:w-auto flex items-center justify-between gap-3 shrink-0 md:mr-2">
            <Link to="/" className="flex items-center gap-2 shrink-0">
              <span className="text-xl md:text-2xl font-heading font-bold text-gradient">ReserveBites</span>
            </Link>

            <div className="md:hidden flex items-center gap-2 shrink-0">
              <DropdownMenu modal={false}>
                <DropdownMenuTrigger asChild>
                  <button
                    type="button"
                    className="h-9 w-9 rounded-full border border-gray-200 bg-white/80 flex items-center justify-center shrink-0"
                  >
                    {isAuthenticated ? (
                      <Avatar className="h-8 w-8 border border-primary/20">
                        <AvatarFallback className="bg-primary/10 text-primary font-semibold">{initials}</AvatarFallback>
                      </Avatar>
                    ) : (
                      <UserCircle className="h-5 w-5 text-muted-foreground" />
                    )}
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" sideOffset={8} className="w-44">
                  {profileMenuItems}
                </DropdownMenuContent>
              </DropdownMenu>

              {isAuthenticated ? <CustomerNotificationBell /> : null}

              <Link to="/cart" className="shrink-0">
                <Button variant="ghost" size="icon" className="relative shrink-0">
                  <ShoppingCart className="h-5 w-5" />
                  {totalItems > 0 && (
                    <span className="absolute -top-1 -right-1 h-5 w-5 rounded-full bg-red-500 text-white text-xs flex items-center justify-center font-bold">
                      {totalItems > 9 ? "9+" : totalItems}
                    </span>
                  )}
                </Button>
              </Link>
            </div>
          </div>

          {/* <div ref={dropdownRef} className="relative w-full md:w-auto md:max-w-[200px] md:shrink-0">*/}
          <div className="flex items-center gap-2 md:contents md:ml-0">
            <div ref={dropdownRef} className="relative w-auto md:w-auto md:max-w-[280px] md:shrink-0 shrink-0">
              {locationOpen ? (
                <div className="flex items-center gap-1.5">
                  <MapPin className="h-4 w-4 text-primary shrink-0" />
                  <div className="relative w-full">
                    <Input
                      placeholder={location?.area ?? "Search area..."}
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      className="h-7 w-full text-sm border-0 border-b-2 border-primary rounded-none bg-transparent px-0 focus-visible:ring-0 font-semibold"
                      autoComplete="off"
                      autoFocus
                    />
                    {searching && (
                      <Loader2 className="absolute right-0 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground animate-spin" />
                    )}
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setLocationOpen(true)}
                  aria-label={
                    locationDisplay.emphasizeChange
                      ? "Change delivery location"
                      : "Choose delivery location"
                  }
                  className="flex min-h-11 min-w-[8.5rem] max-w-full items-center gap-2 rounded-xl border border-transparent px-2.5 py-2 text-left transition-colors hover:border-orange-200 hover:bg-orange-50/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-orange/30"
                >
                  {status === "loading" ? (
                    <Loader2 className="h-4 w-4 text-primary animate-spin shrink-0" />
                  ) : (
                    <MapPin
                      className={`h-4 w-4 shrink-0 ${locationDisplay.emphasizeChange ? "text-brand-orange" : "text-brand-orange"}`}
                    />
                  )}
                  <span className="min-w-0 flex-1">
                    {locationDisplay.headerPrefix || locationDisplay.deliverToPrefix ? (
                      <>
                        <span className="block text-[10px] font-semibold uppercase tracking-wide leading-none text-muted-foreground">
                          {locationDisplay.headerPrefix ?? "Deliver to"}
                        </span>
                        <span
                          className={`mt-0.5 block truncate text-sm font-semibold ${
                            locationDisplay.emphasizeChange
                              ? "text-brand-orange underline decoration-orange-300/80 underline-offset-2"
                              : "text-foreground"
                          }`}
                        >
                          {locationDisplay.primaryLabel}
                          {locationDisplay.citySuffix ? `, ${locationDisplay.citySuffix}` : ""}
                        </span>
                      </>
                    ) : (
                      <span
                        className={`block truncate text-sm font-semibold ${
                          locationDisplay.emphasizeChange
                            ? "text-brand-orange underline decoration-orange-300/80 underline-offset-2"
                            : "text-foreground"
                        }`}
                      >
                        {locationDisplay.primaryLabel}
                      </span>
                    )}
                  </span>
                  <ChevronDown
                    className={`h-4 w-4 shrink-0 ${locationDisplay.emphasizeChange ? "text-brand-orange" : "text-muted-foreground"}`}
                    aria-hidden
                  />
                </button>
              )}

              {locationOpen && (
                <div className="absolute top-[calc(100%+16px)] left-0 w-full md:w-72 bg-card border rounded-2xl shadow-xl z-50 overflow-hidden">
                  {results.length > 0 && query.trim().length > 0 && (
                    <div className="overflow-y-auto max-h-52">
                      {results.map((r) => (
                        <button
                          key={r.placeId}
                          type="button"
                          onClick={() => handleResultSelect(r)}
                          className="w-full flex items-start gap-2 px-4 py-2.5 hover:bg-muted transition-colors text-left border-b last:border-0"
                        >
                          <MapPin className="h-4 w-4 text-primary mt-0.5 shrink-0" />
                          <div className="min-w-0">
                            <p className="text-sm font-medium truncate">{r.mainText || r.area}</p>
                            <p className="text-xs text-muted-foreground truncate">
                              {r.secondaryText || r.description}
                            </p>
                          </div>
                        </button>
                      ))}
                    </div>
                  )}

                  {query.trim().length === 0 && (
                    <>
                      <button
                        onClick={handleGpsClick}
                        disabled={gpsLoading}
                        className="w-full flex items-center gap-3 px-4 py-3 hover:bg-muted transition-colors text-left border-b disabled:opacity-60"
                      >
                        {gpsLoading ? (
                          <Loader2 className="h-4 w-4 text-primary animate-spin shrink-0" />
                        ) : (
                          <Navigation className="h-4 w-4 text-primary shrink-0" />
                        )}
                        <div>
                          <p className="text-sm font-semibold text-primary">
                            {gpsLoading ? "Detecting..." : "Detect current location"}
                          </p>
                          <p className="text-xs text-muted-foreground">Using GPS</p>
                        </div>
                      </button>

                      {history.length > 0 && (
                        <div>
                          <p className="px-4 pt-3 pb-1 text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                            Recent
                          </p>
                          {history.slice(0, 2).map((h, i) => (
                            <button
                              key={i}
                              onClick={() => handleHistorySelect(h)}
                              className="w-full flex items-center gap-3 px-4 py-2.5 hover:bg-muted transition-colors text-left last:pb-3"
                            >
                              <MapPin className="h-4 w-4 text-muted-foreground shrink-0" />
                              <div>
                                <p className="text-sm font-medium">{h.area}</p>
                                <p className="text-xs text-muted-foreground">{h.city}</p>
                              </div>
                            </button>
                          ))}
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}
            </div>

            {/* <form onSubmit={handleSearchSubmit} className="w-full md:flex-1"> */}
            <form onSubmit={handleSearchSubmit} className="flex-1 md:hidden">
              <div className="group/search relative w-full">
                <Search className="home-search-icon absolute left-3 h-4 w-4 shrink-0 text-muted-foreground" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Search for 'Biryani' or 'Pizza'..."
                  className="home-search-input w-full rounded-full border border-gray-200 bg-white px-4 py-2.5 pl-10 pr-11 text-sm font-medium shadow-sm transition-all duration-200 focus:border-brand-orange focus:ring-2 focus:ring-brand-orange/15"
                />
                {searchTerm.trim().length > 0 ? (
                  <button
                    type="button"
                    onClick={clearHeaderSearch}
                    className="absolute right-3 top-1/2 -translate-y-1/2 shrink-0 text-muted-foreground hover:text-foreground"
                  >
                    <X className="h-4 w-4" />
                  </button>
                ) : (
                  <button
                    type="button"
                    aria-label="Search filters"
                    onClick={() => navigate("/search")}
                    className="absolute right-3 top-1/2 -translate-y-1/2 shrink-0 text-brand-orange"
                  >
                    <SlidersHorizontal className="h-4 w-4" />
                  </button>
                )}
              </div>
            </form>

          </div>{/* end mobile location+search row */}

          {/* Search — desktop only, right side before auth */}
          <form onSubmit={handleSearchSubmit} className="ml-auto hidden md:block">
            <div className="group/search relative w-56 lg:w-80">
              <Search className="home-search-icon pointer-events-none absolute left-3 h-4 w-4 text-muted-foreground" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search for 'Biryani' or 'Pizza'..."
                className="home-search-input w-full rounded-full border border-gray-200 bg-white px-4 py-2.5 pl-10 pr-11 text-sm font-medium shadow-sm outline-none transition-all duration-200 focus:border-brand-orange focus:ring-2 focus:ring-brand-orange/15"
              />
              {searchTerm.trim().length > 0 ? (
                <button
                  type="button"
                  onClick={clearHeaderSearch}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                >
                  <X className="h-4 w-4" />
                </button>
              ) : (
                <button
                  type="button"
                  aria-label="Search filters"
                  onClick={() => navigate("/search")}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-brand-orange"
                >
                  <SlidersHorizontal className="h-4 w-4" />
                </button>
              )}
            </div>
          </form>

          <div className="hidden md:flex items-center gap-2 shrink-0">
            {isAuthenticated ? (
              <>
                <CustomerNotificationBell />
                <DropdownMenu modal={false}>
                <DropdownMenuTrigger asChild>
                  <button className="rounded-full ring-offset-background focus:outline-none focus:ring-2 focus:ring-primary/40 focus:ring-offset-2 shrink-0">
                    <Avatar className="h-9 w-9 border border-primary/20">
                      <AvatarFallback className="bg-primary/10 text-primary font-semibold">{initials}</AvatarFallback>
                    </Avatar>
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-56">
                  {profileMenuItems}
                </DropdownMenuContent>
              </DropdownMenu>
              </>
            ) : (
              <>
                <Button variant="ghost" className="h-9 px-3" onClick={() => openLogin()}>Login</Button>
                <Button className="gradient-primary text-primary-foreground rounded-xl h-9 px-3" onClick={() => openSignup()}>Sign Up</Button>
              </>
            )}

            <Link to="/cart" className="shrink-0">
              <Button variant="ghost" size="icon" className="relative shrink-0">
                <ShoppingCart className="h-5 w-5" />
                {totalItems > 0 && (
                  <span className="absolute -top-1 -right-1 h-5 w-5 rounded-full bg-red-500 text-white text-xs flex items-center justify-center font-bold">
                    {totalItems > 9 ? "9+" : totalItems}
                  </span>
                )}
              </Button>
            </Link>
          </div>
        </div>
      </header>

      {/* Reserve space for the fixed header (taller on mobile: logo row + location/search row) */}
      <div aria-hidden className="h-[7.75rem] md:h-[4.75rem] shrink-0" />

    </>
  );
};

export default Header;
