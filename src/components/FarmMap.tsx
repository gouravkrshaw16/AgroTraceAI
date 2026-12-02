import { useEffect, useRef } from 'react';
import L from 'leaflet';

export interface MapFarmItem {
  id: number;
  name: string;
  district: string;
  block: string;
  village: string;
  latitude: number;
  longitude: number;
  totalAreaAcres: number;
  organicStatus: string;
}

export function FarmMap({ farms }: { farms: MapFarmItem[] }) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);

  useEffect(() => {
    if (!containerRef.current) return;

    if (!mapRef.current) {
      mapRef.current = L.map(containerRef.current, {
        center: [19.6, 83.5],
        zoom: 7,
        scrollWheelZoom: false,
      });

      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; OpenStreetMap contributors',
        maxZoom: 18,
      }).addTo(mapRef.current);
    }

    const map = mapRef.current;
    const markers: L.CircleMarker[] = [];

    farms.forEach((f) => {
      if (!Number.isFinite(f.latitude) || !Number.isFinite(f.longitude)) return;
      const color = f.district === 'Kandhamal' ? '#166534' : '#16A34A';
      const marker = L.circleMarker([f.latitude, f.longitude], {
        radius: 9,
        fillColor: color,
        color: '#FFFFFF',
        weight: 2,
        opacity: 1,
        fillOpacity: 0.9,
      }).addTo(map);

      marker.bindPopup(
        `<div style="font-family: Plus Jakarta Sans, sans-serif; min-width: 170px;">
          <strong style="color:#1E293B;font-size:13px;">${f.name}</strong><br/>
          <span style="color:#475569;font-size:12px;">${f.block}, ${f.district}, Odisha</span><br/>
          <span style="color:#166534;font-size:12px;font-weight:600;">${f.totalAreaAcres} acres · ${f.organicStatus}</span>
        </div>`
      );
      markers.push(marker);
    });

    if (markers.length > 0) {
      const group = L.featureGroup(markers);
      map.fitBounds(group.getBounds().pad(0.35), { maxZoom: 10 });
    }

    return () => {
      markers.forEach((m) => m.remove());
    };
  }, [farms]);

  useEffect(() => {
    return () => {
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }
    };
  }, []);

  return (
    <div
      ref={containerRef}
      data-testid="odisha-farm-map"
      className="h-72 w-full rounded-xl border border-slate-200 bg-slate-50 overflow-hidden"
    />
  );
}
