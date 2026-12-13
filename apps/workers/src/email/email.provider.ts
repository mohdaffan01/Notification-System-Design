import nodemailer, { type SendMailOptions } from 'nodemailer';
import type { ChannelJob, ProviderResponse } from '@notification-system/shared';
import { env } from '../config/env.js';

// Function signature for sending an email and returning its message ID
type MailSender = (
  options: SendMailOptions,
) => Promise<{ messageId: string }>;

// Cache the sender instance so we reuse the same transporter across all email jobs
let cachedSender: MailSender | null = null;

// Build and cache a Nodemailer sender for either real SMTP or local mock mode
function getMailSender(): MailSender {
  if (cachedSender) {
    return cachedSender;
  }

  if (env.emailMode === 'smtp') {//not run this block , jump to mockTransporter, this is 
    if (!env.smtpHost) {
      throw new Error('SMTP_HOST is required when EMAIL_MODE=smtp');
    }

    // Port 465 uses implicit TLS (secure: true); ports like 587 use STARTTLS instead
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

  // In mock mode, jsonTransport simulates sending locally without connecting to an SMTP server
  const mockTransporter = nodemailer.createTransport({ jsonTransport: true });
  cachedSender = (options) => mockTransporter.sendMail(options);
  return cachedSender;
}

/** Send an email notification for the given channel job and return provider delivery metadata. */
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

  // Return standardized metadata so the worker runner can save it in MongoDB and history logs
  return {
    provider: 'nodemailer',
    mode: env.emailMode,
    messageId: info.messageId,
  };
}