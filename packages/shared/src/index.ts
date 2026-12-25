export type {
  ApiErrorCode,
  ApiErrorDetail,
  ApiFailure,
  ApiMeta,
  ApiResponse,
  ApiSuccess,
  PaginationMeta,
  SortOrder,
} from "./types/api";

export type {
  AppRole,
  AuditableEntity,
  AuditAction,
  BusinessCurrency,
  EntityStatus,
  PermissionAction,
  Resource,
} from "./types/domain";

export type {
  AuthMeResponseDto,
  PublicOwnerProfileDto,
  UserStatus,
  UserSummaryDto,
} from "./dto/auth";

export type {
  CreateLandDto,
  LandDto,
  LandFilterDto,
  LandOperation,
  LandSortField,
  LandStatus,
  LandUse,
  UpdateLandDto,
  UpdateLandStatusDto,
} from "./dto/lands";

export type {
  CreateRentalRequestDto,
  RentalRequestDto,
  RentalRequestStatus,
  UpdateRentalRequestStatusDto,
  DealOperation,
} from "./dto/rental-requests";

export type {
  ContractDto,
  ContractStatus,
  CreateContractDto,
  UpdateContractStatusDto,
} from "./dto/contracts";

export type {
  CreateCheckoutSessionDto,
  CreateRefundDto,
  PaymentDto,
  PaymentListFilterDto,
  PaymentStatus,
  ReceiptDto,
  RefundDto,
  StripeWebhookEventDto,
  ReconciliationDiscrepancyType,
  ReconciliationDiscrepancyDto,
  ReconciliationCurrencyTotalsDto,
  ReconciliationReportDto,
} from "./dto/payments";

export type {
  ChatDto,
  ChatMessageDto,
  ChatParticipantRole,
  ChatStatus,
  CreateChatDto,
  CreateChatMessageDto,
  ExternalContactDto,
} from "./dto/chat";

export type {
  AuditEventDto,
  AuditEventFilterDto,
} from "./dto/audit";

export type {
  BackupCollectionInfoDto,
  BackupListDto,
  BackupRecordDto,
  BackupStatus,
  BackupVerifyCollectionDto,
  BackupVerifyStatus,
} from "./dto/backups";

// Datos territoriales de Panamá (única fuente para desplegables y validación)
export * from "./data/panama";
export * from "./data/panama-centers";
export * from "./data/dates";

// Schemas (Zod)
export * from "./schemas";
export type { z } from "zod";
