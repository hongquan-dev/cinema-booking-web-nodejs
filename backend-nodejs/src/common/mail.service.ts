import { Injectable } from '@nestjs/common';
import * as nodemailer from 'nodemailer';
import { appConfig } from '../config';

/**
 * Port of JavaMailSender (spring.mail.* with STARTTLS, 5s timeouts).
 * With the placeholder credentials in .env sending fails at runtime (same as the Java app).
 */
@Injectable()
export class MailService {
  private transporter?: nodemailer.Transporter;

  private get t() {
    if (!this.transporter) {
      this.transporter = nodemailer.createTransport({
        host: appConfig.mail.host,
        port: appConfig.mail.port,
        secure: false,
        requireTLS: true, // starttls.required=true
        auth: appConfig.mail.username ? { user: appConfig.mail.username, pass: appConfig.mail.password } : undefined,
        connectionTimeout: 5000,
        greetingTimeout: 5000,
        socketTimeout: 5000,
      });
    }
    return this.transporter;
  }

  /** MimeMessageHelper(message, true, "UTF-8") + setTo/setSubject/setText(html, true) + mailSender.send */
  async sendHtml(to: string, subject: string, html: string, from?: string): Promise<void> {
    await this.t.sendMail({ from: from ?? appConfig.mail.username, to, subject, html });
  }
}
