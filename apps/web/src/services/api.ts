/**
 * API client para apps/web — conecta con backend-api.
 * Cuando hay sesión de Clerk, envía el JWT real (`Authorization: Bearer`) para
 * que el backend identifique al usuario. Solo cae al bypass de dev
 * (`x-dev-*`) si no hay sesión activa (p. ej. flujos públicos en local).
 */
import { apiErrorMessage } from "../lib/api-error";
import type {
  ApiSuccess,
  ChatDto,
  ChatMessageDto,
  ContractDto,
  CreateLandDto,
  CreateRentalRequestDto,
  ExternalContactDto,
  LandDto,
  PaymentDto,
  PublicOwnerProfileDto,
  ReceiptDto,
  RentalRequestDto,
} from "@terrashare/shared";

/**
 * Nombre de la cabecera de idempotencia (HU-42).
 *
 * Se declara aquí en vez de importarla desde `@terrashare/shared`: ese paquete
 * se resuelve por alias a su código fuente y su `index` re-exporta los esquemas
 * de `zod`. Un import de *valor* desde la raíz arrastraría `zod` al bundle del
 * web —que no lo declara como dependencia— y rompería el build; los imports de
 * tipo se borran en compilación y no lo hacen.
 * Debe coincidir con `packages/shared/src/schemas/payments.ts`.
 */
const IDEMPOTENCY_HEADER = "Idempotency-Key";

const BASE_URL = import.meta.env.VITE_API_BASE_URL || "http://localhost:3000";

declare global {
  interface Window {
    Clerk?: {
      session?: { getToken: () => Promise<string | null> } | null;
    };
  }
}

const buildHeaders = async (): Promise<Record<string, string>> => {
  const headers: Record<string, string> = { "Content-Type": "application/json" };

  // Identidad real: si hay sesión de Clerk, enviamos su JWT. El backend valida
  // el token y deriva el usuario de `sub`. Importante: NO enviamos los headers
  // `x-dev-*` en este caso, porque el middleware prioriza el bypass sobre el
  // token y todos los usuarios colapsarían en uno solo.
  try {
    const token = await window.Clerk?.session?.getToken();
    if (token) {
      headers["Authorization"] = `Bearer ${token}`;
      return headers;
    }
  } catch {
    // Sin token utilizable → caemos al fallback de dev.
  }

  if (import.meta.env.DEV) {
    headers["x-dev-role"] = "user";
    headers["x-dev-user-id"] = "web_dev_user";
  }
  return headers;
};

const handleResponse = async (res: Response): Promise<unknown> => {
  if (!res.ok) {
    let body: unknown;
    try { body = await res.json(); } catch { body = {}; }
    throw new Error(apiErrorMessage(body, res.status, res.statusText));
  }
  return res.json();
};

const request = async <T = unknown>(
  method: string,
  path: string,
  body?: unknown,
  extraHeaders?: Record<string, string>,
): Promise<ApiSuccess<T>> => {
  const headers = { ...(await buildHeaders()), ...(extraHeaders ?? {}) };
  const opts: RequestInit = { method, headers };
  if (body != null) opts.body = JSON.stringify(body);
  const res = await fetch(`${BASE_URL}${path}`, opts);
  return (await handleResponse(res)) as ApiSuccess<T>;
};

// ─── Lands ───────────────────────────────────────────────────────────────────

export interface CatalogFilters {
  type?: string;
  province?: string;
  district?: string;
  /** Texto libre: título, descripción, provincia y distrito. */
  q?: string;
  /** "alquiler" | "venta"; «ambas» satisface a las dos. */
  operation?: string;
  priceMax?: number;
  /** Hectáreas. */
  areaMin?: number;
  areaMax?: number;
  availableFrom?: string;
  sort?: string;
  order?: "asc" | "desc";
  page?: number;
  pageSize?: number;
}

/** Metadatos de paginación que devuelve `GET /api/v1/lands`. */
export interface LandsPagination {
  page: number;
  pageSize: number;
  totalItems: number;
  totalPages: number;
}

export interface LandsPage {
  items: LandDto[];
  pagination: LandsPagination;
}

