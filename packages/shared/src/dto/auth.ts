import type { AppRole, EntityStatus } from "../types/domain";

export type UserStatus = Extract<EntityStatus, "active" | "blocked">;

export interface UserSummaryDto {
  id: string;
  clerkUserId: string;
  email: string;
  role: AppRole;
  status: UserStatus;
  profile: {
    fullName: string;
    phone?: string;
  };
}

export type AuthMeResponseDto = UserSummaryDto;

/**
 * Perfil público de un propietario. Solo datos no sensibles para la
 * tarjeta de confianza del detalle de terreno.
 */
export interface PublicOwnerProfileDto {
  /** Sin sesión no llegan ni el id ni el nombre. */
  id?: string;
  displayName?: string;
  verified: boolean;
  /** ISO date; null si no se conoce. */
  memberSince: string | null;
  activeLandsCount: number;
  averageRating: number;
  totalReviews: number;
}
