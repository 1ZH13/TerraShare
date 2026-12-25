import { useEffect } from "react";
import { MapContainer, Marker, TileLayer, useMap, useMapEvents } from "react-leaflet";
import "leaflet/dist/leaflet.css";
import "leaflet-defaulticon-compatibility/dist/leaflet-defaulticon-compatibility.css";
import "leaflet-defaulticon-compatibility";
import type { LatLng } from "@terrashare/shared";

interface LocationPickerProps {
  /** Dónde se centra el mapa mientras no hay punto: el distrito elegido. */
  center: LatLng;
  value: LatLng | null;
  onChange: (point: LatLng) => void;
}

/** Cinco decimales son ~1 m: más sería una precisión que el clic no tiene. */
const round = (n: number) => Number(n.toFixed(5));

function ClickToPlace({ onChange }: Pick<LocationPickerProps, "onChange">) {
  useMapEvents({ click: ({ latlng }) => onChange([round(latlng.lat), round(latlng.lng)]) });
  return null;
}

function Recenter({ center: [lat, lng] }: Pick<LocationPickerProps, "center">) {
  const map = useMap();
  useEffect(() => {
    map.setView([lat, lng], 12);
  }, [map, lat, lng]);
  return null;
}

/** Mapa para marcar dónde está el terreno. Cárgalo con `lazy`: Leaflet necesita `window`. */
export default function LocationPicker({ center, value, onChange }: LocationPickerProps) {
  return (
    <MapContainer center={value ?? center} zoom={12} style={{ height: "100%", width: "100%" }}>
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      {!value && <Recenter center={center} />}
      <ClickToPlace onChange={onChange} />
      {value && (
        <Marker
          position={value}
          draggable
          eventHandlers={{
            dragend: ({ target }) => {
              const { lat, lng } = target.getLatLng();
              onChange([round(lat), round(lng)]);
            },
          }}
        />
      )}
    </MapContainer>
  );
}