function catalogParams(filters: CatalogFilters): URLSearchParams {
  const params = new URLSearchParams();
  if (filters.type) params.set("use", filters.type);
  if (filters.province) params.set("province", filters.province);
  if (filters.district) params.set("district", filters.district);
  if (filters.q) params.set("q", filters.q);
  if (filters.operation) params.set("operation", filters.operation);
  if (filters.priceMax) params.set("priceMax", String(filters.priceMax));
  if (filters.areaMin !== undefined) params.set("areaMin", String(filters.areaMin));
  if (filters.areaMax !== undefined) params.set("areaMax", String(filters.areaMax));
  if (filters.availableFrom) params.set("availableFrom", filters.availableFrom);
  if (filters.sort) params.set("sort", filters.sort);
  if (filters.order) params.set("order", filters.order);
  if (filters.page) params.set("page", String(filters.page));
  if (filters.pageSize) params.set("pageSize", String(filters.pageSize));
  return params;
}

/**
 * GET /api/v1/lands conservando los metadatos de paginación.
 *
 * `listLands` los descarta y devuelve solo los elementos, que es lo que
 * necesitan la landing y la home; el catálogo necesita el total para poder
 * paginar y para no volver a decir «20 terrenos» cuando hay 36.
 */
export const searchLands = async (filters: CatalogFilters = {}): Promise<LandsPage> => {
  const qs = catalogParams(filters).toString();
  const res = await request<LandsPage>("GET", `/api/v1/lands${qs ? `?${qs}` : ""}`);
  const data = res?.data as unknown as Partial<LandsPage> | LandDto[] | undefined;

  if (Array.isArray(data)) {
    return {
      items: data,
      pagination: { page: 1, pageSize: data.length, totalItems: data.length, totalPages: 1 },
    };
  }

  const items = data?.items ?? [];
  return {
    items,
    pagination: data?.pagination ?? {
      page: 1,
      pageSize: items.length,
      totalItems: items.length,
      totalPages: 1,
    },
  };
};

/** GET /api/v1/lands — listado con filtros (use, province, district, priceMax, areaMin, areaMax, availableFrom, sort, order) */
export const listLands = async (filters: CatalogFilters = {}): Promise<LandDto[]> =>
  (await searchLands(filters)).items;

/** GET /api/v1/lands/me - lista lands del usuario actual */
export const getMyLands = async (): Promise<LandDto[]> => {
  const res = await request<LandDto[]>("GET", "/api/v1/lands/me");
  return res?.data ?? [];
};

/** POST /api/v1/rental-requests */
export const createRentalRequest = async (
  payload: CreateRentalRequestDto,
): Promise<RentalRequestDto | null> => {
  const res = await request<RentalRequestDto>("POST", "/api/v1/rental-requests", payload);
  return res?.data ?? null;
};

/**
 * GET /api/v1/rental-requests
 *
 * Con `role: "owner"` devuelve las solicitudes RECIBIDAS en los terrenos de
 * quien consulta, en vez de las que ha enviado. Sin ese parámetro el dueño no
 * veía nunca sus solicitudes entrantes.
 */
export const listRentalRequests = async (
  role?: "owner",
): Promise<RentalRequestDto[]> => {
  const path = role === "owner" ? "/api/v1/rental-requests?role=owner" : "/api/v1/rental-requests";
  const res = await request<RentalRequestDto[]>("GET", path);
  return res?.data ?? [];
};

/**
 * PATCH /api/v1/rental-requests/:requestId/status — aprobar o rechazar.
 * El backend comprueba que quien responde sea el dueño del terreno.
 */
export const updateRentalRequestStatus = async (
  requestId: string,
  status: "approved" | "rejected" | "cancelled",
): Promise<RentalRequestDto | null> => {
  const res = await request<RentalRequestDto>(
    "PATCH",
    `/api/v1/rental-requests/${requestId}/status`,
    { status },
  );
  return res?.data ?? null;
};

/** GET /api/v1/rental-requests/:requestId */
export const getRentalRequestById = async (requestId: string): Promise<RentalRequestDto | null> => {
  const res = await request<RentalRequestDto>("GET", `/api/v1/rental-requests/${requestId}`);
  return res?.data ?? null;
};

/** GET /api/v1/lands/:landId */
export const getLandById = async (landId: string): Promise<LandDto | null> => {
  const res = await request<LandDto>("GET", `/api/v1/lands/${landId}`);
  return res?.data ?? null;
};

/** GET /api/v1/users/:userId/public — perfil público del propietario. */
export const getOwnerPublicProfile = async (
  userId: string,
): Promise<PublicOwnerProfileDto | null> => {
  const res = await request<PublicOwnerProfileDto>("GET", `/api/v1/users/${userId}/public`);
  return res?.data ?? null;
};

