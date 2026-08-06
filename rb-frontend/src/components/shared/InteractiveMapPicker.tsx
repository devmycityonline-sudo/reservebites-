import { useEffect, useMemo, useRef, type MutableRefObject, type ReactNode } from 'react';
import L from 'leaflet';
import { MapContainer, Marker, TileLayer, useMap, useMapEvents } from 'react-leaflet';

import 'leaflet/dist/leaflet.css';

/** Leaflet control + DivIcon overrides (Tailwind preflight fights default leaflet chrome). */
const MAP_STYLE_ID = 'rb-interactive-map-styles';
if (typeof document !== 'undefined' && !document.getElementById(MAP_STYLE_ID)) {
  const style = document.createElement('style');
  style.id = MAP_STYLE_ID;
  style.textContent = `
    .leaflet-div-icon.rb-interactive-map-pin {
      background: transparent !important;
      border: none !important;
    }
    .leaflet-bar a,
    .leaflet-control-zoom-in,
    .leaflet-control-zoom-out {
      background-color: #fff !important;
      color: #111 !important;
      text-decoration: none !important;
      border-bottom: 1px solid #ccc !important;
      width: 30px !important;
      height: 30px !important;
      line-height: 30px !important;
      font-size: 18px !important;
      display: block !important;
    }
    .leaflet-bar a:last-child {
      border-bottom: none !important;
    }
    .leaflet-bar a:hover,
    .leaflet-bar a:focus,
    .leaflet-control-zoom-in:hover,
    .leaflet-control-zoom-out:hover,
    .leaflet-control-zoom-in:focus,
    .leaflet-control-zoom-out:focus {
      background-color: #f4f4f4 !important;
      color: #111 !important;
    }
    .leaflet-bar a.leaflet-disabled {
      background-color: #f4f4f4 !important;
      color: #bbb !important;
      cursor: default !important;
    }
  `;
  document.head.appendChild(style);
}

const DEFAULT_ZOOM = 15;
const OSM_ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';

export type InteractiveMapPickerProps = {
  lat: number;
  lng: number;
  onLocationSelect: (lat: number, lng: number) => void;
  /** Map viewport height / sizing classes (parent usually sets height). */
  className?: string;
  zoom?: number;
  /** When true, pan/zoom/click/drag are disabled (e.g. while reverse-geocoding). */
  disabled?: boolean;
  /** Optional hint shown over the map (pointer-events none). */
  hint?: string;
  /** Optional busy overlay (e.g. spinner + label). */
  busyOverlay?: ReactNode;
  /** Optional chrome layered above the map (must set pointer-events as needed). */
  children?: ReactNode;
  ariaLabel?: string;
};

function createPinIcon() {
  return L.divIcon({
    className: 'rb-interactive-map-pin',
    html: `<svg xmlns="http://www.w3.org/2000/svg" width="36" height="36" viewBox="0 0 24 24" fill="#f97316" stroke="#ea580c" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" style="filter:drop-shadow(0 2px 3px rgba(0,0,0,.35))"><path d="M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0"/><circle cx="12" cy="10" r="3" fill="#fff" stroke="#ea580c"/></svg>`,
    iconSize: [36, 36],
    iconAnchor: [18, 36],
    popupAnchor: [0, -36],
  });
}

function MapClickHandler({
  disabled,
  onSelect,
}: {
  disabled?: boolean;
  onSelect: (lat: number, lng: number) => void;
}) {
  useMapEvents({
    click(e) {
      if (disabled) return;
      onSelect(e.latlng.lat, e.latlng.lng);
    },
  });
  return null;
}

/**
 * Recenter only for external pin moves (search / GPS).
 * Map click + marker drag set suppressRecenterRef so we update the marker
 * without panning/reloading tiles (avoids the blink).
 */
function RecenterOnPin({
  lat,
  lng,
  suppressRecenterRef,
}: {
  lat: number;
  lng: number;
  suppressRecenterRef: MutableRefObject<boolean>;
}) {
  const map = useMap();
  const prev = useRef({ lat, lng });

  useEffect(() => {
    if (prev.current.lat === lat && prev.current.lng === lng) return;
    prev.current = { lat, lng };

    if (suppressRecenterRef.current) {
      suppressRecenterRef.current = false;
      return;
    }

    map.setView([lat, lng], map.getZoom(), { animate: true });
  }, [lat, lng, map, suppressRecenterRef]);

  return null;
}

