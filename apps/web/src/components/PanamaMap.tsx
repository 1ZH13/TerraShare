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

/** Los límites del INEC aún no separan la comarca naso de Bocas del Toro. */
const SHAPE_TERRITORIES: Record<string, string[]> = {
  "Bocas del Toro": ["Bocas del Toro", "Naso Tjër Di"],
};

/** Los mismos tonos en el mapa y en su leyenda. */
const WITH_LANDS = { fillColor: "#4f9a6e", fillOpacity: 0.16, color: "#5c9a78", weight: 1.25 };
const WITHOUT_LANDS = { fillColor: "#e8e4d9", fillOpacity: 0.1, color: "#c9c4b5", weight: 1 };

function MapLegend() {
  return (
    <ul className="map-legend" aria-label="Leyenda del mapa">
      <li>
        <span className="map-legend__pin" aria-hidden="true" /> Terreno
      </li>
      <li>
        <span
          className="map-legend__area"
          aria-hidden="true"
          style={{ background: `${WITH_LANDS.fillColor}40`, borderColor: WITH_LANDS.color }}
        />
        Provincia con terrenos
      </li>
    </ul>
  );
}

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
    return countOf(feature) > 0 ? WITH_LANDS : WITHOUT_LANDS;
  };

  const onEachFeature = (feature: any, layer: any) => {
    const provinceName = territoriesOf(feature).filter((name) => provinceCounts[name]).join(" y ");
    const count = countOf(feature);
    
    if (count > 0) {
      layer.bindPopup(`<strong>${provinceName}</strong><br/>${count} terreno${count !== 1 ? "s" : ""}`);
    }
  };

  return (
    <GeoJSON 
      data={provinces}
      attribution='Límites: <a href="https://data.humdata.org/dataset/cod-ab-pan">INEC</a>'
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
      <MapLegend />
    </div>
  );
}