/** POST /api/v1/lands — publica un terreno nuevo. */
export const createLand = async (dto: CreateLandDto): Promise<LandDto> => {
  const res = await request<LandDto>("POST", "/api/v1/lands", dto);
  return res.data;
};

/**
 * PATCH /api/v1/lands/:landId/status — cambia el estado de un terreno propio.
 *
 * `POST /lands` crea siempre en `draft`, y el catálogo público solo lista los
 * `active`: sin esta llamada un terreno recién creado no aparece en ninguna
 * parte. El backend expone el endpoint desde hace tiempo, pero la web
 * nunca lo llamaba.
 *
 * Pasar a `active` es además lo que dispara las alertas de búsquedas guardadas
 * (HU-99) y deja rastro en la bitácora, así que la publicación tiene que ir por
 * aquí y no por un estado inicial distinto en la creación.
 */
export const setLandStatus = async (
  landId: string,
  status: "draft" | "active" | "inactive",
): Promise<LandDto> => {
  const res = await request<LandDto>("PATCH", `/api/v1/lands/${landId}/status`, { status });
  return res.data;
};

// ─── Fotos de terrenos ─────────────────────────────────────────────────

/** Convierte una URL relativa de foto (`/api/v1/lands/…`) en absoluta al backend. */
export const photoSrc = (path: string): string =>
  path.startsWith("http") ? path : `${BASE_URL}${path}`;

/**
 * POST /api/v1/lands/:landId/photos — sube una foto (multipart).
 * No usa `request()` porque este envía JSON; aquí va `FormData`, cuyo
 * `Content-Type` (con boundary) debe fijar el navegador, no nosotros.
 */
export const uploadLandPhoto = async (
  landId: string,
  file: File,
): Promise<{ url: string; photos: string[] }> => {
  const headers = await buildHeaders();
  delete headers["Content-Type"]; // deja que el navegador ponga el boundary
  const fd = new FormData();
  fd.append("file", file);
  const res = await fetch(`${BASE_URL}/api/v1/lands/${landId}/photos`, {
    method: "POST",
    headers,
    body: fd,
  });
  const body = (await handleResponse(res)) as ApiSuccess<{ url: string; photos: string[] }>;
  return body.data;
};

/** DELETE /api/v1/lands/:landId/photos/:fileId — quita una foto. */
export const deleteLandPhoto = async (
  landId: string,
  fileId: string,
): Promise<{ photos: string[] }> => {
  const res = await request<{ photos: string[] }>(
    "DELETE",
    `/api/v1/lands/${landId}/photos/${fileId}`,
  );
  return res.data;
};

// ─── Favorites ─────────────────────────────────────────────────────────

/** GET /api/v1/users/me/favorites — terrenos guardados por el usuario. */
export const getMyFavorites = async (): Promise<LandDto[]> => {
  const res = await request<LandDto[]>("GET", "/api/v1/users/me/favorites");
  return res?.data ?? [];
};

/** POST /api/v1/users/me/favorites/:landId — guarda un terreno (idempotente). */
export const addFavorite = async (landId: string): Promise<void> => {
  await request("POST", `/api/v1/users/me/favorites/${landId}`);
};

/** DELETE /api/v1/users/me/favorites/:landId — quita un terreno de guardados. */
export const removeFavorite = async (landId: string): Promise<void> => {
  await request("DELETE", `/api/v1/users/me/favorites/${landId}`);
};

// ─── Payments ─────────────────────────────────────────────────────────────────

interface CheckoutSessionInput {
  rentalRequestId: string;
  currency?: string;
  successUrl: string;
  cancelUrl: string;
  /** Clave de idempotencia para evitar sesiones/cobros duplicados (HU-42). */
  idempotencyKey?: string;
}

/** POST /api/v1/payments/checkout-session */
export const createCheckoutSession = async ({
  rentalRequestId,
  currency = "USD",
  successUrl,
  cancelUrl,
  idempotencyKey,
}: CheckoutSessionInput): Promise<any> => {
  const res = await request(
    "POST",
    "/api/v1/payments/checkout-session",
    { rentalRequestId, currency, successUrl, cancelUrl },
    idempotencyKey ? { [IDEMPOTENCY_HEADER]: idempotencyKey } : undefined,
  );
  return res?.data ?? null;
};

