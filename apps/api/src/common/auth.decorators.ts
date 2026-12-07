import { createParamDecorator, ExecutionContext, SetMetadata } from '@nestjs/common';

export type RoleName = 'MEMBER' | 'DOCTOR' | 'HCP' | 'STUDENT';
export type StaffRoleName = 'ADMIN' | 'VERIFIER' | 'MODERATOR';

export interface AuthUser {
  id: string;
  email: string;
  name: string | null;
  handle: string | null;
  role: RoleName;
  staffRole: StaffRoleName | null;
  city: string | null;
  /** The verified specialty of an HCP; null for everyone else. */
  specialtyId: string | null;
}

export const IS_PUBLIC = 'isPublic';
export const ROLES = 'roles';
export const STAFF_ROLES = 'staffRoles';

/** Route needs no login. If a valid token is present, req.user is still filled. */
export const Public = () => SetMetadata(IS_PUBLIC, true);

/** Route is limited to these platform roles (staff ADMIN always passes). */
export const Roles = (...roles: RoleName[]) => SetMetadata(ROLES, roles);

/** Verified healthcare professionals (doctors, dentists, nurses and other licensed HCPs). */
export const VerifiedHcp = () => Roles('DOCTOR', 'HCP');

/** Route is limited to these staff roles (ADMIN always passes). */
export const Staff = (...roles: StaffRoleName[]) => SetMetadata(STAFF_ROLES, roles);

export const CurrentUser = createParamDecorator((_: unknown, ctx: ExecutionContext): AuthUser => {
  return ctx.switchToHttp().getRequest().user;
});

/** Can see HCP-only content, use feed filters and post to an HCP audience. Students cannot. */
export const isHcp = (u?: Pick<AuthUser, 'role'> | null) => !!u && (u.role === 'DOCTOR' || u.role === 'HCP');
export const isVerified = (u?: Pick<AuthUser, 'role'> | null) => !!u && u.role !== 'MEMBER';
