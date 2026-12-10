import nodemailer, { type SendMailOptions } from 'nodemailer';
import type { ChannelJob, ProviderResponse } from '@notification-system/shared';
import { env } from '../config/env.js';

type MailSender = (
  options: SendMailOptions,
) => Promise<{ messageId: string }>;

let cachedSender: MailSender | null = null;

function getMailSender(): MailSender {
  if (cachedSender) {
    return cachedSender;
  }

  if (env.emailMode === 'smtp') {
    if (!env.smtpHost) {
      throw new Error('SMTP_HOST is required when EMAIL_MODE=smtp');
    }

    const smtpTransporter = nodemailer.createTransport({
      host: env.smtpHost,
      port: env.smtpPort,
      secure: env.smtpPort === 465,
      auth: env.smtpUser
        ? { user: env.smtpUser, pass: env.smtpPass }
        : undefined,
    });

    cachedSender = (options) => smtpTransporter.sendMail(options);
    return cachedSender;
  }

  const mockTransporter = nodemailer.createTransport({ jsonTransport: true });
  cachedSender = (options) => mockTransporter.sendMail(options);
  return cachedSender;
}

export async function sendEmail(job: ChannelJob): Promise<ProviderResponse> {
  const sender = getMailSender();
  const info = await sender({
    from: env.smtpFrom,
    to: job.recipient,
    subject: job.title,
    text: job.body,
  });

  console.log(
    `[Email Provider (${env.emailMode})] Sent to=${job.recipient} subject="${job.title}" messageId=${info.messageId}`,
  );

  return {
    provider: 'nodemailer',
    mode: env.emailMode,
    messageId: info.messageId,
  };
}