import {
  BadRequestException,
  ConflictException,
  HttpException,
  HttpStatus,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { and, count, desc, eq, gt, isNull, ne } from 'drizzle-orm';
import { Db, InjectDb } from '../db/db.module';
import { otpCodes, sessions, users } from '../db/schema';
import { MailService } from '../platform/mail.service';
import { AuditService } from '../platform/notifications.service';
import { hashPassword, randomToken, sha256, sixDigitCode, slugify, verifyPassword } from '../common/util';

const OTP_TTL_MS = 10 * 60 * 1000;
const OTP_MAX_ATTEMPTS = 5;
const OTP_MAX_PER_HOUR = 5;
const SIGNUP_TOKEN_TTL_S = 60 * 60;
export const REFRESH_TTL_MS = 30 * 24 * 60 * 60 * 1000;
export const ACCESS_TTL_S = 15 * 60;

type Purpose = 'SIGNUP' | 'RESET';
interface Meta {
  ip?: string;
  userAgent?: string;
}

/**
 * Sign-up: email → one-time code (confirms the email, once) → profile + password → signed in.
 * Every later sign-in is email + password. A forgotten password is reset with a new code.
 */
@Injectable()
export class AuthService {
  private readonly otpSecret: string;
  private readonly adminEmails: Set<string>;
  private readonly logOtp: boolean;

  constructor(
    @InjectDb() private readonly db: Db,
    private readonly jwt: JwtService,
    private readonly mail: MailService,
    private readonly audit: AuditService,
    config: ConfigService,
  ) {
    this.otpSecret = config.getOrThrow('OTP_SECRET');
    this.adminEmails = new Set(
      (config.get<string>('ADMIN_EMAILS') ?? '')
        .split(',')
        .map((e) => e.trim().toLowerCase())
        .filter(Boolean),
    );
    this.logOtp = config.get('DEV_LOG_OTP') === 'true';
  }

  private normalise(email: string) {
    return email.trim().toLowerCase();
  }

  private hashCode(email: string, purpose: Purpose, code: string) {
    return sha256(`${this.otpSecret}:${purpose}:${email}:${code}`);
  }

  private async sendCode(email: string, purpose: Purpose, ip?: string) {
    const hourAgo = new Date(Date.now() - 60 * 60 * 1000);
    const [recent] = await this.db
      .select({ n: count() })
      .from(otpCodes)
      .where(and(eq(otpCodes.email, email), gt(otpCodes.createdAt, hourAgo)));
    if ((recent?.n ?? 0) >= OTP_MAX_PER_HOUR) {
      throw new HttpException('Too many codes requested. Please wait a while and try again.', HttpStatus.TOO_MANY_REQUESTS);
    }
    const code = sixDigitCode();
    await this.db.insert(otpCodes).values({
      email,
      purpose,
      codeHash: this.hashCode(email, purpose, code),
      expiresAt: new Date(Date.now() + OTP_TTL_MS),
      ip,
    });
    if (this.logOtp) console.log(`[DEV] ${purpose} code for ${email}: ${code}`);
    await this.mail.sendOtp(email, code, purpose);
  }

  private async consumeCode(email: string, purpose: Purpose, code: string) {
    const otp = await this.db.query.otpCodes.findFirst({
      where: and(
        eq(otpCodes.email, email),
        eq(otpCodes.purpose, purpose),
        isNull(otpCodes.consumedAt),
        gt(otpCodes.expiresAt, new Date()),
      ),
      orderBy: desc(otpCodes.createdAt),
    });
    if (!otp) throw new BadRequestException('Code expired. Please request a new one.');
    if (otp.attempts >= OTP_MAX_ATTEMPTS) {
      throw new BadRequestException('Too many wrong attempts. Please request a new code.');
    }
    if (otp.codeHash !== this.hashCode(email, purpose, code.trim())) {
      await this.db.update(otpCodes).set({ attempts: otp.attempts + 1 }).where(eq(otpCodes.id, otp.id));
      throw new BadRequestException('That code is not correct.');
    }
    await this.db.update(otpCodes).set({ consumedAt: new Date() }).where(eq(otpCodes.id, otp.id));
  }

  // ---------- sign-up ----------
  async signupStart(rawEmail: string, ip?: string) {
    const email = this.normalise(rawEmail);
    const existing = await this.db.query.users.findFirst({ where: eq(users.email, email) });
    if (existing?.onboardedAt) throw new ConflictException('An account with this email already exists. Please log in.');
    await this.sendCode(email, 'SIGNUP', ip);
    return { sent: true };
  }

  /** Confirms the email. Returns a short-lived token that only allows finishing the profile. */
  async signupVerify(rawEmail: string, code: string) {
    const email = this.normalise(rawEmail);
    await this.consumeCode(email, 'SIGNUP', code);
    let user = await this.db.query.users.findFirst({ where: eq(users.email, email) });
    if (user?.onboardedAt) throw new ConflictException('This account is already set up. Please log in.');
    if (!user) {
      [user] = await this.db
        .insert(users)
        .values({ email, emailVerifiedAt: new Date(), staffRole: this.adminEmails.has(email) ? 'ADMIN' : null })
        .returning();
      await this.audit.log(user.id, 'user.email_confirmed');
    } else if (!user.emailVerifiedAt) {
      await this.db.update(users).set({ emailVerifiedAt: new Date() }).where(eq(users.id, user.id));
    }
    const signupToken = await this.jwt.signAsync({ sub: user.id, typ: 'signup' }, { expiresIn: SIGNUP_TOKEN_TTL_S });
    return { signupToken, email };
  }

  async signupComplete(
    signupToken: string,
    dto: { name: string; password: string; headline?: string; city?: string; phone?: string },
    meta: Meta,
  ) {
    let userId: string;
    try {
      const payload = await this.jwt.verifyAsync<{ sub: string; typ?: string }>(signupToken);
      if (payload.typ !== 'signup') throw new Error();
      userId = payload.sub;
    } catch {
      throw new UnauthorizedException('Your sign-up link expired. Please confirm your email again.');
    }
    const user = await this.db.query.users.findFirst({ where: eq(users.id, userId) });
    if (!user || !user.emailVerifiedAt) throw new UnauthorizedException();
    if (user.onboardedAt) throw new ConflictException('This account is already set up. Please log in.');

    const name = dto.name.trim();
    await this.db
      .update(users)
      .set({
        name,
        handle: await this.uniqueHandle(name, userId),
        headline: dto.headline?.trim() || null,
        city: dto.city?.trim() || null,
        phone: dto.phone?.trim() || null,
        passwordHash: await hashPassword(dto.password),
        onboardedAt: new Date(),
        lastLoginAt: new Date(),
      })
      .where(eq(users.id, userId));
    await this.audit.log(userId, 'user.signup');
    return this.issueTokens(userId, meta);
  }

  async uniqueHandle(name: string, userId: string) {
    const base = slugify(name).slice(0, 40) || 'member';
    let handle = base;
    for (let i = 0; i < 20; i++) {
      const taken = await this.db.query.users.findFirst({
        where: and(eq(users.handle, handle), ne(users.id, userId)),
        columns: { id: true },
      });
      if (!taken) return handle;
      handle = `${base}-${Math.floor(1000 + Math.random() * 9000)}`;
    }
    return `${base}-${randomToken(4).toLowerCase()}`;
  }

  // ---------- sign-in ----------
  async login(rawEmail: string, password: string, meta: Meta) {
    const email = this.normalise(rawEmail);
    const user = await this.db.query.users.findFirst({ where: eq(users.email, email) });
    const ok = await verifyPassword(password, user?.passwordHash);
    if (!user || !ok || !user.onboardedAt) throw new UnauthorizedException('Email or password is not correct.');
    if (user.status !== 'ACTIVE') throw new UnauthorizedException('This account is suspended.');
    const patch: Partial<typeof users.$inferInsert> = { lastLoginAt: new Date() };
    if (this.adminEmails.has(email) && user.staffRole !== 'ADMIN') patch.staffRole = 'ADMIN';
    await this.db.update(users).set(patch).where(eq(users.id, user.id));
    return this.issueTokens(user.id, meta);
  }

  /** Always answers the same way, so it cannot be used to find out who has an account. */
  async forgotPassword(rawEmail: string, ip?: string) {
    const email = this.normalise(rawEmail);
    const user = await this.db.query.users.findFirst({ where: eq(users.email, email) });
    if (user?.onboardedAt && user.status === 'ACTIVE') await this.sendCode(email, 'RESET', ip);
    return { sent: true };
  }

  async resetPassword(rawEmail: string, code: string, password: string, meta: Meta) {
    const email = this.normalise(rawEmail);
    const user = await this.db.query.users.findFirst({ where: eq(users.email, email) });
    if (!user?.onboardedAt) throw new BadRequestException('Code expired. Please request a new one.');
    await this.consumeCode(email, 'RESET', code);
    await this.db.update(users).set({ passwordHash: await hashPassword(password) }).where(eq(users.id, user.id));
    // sign out every other device
    await this.db.update(sessions).set({ revokedAt: new Date() }).where(and(eq(sessions.userId, user.id), isNull(sessions.revokedAt)));
    await this.audit.log(user.id, 'user.password_reset');
    return this.issueTokens(user.id, meta);
  }

  async changePassword(userId: string, current: string, next: string) {
    const user = await this.db.query.users.findFirst({ where: eq(users.id, userId) });
    if (!user || !(await verifyPassword(current, user.passwordHash))) {
      throw new BadRequestException('Your current password is not correct.');
    }
    await this.db.update(users).set({ passwordHash: await hashPassword(next) }).where(eq(users.id, userId));
    await this.audit.log(userId, 'user.password_change');
    return { ok: true };
  }

  // ---------- sessions ----------
  async issueTokens(userId: string, meta: Meta) {
    const refreshToken = randomToken(48);
    await this.db.insert(sessions).values({
      userId,
      refreshHash: sha256(refreshToken),
      ip: meta.ip,
      userAgent: meta.userAgent?.slice(0, 300),
      expiresAt: new Date(Date.now() + REFRESH_TTL_MS),
    });
    const accessToken = await this.jwt.signAsync({ sub: userId }, { expiresIn: ACCESS_TTL_S });
    return { accessToken, refreshToken };
  }

  async refresh(refreshToken: string | undefined, meta: Meta) {
    if (!refreshToken) throw new UnauthorizedException();
    const session = await this.db.query.sessions.findFirst({
      where: and(eq(sessions.refreshHash, sha256(refreshToken)), isNull(sessions.revokedAt), gt(sessions.expiresAt, new Date())),
    });
    if (!session) throw new UnauthorizedException('Session expired');
    const user = await this.db.query.users.findFirst({ where: eq(users.id, session.userId) });
    if (!user || user.status !== 'ACTIVE' || !user.onboardedAt) throw new UnauthorizedException();
    await this.db.update(sessions).set({ revokedAt: new Date() }).where(eq(sessions.id, session.id));
    return this.issueTokens(user.id, meta);
  }

  async logout(refreshToken: string | undefined) {
    if (!refreshToken) return;
    await this.db.update(sessions).set({ revokedAt: new Date() }).where(eq(sessions.refreshHash, sha256(refreshToken)));
  }

  async logoutAll(userId: string) {
    await this.db.update(sessions).set({ revokedAt: new Date() }).where(and(eq(sessions.userId, userId), isNull(sessions.revokedAt)));
    return { ok: true };
  }
}