function MapInteractionGate({ disabled }: { disabled?: boolean }) {
  const map = useMap();

  useEffect(() => {
    const enable = () => {
      map.dragging.enable();
      map.touchZoom.enable();
      map.doubleClickZoom.enable();
      map.scrollWheelZoom.enable();
      map.boxZoom.enable();
      map.keyboard.enable();
    };
    const disable = () => {
      map.dragging.disable();
      map.touchZoom.disable();
      map.doubleClickZoom.disable();
      map.scrollWheelZoom.disable();
      map.boxZoom.disable();
      map.keyboard.disable();
    };

    if (disabled) disable();
    else enable();

    return enable;
  }, [disabled, map]);

  return null;
}

function MapSizeFix() {
  const map = useMap();

  useEffect(() => {
    const id = window.setTimeout(() => map.invalidateSize(), 80);
    const onResize = () => map.invalidateSize();
    window.addEventListener('resize', onResize);
    return () => {
      window.clearTimeout(id);
      window.removeEventListener('resize', onResize);
    };
  }, [map]);

  return null;
}

/**
 * Interactive OSM map (Leaflet / react-leaflet) with drag-to-pan, zoom,
 * click-to-place, and a draggable marker. Replaces static OSM iframe embeds.
 */
const InteractiveMapPicker = ({
  lat,
  lng,
  onLocationSelect,
  className,
  zoom = DEFAULT_ZOOM,
  disabled = false,
  hint,
  busyOverlay,
  children,
  ariaLabel = 'Interactive map — drag to pan, click or drag the pin to set location',
}: InteractiveMapPickerProps) => {
  const pinIcon = useMemo(() => createPinIcon(), []);
  const position = useMemo((): [number, number] => [lat, lng], [lat, lng]);
  /** Initial center only — never remount / never drive view via changing `center` prop. */
  const initialCenterRef = useRef<[number, number]>([lat, lng]);
  const suppressRecenterRef = useRef(false);

  const emitFromMap = (nextLat: number, nextLng: number) => {
    // Keep map instance + tiles; only move the marker via props.
    suppressRecenterRef.current = true;
    onLocationSelect(nextLat, nextLng);
  };

  const markerEventHandlers = useMemo(
    () => ({
      dragend: (e: { target: L.Marker }) => {
        if (disabled) return;
        const { lat: nextLat, lng: nextLng } = e.target.getLatLng();
        suppressRecenterRef.current = true;
        onLocationSelect(nextLat, nextLng);
      },
    }),
    [disabled, onLocationSelect],
  );

  return (
    <div
      className={`relative isolate h-full w-full overflow-hidden ${className ?? ''}`}
      aria-label={ariaLabel}
      role="application"
    >
      <MapContainer
        center={initialCenterRef.current}
        zoom={zoom}
        className="absolute inset-0 z-0 h-full w-full"
        scrollWheelZoom
        attributionControl
      >
        <TileLayer
          attribution={OSM_ATTRIBUTION}
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <MapSizeFix />
        <RecenterOnPin lat={lat} lng={lng} suppressRecenterRef={suppressRecenterRef} />
        <MapInteractionGate disabled={disabled} />
        <MapClickHandler disabled={disabled} onSelect={emitFromMap} />
        <Marker
          position={position}
          icon={pinIcon}
          draggable={!disabled}
          eventHandlers={markerEventHandlers}
        />
      </MapContainer>

      {hint && !busyOverlay ? (
        <p className="pointer-events-none absolute bottom-3 left-3 z-[500] max-w-[calc(100%-1.5rem)] truncate rounded-full bg-white/95 px-3 py-1 text-xs font-medium text-slate-700 shadow">
          {hint}
        </p>
      ) : null}

      {busyOverlay ? (
        <div className="absolute inset-0 z-[600] flex flex-col items-center justify-center gap-2 bg-white/60 px-3">
          {busyOverlay}
        </div>
      ) : null}

      {children}
    </div>
  );
};

export default InteractiveMapPicker;
