import { Body, Controller, Get, HttpCode, Post, Req, Res } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Throttle } from '@nestjs/throttler';
import { IsEmail, IsOptional, IsString, Length, Matches, MaxLength } from 'class-validator';
import type { CookieOptions, Request, Response } from 'express';
import { AuthUser, CurrentUser, Public } from '../common/auth.decorators';
import { ACCESS_COOKIE, REFRESH_COOKIE } from '../common/auth.guard';
import { PASSWORD_RULE } from '../common/util';
import { ProfilesService } from '../users/users.service';
import { ACCESS_TTL_S, AuthService, REFRESH_TTL_MS } from './auth.service';

const PASSWORD_MSG = 'Password needs at least 8 characters, with a letter and a number';

class EmailDto {
  @IsEmail() email: string;
}
class CodeDto {
  @IsEmail() email: string;
  @IsString() @Length(6, 6) code: string;
}
class CompleteDto {
  @IsString() signupToken: string;
  @IsString() @Length(2, 80) name: string;
  @IsString() @Matches(PASSWORD_RULE, { message: PASSWORD_MSG }) password: string;
  @IsOptional() @IsString() @MaxLength(120) headline?: string;
  @IsOptional() @IsString() @MaxLength(60) city?: string;
  @IsOptional() @IsString() @Matches(/^[+0-9 -]{0,20}$/) phone?: string;
}
class LoginDto {
  @IsEmail() email: string;
  @IsString() @Length(1, 128) password: string;
}
class ResetDto {
  @IsEmail() email: string;
  @IsString() @Length(6, 6) code: string;
  @IsString() @Matches(PASSWORD_RULE, { message: PASSWORD_MSG }) password: string;
}
class ChangePasswordDto {
  @IsString() @Length(1, 128) currentPassword: string;
  @IsString() @Matches(PASSWORD_RULE, { message: PASSWORD_MSG }) newPassword: string;
}

@Controller('auth')
export class AuthController {
  private readonly cookieBase: CookieOptions;

  constructor(
    private readonly auth: AuthService,
    private readonly profiles: ProfilesService,
    config: ConfigService,
  ) {
    this.cookieBase = {
      httpOnly: true,
      sameSite: 'lax',
      secure: config.get('COOKIE_SECURE') === 'true',
      domain: config.get('COOKIE_DOMAIN') || undefined,
    };
  }

  /** Web gets httpOnly cookies; mobile apps read the tokens from the body. */
  private setCookies(res: Response, tokens: { accessToken: string; refreshToken: string }) {
    res.cookie(ACCESS_COOKIE, tokens.accessToken, { ...this.cookieBase, path: '/', maxAge: ACCESS_TTL_S * 1000 });
    res.cookie(REFRESH_COOKIE, tokens.refreshToken, { ...this.cookieBase, path: '/', maxAge: REFRESH_TTL_MS });
    return tokens;
  }

  private meta(req: Request) {
    return { ip: req.ip, userAgent: req.headers['user-agent'] };
  }

  // sign-up
  @Public()
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post('signup/start')
  @HttpCode(200)
  signupStart(@Body() dto: EmailDto, @Req() req: Request) {
    return this.auth.signupStart(dto.email, req.ip);
  }

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('signup/verify')
  @HttpCode(200)
  signupVerify(@Body() dto: CodeDto) {
    return this.auth.signupVerify(dto.email, dto.code);
  }

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('signup/complete')
  @HttpCode(200)
  async signupComplete(@Body() dto: CompleteDto, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const { signupToken, ...profile } = dto;
    return this.setCookies(res, await this.auth.signupComplete(signupToken, profile, this.meta(req)));
  }

  // sign-in
  @Public()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('login')
  @HttpCode(200)
  async login(@Body() dto: LoginDto, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    return this.setCookies(res, await this.auth.login(dto.email, dto.password, this.meta(req)));
  }

  @Public()
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post('password/forgot')
  @HttpCode(200)
  forgot(@Body() dto: EmailDto, @Req() req: Request) {
    return this.auth.forgotPassword(dto.email, req.ip);
  }

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('password/reset')
  @HttpCode(200)
  async reset(@Body() dto: ResetDto, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    return this.setCookies(res, await this.auth.resetPassword(dto.email, dto.code, dto.password, this.meta(req)));
  }

  @Post('password/change')
  @HttpCode(200)
  change(@CurrentUser() user: AuthUser, @Body() dto: ChangePasswordDto) {
    return this.auth.changePassword(user.id, dto.currentPassword, dto.newPassword);
  }

  // sessions
  @Public()
  @Post('refresh')
  @HttpCode(200)
  async refresh(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const token = req.cookies?.[REFRESH_COOKIE] ?? (req.body as { refreshToken?: string })?.refreshToken;
    return this.setCookies(res, await this.auth.refresh(token, this.meta(req)));
  }

  @Public()
  @Post('logout')
  @HttpCode(200)
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    await this.auth.logout(req.cookies?.[REFRESH_COOKIE]);
    res.clearCookie(ACCESS_COOKIE, { ...this.cookieBase, path: '/' });
    res.clearCookie(REFRESH_COOKIE, { ...this.cookieBase, path: '/' });
    return { ok: true };
  }

  @Post('logout-all')
  @HttpCode(200)
  logoutAll(@CurrentUser() user: AuthUser) {
    return this.auth.logoutAll(user.id);
  }

  @Get('me')
  me(@CurrentUser() user: AuthUser) {
    return this.profiles.me(user.id);
  }
}
