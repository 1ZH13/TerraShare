import { useState, useEffect, useRef } from "react";
import { MapContainer, TileLayer, Marker, Popup, GeoJSON, useMap } from "react-leaflet";
import "leaflet/dist/leaflet.css";
import "leaflet-defaulticon-compatibility/dist/leaflet-defaulticon-compatibility.css";
import "leaflet-defaulticon-compatibility";
import type { LandDto } from "@terrashare/shared";
import { formatLandPriceShort } from "../lib/land-price";
import { getLandPosition } from "../lib/land-position";

type LandLike = Record<string, any>;
type LatLngTuple = [number, number];

const PANAMA_CENTER: LatLngTuple = [8.9824, -79.4849];
const DEFAULT_ZOOM = 7;

function MapController({ center, zoom }: { center: LatLngTuple; zoom: number }) {
  const map = useMap();
  const prevKey = useRef<string | null>(null);

  useEffect(() => {
    if (!center || !center[0] || !center[1]) return;
    const key = `${center[0]}-${center[1]}`;
    if (key !== prevKey.current) {
      prevKey.current = key;
      map.flyTo(center, zoom, { duration: 1 });
    }
  }, [map, center, zoom]);

  return null;
}

/**
 * Nombre de cada silueta que no coincide con el nuestro. El archivo es anterior
 * a la creación de Panamá Oeste, que ahí sigue dentro de Panamá.
 */
const SHAPE_TERRITORIES: Record<string, string[]> = {
  "Panamá": ["Panamá", "Panamá Oeste"],
  "Comarca Emberá": ["Emberá-Wounaan"],
  "Comarca Kuna Yala": ["Guna Yala"],
  "Comarca Ngöbe Buglé": ["Ngäbe-Buglé"],
};

function ProvinceLayer({ lands, provinces }: { lands: LandLike[]; provinces: any }) {
  const provinceCounts: Record<string, number> = {};
  lands.forEach((land) => {
    const prov = land.location?.province;
    if (prov) provinceCounts[prov] = (provinceCounts[prov] || 0) + 1;
  });

  if (!provinces) return null;

  const territoriesOf = (feature: any): string[] => {
    const name = feature.properties?.NOMBRE;
    return SHAPE_TERRITORIES[name] ?? [name];
  };
  const countOf = (feature: any) =>
    territoriesOf(feature).reduce((total, name) => total + (provinceCounts[name] || 0), 0);

  const style = (feature: any) => {
    const count = countOf(feature);
    const hasLand = count > 0;

    return {
      fillColor: hasLand ? "#0b5f37" : "#e8e4d9",
      fillOpacity: hasLand ? 0.3 : 0.1,
      color: hasLand ? "#0b5f37" : "#c9c4b5",
      weight: hasLand ? 2 : 1,
    };
  };

  const onEachFeature = (feature: any, layer: any) => {
    const provinceName = territoriesOf(feature).join(" y ");
    const count = countOf(feature);
    
    if (count > 0) {
      layer.bindPopup(`<strong>${provinceName}</strong><br/>${count} terreno${count !== 1 ? "s" : ""}`);
    }
  };

  return (
    <GeoJSON 
      data={provinces} 
      style={style}
      onEachFeature={onEachFeature}
    />
  );
}

function MapPin({ land, onClick }: { land: LandLike; onClick: (land: LandLike) => void }) {
  const found = getLandPosition(land as LandDto);
  if (!found) return null;

  return (
    <Marker 
      position={found.position}
      eventHandlers={{
        click: () => onClick(land),
      }}
    >
      <Popup>
        <div className="land-popup">
          <span className="popup-badge">{land.allowedUses?.[0]}</span>
          <h4>{land.title}</h4>
          <p>{land.location?.province} · {land.location?.district}</p>
          <strong>{formatLandPriceShort(land)}</strong>
          {found.precision !== "exact" && (
            <p className="popup-approx">
              Ubicación aproximada: solo se conoce {found.precision === "district" ? "el distrito" : "la provincia"}
            </p>
          )}
        </div>
      </Popup>
    </Marker>
  );
}

interface PanamaMapProps {
  lands: LandLike[];
  selectedLand?: LandLike | null;
  onSelectLand: (land: LandLike) => void;
}

export default function PanamaMap({ lands, selectedLand, onSelectLand }: PanamaMapProps) {
  const [provinces, setProvinces] = useState<any>(null);

  useEffect(() => {
    fetch("/panama-provinces.geojson")
      .then((res) => {
        if (!res.ok) throw new Error("Failed to load");
        return res.json();
      })
      .then(setProvinces)
      .catch((err) => {
        console.warn("[PanamaMap] GeoJSON failed:", err.message);
      });
  }, []);

  const selectedPosition = selectedLand 
    ? getLandPosition(selectedLand as LandDto)?.position
    : null;
  
  const flyZoom = selectedLand ? 10 : DEFAULT_ZOOM;

  return (
    <div className="panama-map-container">
      <MapContainer
        center={PANAMA_CENTER}
        zoom={DEFAULT_ZOOM}
        scrollWheelZoom={true}
        style={{ height: "100%", width: "100%" }}
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        
        <ProvinceLayer lands={lands} provinces={provinces} />
        
        {lands.map((land) => (
          <MapPin
            key={land.id}
            land={land}
            onClick={onSelectLand}
          />
        ))}
        
        {selectedPosition && (
          <MapController center={selectedPosition} zoom={flyZoom} />
        )}
      </MapContainer>
    </div>
  );
}