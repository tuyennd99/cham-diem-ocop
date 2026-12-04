import type {
  OrganizationUnitSummary,
  StaffPermission,
  StaffRoleSummary,
  UserKind,
} from '@ocop/shared';

export interface SessionUser {
  id: string;
  email: string;
  fullName: string;
  phone: string | null;
  kind: UserKind;
  roles: StaffRoleSummary[];
  verified: boolean;
  staffPermissions: StaffPermission[];
  organizationUnitId: string | null;
  organizationUnit: OrganizationUnitSummary | null;
}

export interface SeedAccount {
  email: string;
  fullName: string;
  kind: UserKind;
  roles: StaffRoleSummary[];
  staffPermissions: StaffPermission[];
}

export type User = SessionUser;

export interface Session {
  accessToken: string;
  user: SessionUser;
}

export interface LoginResponse {
  accessToken: string;
  user: SessionUser;
}

export interface LoginInput {
  email: string;
  password: string;
}
export interface RegisterInput extends LoginInput {
  fullName: string;
  phone?: string;
}
export interface VerifyOtpInput {
  registrationToken: string;
  code: string;
}
export interface LegacyVerifyOtpInput {
  email: string;
  code: string;
}
export interface ResetPasswordInput extends LegacyVerifyOtpInput {
  newPassword: string;
}
export interface RegistrationTokenInput {
  registrationToken: string;
}
export interface OtpTiming {
  otpExpiresAt: string;
  resendAvailableAt: string;
}
export interface RegistrationResponse extends RegistrationTokenInput, OtpTiming {
  email: string;
  expiresAt: string;
}
export interface LegacyPendingRegistrationResponse {
  email: string;
  legacyPending: true;
  message: string;
}
export interface DirectRegistrationResponse {
  email: string;
  registered: true;
  message: string;
}
export type RegisterResponse =
  RegistrationResponse | LegacyPendingRegistrationResponse | DirectRegistrationResponse;
export type GoogleRegisterResponse = RegistrationResponse | DirectRegistrationResponse;
export interface RegistrationStatus extends OtpTiming {
  mode: 'register' | 'google-link';
  email: string;
  expiresAt: string;
}
export interface PendingRegistration extends RegistrationResponse {
  mode: RegistrationStatus['mode'];
}
export interface GoogleInput {
  challengeToken: string;
  credential: string;
  intent: 'login' | 'register';
}
export interface GoogleRegisterInput extends RegistrationTokenInput {
  fullName: string;
  phone?: string;
}
export interface GoogleSessionResult extends LoginResponse {
  kind: 'session';
  expiresIn: number;
}
export interface GoogleProfileResult extends RegistrationTokenInput {
  kind: 'profile';
  email: string;
  suggestedName: string | null;
}
export type GoogleResult =
  GoogleSessionResult | GoogleProfileResult | (RegistrationResponse & { kind: 'link_otp' });
export interface ChangePasswordInput {
  currentPassword: string;
  newPassword: string;
}
export interface UpdateProfileInput {
  fullName: string;
  phone?: string | null;
}
export interface MessageResponse {
  message: string;
}