/** POST /api/v1/payments/create-intent */
export const createPaymentIntent = async ({
  rentalRequestId,
  currency = "USD",
}: {
  rentalRequestId: string;
  currency?: string;
}): Promise<any> => {
  const res = await request("POST", "/api/v1/payments/create-intent", { rentalRequestId, currency });
  return res?.data ?? null;
};

/** GET /api/v1/payments?rentalRequestId=x */
export const getPaymentsByRequest = async (rentalRequestId: string): Promise<PaymentDto[]> => {
  const res = await request<PaymentDto[]>(
    "GET",
    `/api/v1/payments?rentalRequestId=${rentalRequestId}`,
  );
  return res?.data ?? [];
};

/** GET /api/v1/payments - lista todos los pagos del usuario */
export const getMyPayments = async (): Promise<PaymentDto[]> => {
  const res = await request<PaymentDto[]>("GET", "/api/v1/payments");
  return res?.data ?? [];
};

/** GET /api/v1/payments/:id/receipt — datos del recibo descargable (HU-43) */
export const getReceipt = async (paymentId: string): Promise<ReceiptDto | null> => {
  const res = await request<ReceiptDto>("GET", `/api/v1/payments/${paymentId}/receipt`);
  return res?.data ?? null;
};

/**
 * POST /api/v1/payments/confirm — verifica el estado del pago directamente
 * contra Stripe (no depende del webhook). Devuelve el estado resultante.
 */
export const confirmPayment = async (
  rentalRequestId: string,
): Promise<{ status?: string; paymentId?: string } | null> => {
  const res = await request<{ status?: string; paymentId?: string; rentalRequestId?: string }>(
    "POST",
    "/api/v1/payments/confirm",
    { rentalRequestId },
  );
  return res?.data ?? null;
};

type LandLike = Record<string, any>;

const adaptLandForCatalog = (land: LandLike | null | undefined) => {
  if (!land) return null;
  return {
    ...land,
    priceRule: {
      ...land.priceRule,
      pricePerMonth: land.priceRule?.pricePerMonth ?? land.monthlyPrice ?? 0,
    },
    location: {
      ...land.location,
      province: land.location?.province ?? "",
      district: land.location?.district ?? "",
    },
    areaHectares: land.area ?? 0,
    type: land.allowedUses?.[0] ?? "",
    features: land.features ?? [],
    // Sin "No especificado" por defecto; el backend ya sirve estos campos
    // y la UI oculta los ausentes.
    water: land.water,
    access: land.access,
    mapPosition: land.mapPosition ?? { x: 50, y: 50 },
  };
};

export const adaptLand = (land: LandLike | null | undefined) => {
  if (!land) return null;
  return {
    ...land,
    monthlyPrice: land.priceRule?.pricePerMonth ?? land.monthlyPrice ?? 0,
    province: land.location?.province ?? land.province ?? "",
    district: land.location?.district ?? land.district ?? "",
    areaHectares: land.area ?? land.areaHectares ?? 0,
    type: land.allowedUses?.[0] ?? land.type ?? "",
    availableFrom: land.availability?.availableFrom ?? land.availableFrom ?? "",
    availableTo: land.availability?.availableTo ?? land.availableTo ?? "",
  };
};

export const getChats = async (): Promise<ChatDto[]> => {
  const res = await request<ChatDto[]>("GET", "/api/v1/chats");
  return res?.data ?? [];
};

export const createChat = async ({
  landId,
  rentalRequestId,
  participants,
}: {
  landId?: string;
  rentalRequestId?: string;
  participants?: unknown;
}): Promise<ChatDto | null> => {
  const res = await request<ChatDto>("POST", "/api/v1/chats", { landId, rentalRequestId, participants });
  return res?.data ?? null;
};

export const getMessages = async (chatId: string): Promise<ChatMessageDto[]> => {
  const res = await request<ChatMessageDto[]>("GET", `/api/v1/chats/${chatId}/messages`);
  return res?.data ?? [];
};

export const sendMessage = async (chatId: string, text: string): Promise<ChatMessageDto | null> => {
  const res = await request<ChatMessageDto>("POST", `/api/v1/chats/${chatId}/messages`, { text });
  return res?.data ?? null;
};

export const getExternalContact = async (chatId: string): Promise<ExternalContactDto | null> => {
  const res = await request<ExternalContactDto>("GET", `/api/v1/chats/${chatId}/external-contact`);
  return res?.data ?? null;
};

// ─── Profile ──────────────────────────────────────────────────────────────────

