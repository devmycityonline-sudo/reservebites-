declare module 'leaflet' {
  namespace L {
    type LatLngExpression = [number, number] | { lat: number; lng: number };

    interface LatLng {
      lat: number;
      lng: number;
    }

    interface Map {
      setView(center: LatLngExpression, zoom?: number, options?: { animate?: boolean }): Map;
      invalidateSize(options?: boolean | { animate?: boolean }): Map;
      getZoom(): number;
      dragging: { enable(): void; disable(): void };
      touchZoom: { enable(): void; disable(): void };
      doubleClickZoom: { enable(): void; disable(): void };
      scrollWheelZoom: { enable(): void; disable(): void };
      boxZoom: { enable(): void; disable(): void };
      keyboard: { enable(): void; disable(): void };
    }

    interface Marker {
      getLatLng(): LatLng;
    }

    interface DivIconOptions {
      className?: string;
      html?: string | HTMLElement;
      iconSize?: [number, number];
      iconAnchor?: [number, number];
      popupAnchor?: [number, number];
    }

    class DivIcon {
      constructor(options?: DivIconOptions);
    }

    function divIcon(options?: DivIconOptions): DivIcon;
  }

  export = L;
  export as namespace L;
}

declare module 'react-leaflet' {
  import type { ComponentType, ReactNode, Ref } from 'react';
  import type L from 'leaflet';

  export interface MapContainerProps {
    center: [number, number];
    zoom: number;
    className?: string;
    scrollWheelZoom?: boolean;
    attributionControl?: boolean;
    children?: ReactNode;
  }

  export interface TileLayerProps {
    attribution?: string;
    url: string;
  }

  export interface MarkerProps {
    position: [number, number];
    icon?: L.DivIcon;
    draggable?: boolean;
    eventHandlers?: {
      dragend?: (e: { target: L.Marker }) => void;
    };
    ref?: Ref<L.Marker | null>;
  }

  export const MapContainer: ComponentType<MapContainerProps>;
  export const TileLayer: ComponentType<TileLayerProps>;
  export const Marker: ComponentType<MarkerProps>;

  export function useMap(): L.Map;
  export function useMapEvents(handlers: {
    click?: (e: { latlng: { lat: number; lng: number } }) => void;
  }): L.Map;
}
