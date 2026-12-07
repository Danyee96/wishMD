import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { eq } from 'drizzle-orm';
import type { Request } from 'express';
import { Db, InjectDb } from '../db/db.module';
import { professionalProfiles, users } from '../db/schema';
import {
  AuthUser,
  IS_PUBLIC,
  RoleName,
  ROLES,
  STAFF_ROLES,
  StaffRoleName,
} from './auth.decorators';

export const ACCESS_COOKIE = 'wmd_at';
export const REFRESH_COOKIE = 'wmd_rt';

export function extractToken(req: Pick<Request, 'headers' | 'cookies'>): string | null {
  const header = req.headers.authorization;
  if (header?.startsWith('Bearer ')) return header.slice(7);
  return (req.cookies && req.cookies[ACCESS_COOKIE]) || null;
}

/** Loads the signed-in member for an access token, or null. Shared with the Socket.IO gateway. */
export async function userForToken(jwt: JwtService, db: Db, token: string): Promise<AuthUser | null> {
  try {
    const payload = await jwt.verifyAsync<{ sub: string; typ?: string }>(token);
    if (payload.typ) return null; // signup tokens are not access tokens
    const [row] = await db
      .select({
        id: users.id,
        email: users.email,
        name: users.name,
        handle: users.handle,
        role: users.role,
        staffRole: users.staffRole,
        city: users.city,
        status: users.status,
        onboardedAt: users.onboardedAt,
        specialtyId: professionalProfiles.specialtyId,
      })
      .from(users)
      .leftJoin(professionalProfiles, eq(professionalProfiles.userId, users.id))
      .where(eq(users.id, payload.sub))
      .limit(1);
    if (!row || row.status !== 'ACTIVE' || !row.onboardedAt) return null;
    const { status: _s, onboardedAt: _o, ...user } = row;
    return user;
  } catch {
    return null;
  }
}

/** Global guard: authenticates every request unless @Public(), then checks @Roles / @Staff. */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly jwt: JwtService,
    @InjectDb() private readonly db: Db,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const targets = [ctx.getHandler(), ctx.getClass()];
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, targets);
    const req = ctx.switchToHttp().getRequest<Request & { user?: AuthUser }>();

    const token = extractToken(req);
    if (token) {
      const user = await userForToken(this.jwt, this.db, token);
      if (user) req.user = user;
    }

    if (isPublic) return true;
    if (!req.user) throw new UnauthorizedException('Please log in');

    const roles = this.reflector.getAllAndOverride<RoleName[]>(ROLES, targets);
    const staff = this.reflector.getAllAndOverride<StaffRoleName[]>(STAFF_ROLES, targets);
    if (req.user.staffRole === 'ADMIN') return true;

    if (staff?.length && !(req.user.staffRole && staff.includes(req.user.staffRole))) {
      throw new ForbiddenException('Staff access only');
    }
    if (roles?.length && !roles.includes(req.user.role)) {
      throw new ForbiddenException('This is for verified healthcare professionals');
    }
    return true;
  }
}