export interface UserProfile {
  fullName?: string;
  phone?: string;
  province?: string;
  marketPreference?: "busco" | "ofrezco";
  /** Sin valor, los avisos por correo están activados. */
  emailNotifications?: boolean;
  /** Sin valor, el teléfono no se comparte. */
  showPhone?: boolean;
}

interface MeResponse {
  id: string;
  email: string;
  role: string;
  profile: UserProfile;
}

/** GET /api/v1/auth/me */
export const getMe = async (): Promise<MeResponse | null> => {
  const res = await request<MeResponse>("GET", "/api/v1/auth/me");
  return res?.data ?? null;
};

/** PATCH /api/v1/auth/profile — datos y preferencias del perfil */
export const updateMyProfile = async (payload: UserProfile): Promise<MeResponse | null> => {
  const res = await request<MeResponse>("PATCH", "/api/v1/auth/profile", payload);
  return res?.data ?? null;
};

/** PATCH /api/v1/notifications/read-all */
export const markAllNotificationsRead = async (): Promise<void> => {
  await request<{ updated: number }>("PATCH", "/api/v1/notifications/read-all");
};

export type ReportTargetType = "land" | "user" | "chat";
export type ReportReason = "spam" | "fraude" | "contenido_inapropiado" | "informacion_falsa" | "otro";

export interface CreateReportInput {
  targetType: ReportTargetType;
  targetId: string;
  reason: ReportReason;
  description?: string;
}

/** POST /api/v1/reports — reporta un terreno/usuario/chat (usuario autenticado). */
export const createReport = async (input: CreateReportInput): Promise<{ id: string } | null> => {
  const res = await request<{ id: string }>("POST", "/api/v1/reports", input);
  return res?.data ?? null;
};

// ─── Reviews ────────────────────────────────────────────────────────────

export interface ReviewDto {
  id: string;
  contractId: string;
  senderId: string;
  receiverId: string;
  rating: number;
  comment?: string;
  createdAt: string;
}

export interface RatingDto {
  averageRating: number;
  totalReviews: number;
}

/** POST /api/v1/reviews — dejar una reseña. */
export const createReview = async (input: {
  contractId: string;
  receiverId: string;
  rating: number;
  comment?: string;
}): Promise<ReviewDto | null> => {
  const res = await request<ReviewDto>("POST", "/api/v1/reviews", input);
  return res?.data ?? null;
};

/** GET /api/v1/users/:userId/reviews — reseñas de un usuario. */
export const getReviewsByUser = async (userId: string, contractId?: string): Promise<ReviewDto[]> => {
  const params = contractId ? `?contractId=${encodeURIComponent(contractId)}` : "";
  const res = await request<ReviewDto[]>("GET", `/api/v1/users/${userId}/reviews${params}`);
  return res?.data ?? [];
};

/** GET /api/v1/users/:userId/rating — calificación promedio. */
export const getRatingByUser = async (userId: string): Promise<RatingDto> => {
  const res = await request<RatingDto>("GET", `/api/v1/users/${userId}/rating`);
  return res?.data ?? { averageRating: 0, totalReviews: 0 };
};

// ─── Saved Searches (HU-99) ──────────────────────────────────────────

export interface SavedSearchDto {
  id: string;
  userId: string;
  name: string;
  filters: Record<string, unknown>;
  createdAt: string;
}

/** POST /api/v1/users/me/saved-searches — guardar un filtro con nombre. */
export const createSavedSearch = async (input: {
  name: string;
  filters: Record<string, unknown>;
}): Promise<SavedSearchDto | null> => {
  const res = await request<SavedSearchDto>("POST", "/api/v1/users/me/saved-searches", input);
  return res?.data ?? null;
};

/** GET /api/v1/users/me/saved-searches — listar mis búsquedas guardadas. */
export const listSavedSearches = async (): Promise<SavedSearchDto[]> => {
  const res = await request<SavedSearchDto[]>("GET", "/api/v1/users/me/saved-searches");
  return res?.data ?? [];
};

/** DELETE /api/v1/users/me/saved-searches/:id — eliminar una búsqueda guardada. */
export const deleteSavedSearch = async (id: string): Promise<boolean> => {
  const res = await request<unknown>("DELETE", `/api/v1/users/me/saved-searches/${id}`);
  return res?.ok ?? false;
};

// ─── Visitas (HU-100) ────────────────────────────────────────────────

export type VisitStatus = "pending" | "confirmed" | "rescheduled" | "rejected";

