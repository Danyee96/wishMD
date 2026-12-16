import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import nodemailer, { Transporter } from 'nodemailer';

/**
 * Sends transactional email over SMTP (Resend, Amazon SES, Brevo, Hostinger mail all offer SMTP).
 * Without SMTP_HOST the message is printed to the log instead, for local development.
 */
@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private transporter: Transporter | null = null;
  private readonly from: string;
  private readonly production: boolean;

  constructor(config: ConfigService) {
    this.production = config.get('NODE_ENV') === 'production';
    this.from = config.get('MAIL_FROM') ?? 'WishMD <no-reply@wishmd.pk>';
    const host = config.get<string>('SMTP_HOST');
    if (host) {
      this.transporter = nodemailer.createTransport({
        host,
        port: Number(config.get('SMTP_PORT') ?? 587),
        secure: config.get('SMTP_SECURE') === 'true',
        auth: { user: config.get('SMTP_USER'), pass: config.get('SMTP_PASS') },
      });
    }
  }

  async send(to: string, subject: string, text: string, html?: string) {
    if (!this.transporter) {
      if (this.production) {
        throw new ServiceUnavailableException('Email delivery is unavailable.');
      }
      this.logger.warn(`[mail disabled] to=${to} subject="${subject}"\n${text}`);
      return;
    }
    await this.transporter.sendMail({ from: this.from, to, subject, text, html: html ?? text });
  }

  /** purpose SIGNUP confirms a new email; RESET lets a member choose a new password. */
  async sendOtp(to: string, code: string, purpose: 'SIGNUP' | 'RESET' = 'SIGNUP') {
    const what = purpose === 'SIGNUP' ? 'confirm your email' : 'reset your password';
    const subject = `${code} is your WishMD code`;
    const text = `Use ${code} to ${what} on WishMD. It expires in 10 minutes.\n\nIf this wasn't you, you can ignore this email.`;
    const html = `
      <div style="font-family:-apple-system,Segoe UI,Inter,Arial,sans-serif;max-width:480px;margin:auto;padding:32px;color:#0B1A4A">
        <div style="font-family:Georgia,serif;font-size:28px;margin-bottom:24px"><i>Wish</i><span style="color:#1E3FD0">MD</span></div>
        <p style="font-size:16px">Use this code to ${what}:</p>
        <p style="font-size:36px;letter-spacing:8px;font-weight:700;color:#1E3FD0;margin:8px 0 16px">${code}</p>
        <p style="font-size:14px;color:#4A5068">It expires in 10 minutes. If this wasn't you, ignore this email.</p>
      </div>`;
    await this.send(to, subject, text, html);
  }
}
