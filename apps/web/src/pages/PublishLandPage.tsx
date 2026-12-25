import { Suspense, lazy, useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import {
  LAND_TITLE_MIN_LENGTH,
  PANAMA_COMARCAS,
  PANAMA_BOUNDS,
  PANAMA_PROVINCES,
  districtCenter,
  districtsOf,
  type CreateLandDto,
  type LatLng,
  type LandUse,
} from "@terrashare/shared";
import { X, Sprout, ArrowLeft, ArrowRight, Check, MapPin, Info, CloudUpload, Star, Trash2 } from "lucide-react";
import { createLand, setLandStatus, uploadLandPhoto } from "../services/api";
import "./publish.css";

// Solo se monta en el paso 2, ya en el navegador: Leaflet no se puede evaluar en el servidor.
const LocationPicker = lazy(() => import("../components/LocationPicker"));

const MAX_PHOTOS = 10;
const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
const ACCEPTED_TYPES = ["image/jpeg", "image/png", "image/webp"];

type Operation = "alquiler" | "venta" | "ambas";
type Currency = "USD" | "PAB";

const STEP_LABELS = ["Datos", "Ubicación", "Precio", "Fotos"];
const STEP_TITLES = ["1 · Datos del terreno", "2 · Ubicación", "3 · Precio y disponibilidad", "4 · Fotos"];

const USES: { value: LandUse; label: string }[] = [
  { value: "agricultura", label: "Agricultura" },
  { value: "ganaderia", label: "Ganadería" },
  { value: "forestal", label: "Forestal" },
  { value: "acuicultura", label: "Acuicultura" },
  { value: "mixto", label: "Mixto" },
];

interface Form {
  title: string;
  description: string;
  area: string;
  operation: Operation;
  uses: LandUse[];
  province: string;
  district: string;
  corregimiento: string;
  addressLine: string;
  point: LatLng | null;
  currency: Currency;
  pricePerMonth: string;
  salePrice: string;
  availableFrom: string;
  availableTo: string;
}

const EMPTY: Form = {
  title: "",
  description: "",
  area: "",
  operation: "alquiler",
  uses: [],
  province: "",
  district: "",
  corregimiento: "",
  addressLine: "",
  point: null,
  currency: "USD",
  pricePerMonth: "",
  salePrice: "",
  availableFrom: "",
  availableTo: "",
};

export default function PublishLandPage() {
  const navigate = useNavigate();
  const [step, setStep] = useState(1);
  const [form, setForm] = useState<Form>(EMPTY);
  const [photos, setPhotos] = useState<File[]>([]);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  /**
   * Id del terreno ya creado. Si la subida de fotos falla nos quedamos en el
   * asistente, y al reintentar hay que reutilizarlo en vez de crear otro.
   */
  const [draftId, setDraftId] = useState<string | null>(null);
  /** Fotos ya guardadas en el servidor: no se reintentan. */
  const [uploaded, setUploaded] = useState<File[]>([]);
  /** Fotos del último intento que no subieron, para ofrecer el reintento. */
  const [failedPhotos, setFailedPhotos] = useState<File[]>([]);

  const addFiles = (files: FileList | null) => {
    if (!files) return;
    setError("");
    const incoming = Array.from(files);
    const errors: string[] = [];
    const valid = incoming.filter((f) => {
      if (!ACCEPTED_TYPES.includes(f.type)) {
        errors.push(`${f.name}: formato no admitido`);
        return false;
      }
      if (f.size > MAX_PHOTO_BYTES) {
        errors.push(`${f.name}: supera 5 MB`);
        return false;
      }
      return true;
    });
    setPhotos((prev) => {
      const next = [...prev, ...valid].slice(0, MAX_PHOTOS);
      if (prev.length + valid.length > MAX_PHOTOS) {
        errors.push(`Máximo ${MAX_PHOTOS} fotos.`);
      }
      return next;
    });
    if (errors.length) setError(errors.join(" · "));
  };

  const removePhoto = (index: number) =>
    setPhotos((prev) => prev.filter((_, i) => i !== index));

  const makeCover = (index: number) =>
    setPhotos((prev) => {
      if (index === 0) return prev;
      const next = [...prev];
      const [chosen] = next.splice(index, 1);
      return [chosen, ...next];
    });

  const set = <K extends keyof Form>(key: K, value: Form[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setError("");
  };

  // Distrito: «Otro» permite escribir uno que no esté en la lista, para no dejar
  // sin publicar a quien viva en un distrito que se nos escape.
  const [districtOther, setDistrictOther] = useState(false);

  const changeProvince = (province: string) => {
    // Al cambiar de provincia, el distrito anterior deja de ser válido: se
    // limpia para no arrastrar, p.ej., «Boquete» a una publicación de Coclé.
    // Lo mismo con el punto del mapa.
    setForm((prev) => ({ ...prev, province, district: "", point: null }));
    setDistrictOther(false);
    setError("");
  };

  const DISTRICT_OTHER = "__otro__";
  const changeDistrict = (value: string) => {
    if (value === DISTRICT_OTHER) {
      setDistrictOther(true);
      set("district", "");
    } else {
      setDistrictOther(false);
      set("district", value);
    }
    set("point", null);
  };

  const placePoint = (point: LatLng) => {
    const [lat, lng] = point;
    const { minLat, maxLat, minLng, maxLng } = PANAMA_BOUNDS;
    if (lat < minLat || lat > maxLat || lng < minLng || lng > maxLng) {
      return setError("El punto está fuera de Panamá.");
    }
    set("point", point);
  };
  const mapCenter = districtCenter(form)?.center;
  const toggleUse = (u: LandUse) =>
    setForm((prev) => ({
      ...prev,
      uses: prev.uses.includes(u) ? prev.uses.filter((x) => x !== u) : [...prev.uses, u],
    }));

  const sellsRent = form.operation === "alquiler" || form.operation === "ambas";
  const sellsSale = form.operation === "venta" || form.operation === "ambas";

  const validate = (): string => {
    if (step === 1) {
      if (!form.title.trim()) return "Escribe un título para la publicación.";
      // Comprobamos aquí el mínimo del esquema: antes solo mirábamos que no
      // estuviera vacío y el rechazo del servidor aparecía en el paso 4.
      if (form.title.trim().length < LAND_TITLE_MIN_LENGTH)
        return `El título debe tener al menos ${LAND_TITLE_MIN_LENGTH} caracteres.`;
      if (!(Number(form.area) > 0)) return "Indica el área en hectáreas.";
      if (form.uses.length === 0) return "Selecciona al menos un uso permitido.";
    }
    if (step === 2) {
      if (!form.province.trim()) return "Indica la provincia.";
      if (!form.district.trim()) return "Indica el distrito.";
    }
    if (step === 3 && sellsRent && !(Number(form.pricePerMonth) > 0)) {
      return "Indica el precio de alquiler mensual.";
    }
    // Una venta sin precio no tiene sentido y el esquema exige salePrice > 0.
    if (step === 3 && sellsSale && !(Number(form.salePrice) > 0)) {
      return "Indica el precio de venta.";
    }
    return "";
  };

  const next = () => {
    const err = validate();
    if (err) return setError(err);
    setStep((s) => Math.min(4, s + 1));
  };
  const prev = () => {
    setError("");
    setStep((s) => Math.max(1, s - 1));
  };

  /** Sube las fotos indicadas y reparte el resultado en subidas y fallidas. */
  const uploadPhotos = async (
    landId: string,
    files: File[],
  ): Promise<{ ok: File[]; failed: File[] }> => {
    const ok: File[] = [];
    const failed: File[] = [];
    for (const file of files) {
      try {
        await uploadLandPhoto(landId, file);
        ok.push(file);
      } catch {
        failed.push(file);
      }
    }
    return { ok, failed };
  };

  /** Activa el terreno ya creado y sale del asistente. */
  const activateAndLeave = async (landId: string) => {
    // `POST /lands` crea en `draft` y el catálogo solo lista los `active`: sin
    // esto el terreno no aparecía en ninguna parte.
    await setLandStatus(landId, "active");
    navigate({ to: "/dashboard/lands", replace: true });
  };

  const publish = async () => {
    setSubmitting(true);
    setError("");
    try {
      // Si venimos de un reintento el terreno ya existe: volver a crearlo
      // dejaría una publicación duplicada por cada intento fallido.
      let landId = draftId;
      if (!landId) {
        landId = await createDraft();
        setDraftId(landId);
      }

      // Subimos solo lo que aún no está en el servidor. Seguir la pista de las
      // ya subidas —en vez de la de las pendientes— hace que reintentar no
      // duplique la galería y que añadir o quitar fotos entre intentos siga
      // funcionando sin listas que se quedan desfasadas.
      const toUpload = photos.filter((f) => !uploaded.includes(f));
      const { ok, failed } = await uploadPhotos(landId, toUpload);
      if (ok.length > 0) setUploaded((prev) => [...prev, ...ok]);
      setFailedPhotos(failed);

      if (failed.length > 0) {
        // Ni activamos ni navegamos. Publicar sin las fotos que el usuario
        // eligió es justo el resultado que no quiere, y antes el aviso se
        // perdía porque navegábamos en la misma tanda que lo mostraba.
        setError(
          `No se pudieron subir ${failed.length} de ${toUpload.length} fotos. ` +
            "El terreno quedó guardado como borrador y aún no es visible.",
        );
        setSubmitting(false);
        return;
      }

      await activateAndLeave(landId);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo publicar el terreno.");
      setSubmitting(false);
    }
  };

  /** Publica dejando fuera las fotos que no subieron. */
  const publishWithoutFailed = async () => {
    if (!draftId) return;
    setSubmitting(true);
    setError("");
    try {
      await activateAndLeave(draftId);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo publicar el terreno.");
      setSubmitting(false);
    }
  };

  /** Crea el terreno en `draft` y devuelve su id. */
  const createDraft = async (): Promise<string> => {
    // La operación y el precio de venta SÍ se persisten: antes se
    // omitían del DTO, así que todo terreno nacía como «alquiler» y el detalle
    // nunca ofrecía comprar. `salePrice` solo se envía en venta/ambas y con
    // valor > 0, que es lo que exige el esquema. Las fotos se suben aparte.
    const dto: CreateLandDto = {
      title: form.title.trim(),
      description: form.description.trim() || undefined,
      area: Number(form.area),
      allowedUses: form.uses,
      location: {
        province: form.province.trim(),
        district: form.district.trim(),
        corregimiento: form.corregimiento.trim() || undefined,
        addressLine: form.addressLine.trim() || undefined,
        ...(form.point ? { lat: form.point[0], lng: form.point[1] } : {}),
      },
      availability: {
        availableFrom: form.availableFrom || undefined,
        availableTo: form.availableTo || undefined,
      },
      priceRule: {
        currency: form.currency,
        pricePerMonth: Number(form.pricePerMonth) || 0,
      },
      operation: form.operation,
      ...(sellsSale && Number(form.salePrice) > 0
        ? { salePrice: Number(form.salePrice) }
        : {}),
    };
    const land = await createLand(dto);
    return land.id;
  };

  // Si el usuario quita una foto que había fallado, el aviso deja de aplicarle.
  const stillFailing = failedPhotos.filter((f) => photos.includes(f));

  const pct = `${(step / 4) * 100}%`;

  return (
    <div className="pub">
      <div className="pub-nav">
        <Link to="/dashboard/lands" className="pub-nav__cancel">
          <X size={17} /> Cancelar
        </Link>
        <span className="pub-nav__brand">
          <span className="pub-nav__brand-mark">
            <Sprout size={22} strokeWidth={1.8} />
          </span>
          <span className="pub-nav__brand-name">Publicar terreno</span>
        </span>
        <span className="pub-nav__step">Paso {step} de 4</span>
      </div>

      <div className="pub-wrap">
        <div className="pub-progress">
          <div className="pub-progress__fill" style={{ width: pct }} />
        </div>
        <div className="pub-steps">
          {STEP_LABELS.map((label, i) => (
            <span key={label} className={i + 1 === step ? "is-active" : ""}>
              {label}
            </span>
          ))}
        </div>

        <h1 className="pub-title">Paso {STEP_TITLES[step - 1]}</h1>

        <div className="pub-card">
          {step === 1 && (
            <div className="pub-step">
              <label className="pub-label">Título de la publicación</label>
              <input data-testid="publish-title-input"
                className="pub-input"
                value={form.title}
                onChange={(e) => set("title", e.target.value)}
                placeholder="Ej. Finca El Tamarindo"
                minLength={LAND_TITLE_MIN_LENGTH}
                aria-describedby="pub-title-hint"
              />
              <p id="pub-title-hint" className="pub-hint">
                Mínimo {LAND_TITLE_MIN_LENGTH} caracteres.
              </p>
              <label className="pub-label pub-label--mt">Descripción</label>
              <textarea data-testid="publish-description-input"
                className="pub-input"
                value={form.description}
                onChange={(e) => set("description", e.target.value)}
                placeholder="Describe el terreno, agua, acceso, suelo…"
              />
              <div className="pub-grid-loc">
                <div>
                  <label className="pub-label">Área (hectáreas)</label>
                  <input data-testid="publish-area-input"
                    className="pub-input"
                    type="number"
                    min={0}
                    step="0.1"
                    value={form.area}
                    onChange={(e) => set("area", e.target.value)}
                    placeholder="0.0"
                  />
                </div>
                <div>
                  <label className="pub-label">Tipo de operación</label>
                  <div className="pub-seg">
                    {(["alquiler", "venta", "ambas"] as Operation[]).map((op) => (
                      <button data-testid={`publish-operation-${op}`}
                        key={op}
                        type="button"
                        className={`pub-seg__btn ${form.operation === op ? "is-active" : ""}`}
                        onClick={() => set("operation", op)}
                      >
                        {op === "alquiler" ? "Alquiler" : op === "venta" ? "Venta" : "Ambas"}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
              <label className="pub-label pub-label--mt">Usos permitidos</label>
              <div className="pub-chips">
                {USES.map((u) => {
                  const on = form.uses.includes(u.value);
                  return (
                    <button data-testid={`publish-use-${u.value}`}
                      key={u.value}
                      type="button"
                      className={`pub-chip ${on ? "is-active" : ""}`}
                      onClick={() => toggleUse(u.value)}
                    >
                      {on && <Check size={14} />} {u.label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="pub-step">
              <div className="pub-grid2" style={{ marginTop: 0 }}>
                <div>
                  <label className="pub-label">Provincia</label>
                  {/* Desplegable, no texto libre: por ahí entraron provincias
                      como «f» y «fffff», que acabaron publicadas como opciones
                      del filtro del catálogo. */}
                  <select data-testid="publish-province-select"
                    className="pub-input"
                    value={form.province}
                    onChange={(e) => changeProvince(e.target.value)}
                  >
                    <option value="">Elige una provincia…</option>
                    {PANAMA_PROVINCES.map((p) => (
                      <option key={p} value={p}>{p}</option>
                    ))}
                    <optgroup label="Comarcas">
                      {PANAMA_COMARCAS.map((c) => (
                        <option key={c} value={c}>{c}</option>
                      ))}
                    </optgroup>
                  </select>
                </div>
                <div>
                  <label className="pub-label">Distrito</label>
                  {/* Depende de la provincia y con salida «Otro». Deshabilitado
                      hasta elegir provincia, porque los distritos son suyos. Con
                      «Otro» aparece un campo libre para no bloquear a nadie cuyo
                      distrito no esté en la lista. */}
                  {districtOther ? (
                    <input
                      className="pub-input"
                      value={form.district}
                      onChange={(e) => set("district", e.target.value)}
                      placeholder="Escribe el distrito"
                      autoFocus
                    />
                  ) : (
                    <select data-testid="publish-district-select"
                      className="pub-input"
                      value={form.district}
                      onChange={(e) => changeDistrict(e.target.value)}
                      disabled={!form.province}
                    >
                      <option value="">
                        {form.province ? "Elige un distrito…" : "Elige antes la provincia"}
                      </option>
                      {districtsOf(form.province).map((d) => (
                        <option key={d} value={d}>{d}</option>
                      ))}
                      <option value={DISTRICT_OTHER}>Otro (no aparece)…</option>
                    </select>
                  )}
                </div>
              </div>
              <label className="pub-label pub-label--mt">
                Corregimiento <span>(opcional)</span>
              </label>
              <input className="pub-input" value={form.corregimiento} onChange={(e) => set("corregimiento", e.target.value)} placeholder="El Espinal" />
              <label className="pub-label pub-label--mt">Dirección / referencia</label>
              <input className="pub-input" value={form.addressLine} onChange={(e) => set("addressLine", e.target.value)} placeholder="Sector, camino principal…" />
              {mapCenter && form.district.trim() && (
                <>
                  <p className="pub-label pub-label--mt">
                    Punto en el mapa <span>(opcional)</span>
                  </p>
                  <div className="pub-map" data-testid="publish-map">
                    <Suspense fallback={null}>
                      <LocationPicker center={mapCenter} value={form.point} onChange={placePoint} />
                    </Suspense>
                  </div>
                  <p className="pub-hint">
                    <MapPin size={14} />
                    {form.point
                      ? "Arrastra el marcador o haz clic en otro sitio para corregirlo."
                      : "Haz clic donde está el terreno. Si no lo marcas, saldrá en una zona aproximada del distrito."}
                    {form.point && (
                      <button type="button" className="pub-map__clear" onClick={() => set("point", null)}>
                        Quitar el punto
                      </button>
                    )}
                  </p>
                </>
              )}
            </div>
          )}

          {step === 3 && (
            <div className="pub-step">
              {sellsRent && (
                <div className="pub-grid2" style={{ marginTop: 0 }}>
                  <div>
                    <label className="pub-label">Precio de alquiler</label>
                    <div style={{ display: "flex", gap: "8px" }}>
                      <input data-testid="publish-price-input"
                        className="pub-input"
                        type="number"
                        min={0}
                        value={form.pricePerMonth}
                        onChange={(e) => set("pricePerMonth", e.target.value)}
                        placeholder="420"
                      />
                      <div className="pub-seg pub-seg--sm">
                        {(["USD", "PAB"] as Currency[]).map((c) => (
                          <button
                            key={c}
                            type="button"
                            className={`pub-seg__btn ${form.currency === c ? "is-active" : ""}`}
                            onClick={() => set("currency", c)}
                          >
                            {c}
                          </button>
                        ))}
                      </div>
                    </div>
                    <span className="pub-price-suffix">por mes</span>
                  </div>
                  {sellsSale && (
                    <div>
                      <label className="pub-label">Precio de venta</label>
                      <input className="pub-input" type="number" min={0} value={form.salePrice} onChange={(e) => set("salePrice", e.target.value)} placeholder="48000" />
                      <span className="pub-price-suffix">precio total</span>
                    </div>
                  )}
                </div>
              )}
              {!sellsRent && sellsSale && (
                <div>
                  <label className="pub-label">Precio de venta</label>
                  <input className="pub-input" type="number" min={0} value={form.salePrice} onChange={(e) => set("salePrice", e.target.value)} placeholder="48000" />
                  <span className="pub-price-suffix">precio total</span>
                </div>
              )}

              <div className="pub-subtitle">
                Disponibilidad <span>(para alquiler)</span>
              </div>
              <div className="pub-grid2" style={{ marginTop: 0 }}>
                <div>
                  <label className="pub-label">Disponible desde</label>
                  <input data-testid="publish-from-input" className="pub-input" type="date" value={form.availableFrom} onChange={(e) => set("availableFrom", e.target.value)} />
                </div>
                <div>
                  <label className="pub-label">
                    Hasta <span>(opcional)</span>
                  </label>
                  <input data-testid="publish-to-input" className="pub-input" type="date" value={form.availableTo} onChange={(e) => set("availableTo", e.target.value)} />
                </div>
              </div>
              <p className="pub-hint">
                <Info size={14} /> Panamá opera en USD/PAB con paridad 1:1.
              </p>
            </div>
          )}

          {step === 4 && (
            <div className="pub-step">
              <div style={{ fontFamily: "var(--ts-font-serif)", fontSize: "19px", fontWeight: 600 }}>Fotos del terreno</div>
              <p style={{ color: "var(--ts-sage-2)", fontSize: "14px", margin: "3px 0 18px" }}>
                Sube hasta {MAX_PHOTOS} fotos (JPG, PNG o WebP · máx. 5 MB). La primera será la portada.
              </p>

              {photos.length < MAX_PHOTOS && (
                <label
                  className="pub-drop"
                  style={{ cursor: "pointer", display: "block" }}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    addFiles(e.dataTransfer.files);
                  }}
                >
                  <CloudUpload size={34} strokeWidth={1.6} />
                  <div className="pub-drop__main">
                    Arrastra tus fotos o <b>haz clic para elegir</b>
                  </div>
                  <div className="pub-drop__sub">{photos.length}/{MAX_PHOTOS} añadidas</div>
                  <input data-testid="publish-photos-input"
                    type="file"
                    accept={ACCEPTED_TYPES.join(",")}
                    multiple
                    hidden
                    onChange={(e) => {
                      addFiles(e.target.files);
                      e.target.value = "";
                    }}
                  />
                </label>
              )}

              {photos.length > 0 && (
                <div className="pub-thumbs">
                  {photos.map((file, i) => (
                    <div key={`${file.name}-${i}`} className={`pub-thumb ${i === 0 ? "is-cover" : ""}`}>
                      <img src={URL.createObjectURL(file)} alt={`Foto ${i + 1}`} />
                      {i === 0 && <span className="pub-thumb__cover">Portada</span>}
                      <div className="pub-thumb__actions">
                        {i !== 0 && (
                          <button type="button" title="Hacer portada" onClick={() => makeCover(i)}>
                            <Star size={14} />
                          </button>
                        )}
                        <button type="button" title="Quitar" onClick={() => removePhoto(i)}>
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div className="pub-note">
                <Check size={20} />
                <div>
                  Tu publicación quedará <b>visible en el catálogo</b>. Podrás pausarla o editarla cuando
                  quieras.
                </div>
              </div>
            </div>
          )}

          {error && <p data-testid="publish-error" className="pub-error">{error}</p>}

          {stillFailing.length > 0 && (
            <div className="pub-retry">
              <div className="pub-retry__list">
                Sin subir: {stillFailing.map((f) => f.name).join(" · ")}
              </div>
              <div className="pub-retry__actions">
                <button
                  type="button"
                  className="pub-retry__btn pub-retry__btn--primary"
                  onClick={publish}
                  disabled={submitting}
                >
                  {submitting ? "Reintentando…" : "Reintentar fotos"}
                </button>
                <button
                  type="button"
                  className="pub-retry__btn"
                  onClick={publishWithoutFailed}
                  disabled={submitting}
                >
                  Publicar sin ellas
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="pub-foot">
          {step > 1 ? (
            <button data-testid="publish-back-button" type="button" className="pub-back" onClick={prev}>
              <ArrowLeft size={16} /> Atrás
            </button>
          ) : (
            <Link to="/dashboard/lands" className="pub-back">
              <ArrowLeft size={16} /> Atrás
            </Link>
          )}

          {step < 4 ? (
            <button data-testid="publish-next-button" type="button" className="pub-next" onClick={next}>
              Continuar <ArrowRight size={17} />
            </button>
          ) : (
            <button data-testid="publish-submit-button" type="button" className="pub-next pub-next--publish" onClick={publish} disabled={submitting}>
              <Check size={17} /> {submitting ? "Publicando…" : "Publicar terreno"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