export interface VisitDto {
  id: string;
  landId: string;
  tenantId: string;
  ownerId: string;
  proposedDate: string;
  proposedTime: string;
  message?: string;
  status: VisitStatus;
  responseMessage?: string;
  createdAt: string;
}

/** POST /api/v1/lands/:landId/visits — solicitar una visita a un terreno. */
export const createVisit = async (
  landId: string,
  input: { proposedDate: string; proposedTime: string; message?: string },
): Promise<VisitDto | null> => {
  const res = await request<VisitDto>("POST", `/api/v1/lands/${landId}/visits`, input);
  return res?.data ?? null;
};

/** GET /api/v1/users/me/visits — visitas donde participo (como dueño o interesado). */
export const listMyVisits = async (): Promise<VisitDto[]> => {
  const res = await request<VisitDto[]>("GET", "/api/v1/users/me/visits");
  return res?.data ?? [];
};

/** PATCH /api/v1/visits/:id — el dueño confirma, reprograma o rechaza. */
export const respondToVisit = async (
  visitId: string,
  input: {
    status: Exclude<VisitStatus, "pending">;
    responseMessage?: string;
    proposedDate?: string;
    proposedTime?: string;
  },
): Promise<VisitDto | null> => {
  const res = await request<VisitDto>("PATCH", `/api/v1/visits/${visitId}`, input);
  return res?.data ?? null;
};

// ─── Contrato en PDF (HU-101) ────────────────────────────────────────

/** GET /api/v1/contracts — contratos en los que participo. */
export const listContracts = async (): Promise<ContractDto[]> => {
  const res = await request<ContractDto[]>("GET", "/api/v1/contracts");
  return res?.data ?? [];
};

/** GET /api/v1/contracts/:id — detalle de un contrato. */
export const getContract = async (contractId: string): Promise<ContractDto> => {
  const res = await request<ContractDto>("GET", `/api/v1/contracts/${contractId}`);
  return res.data;
};

/** POST /api/v1/contracts/:id/sign — firma única: el borrador pasa a activo. */
export const signContract = async (contractId: string): Promise<ContractDto> => {
  const res = await request<ContractDto>("POST", `/api/v1/contracts/${contractId}/sign`);
  return res.data;
};

/** POST /api/v1/contracts/:id/complete — lo cierra el propietario. */
export const completeContract = async (contractId: string): Promise<ContractDto> => {
  const res = await request<ContractDto>("POST", `/api/v1/contracts/${contractId}/complete`);
  return res.data;
};

/**
 * GET /api/v1/contracts/:id/pdf — descarga el contrato. El endpoint exige
 * autenticación y devuelve binario, así que no pasa por `request` (que asume
 * JSON): se pide el blob con las mismas cabeceras y se dispara la descarga.
 */
export const downloadContractPdf = async (contractId: string): Promise<void> => {
  const headers = await buildHeaders();
  delete headers["Content-Type"];

  const res = await fetch(`${BASE_URL}/api/v1/contracts/${contractId}/pdf`, { headers });
  if (!res.ok) {
    throw new Error("No se pudo descargar el contrato");
  }

  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  try {
    const link = document.createElement("a");
    link.href = url;
    link.download = `contrato-${contractId}.pdf`;
    document.body.appendChild(link);
    link.click();
    link.remove();
  } finally {
    URL.revokeObjectURL(url);
  }
};

export const api = {
  listLands,
  getMyLands,
  getLandById,
  createRentalRequest,
  listRentalRequests,
  updateRentalRequestStatus,
  getRentalRequestById,
  createCheckoutSession,
  getPaymentsByRequest,
  getMyPayments,
  confirmPayment,
  adaptLand,
  getChats,
  createChat,
  getMessages,
  sendMessage,
  getExternalContact,
  createReport,
  getMyFavorites,
  addFavorite,
  removeFavorite,
  createReview,
  getReviewsByUser,
  getRatingByUser,
  createSavedSearch,
  listSavedSearches,
  deleteSavedSearch,
  createVisit,
  listMyVisits,
  respondToVisit,
  listContracts,
  getContract,
  signContract,
  completeContract,
  downloadContractPdf,
};

/** GET /api/v1/lands/facets — valores para los desplegables del catálogo. */
export interface LandFacets {
  provinces: string[];
  uses: string[];
}

export const getLandFacets = async (): Promise<LandFacets> => {
  const res = await request<LandFacets>("GET", "/api/v1/lands/facets");
  return res?.data ?? { provinces: [], uses: [] };
};
