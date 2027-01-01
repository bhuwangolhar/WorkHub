import { createTransport } from 'nodemailer';
import type { Logger } from 'pino';

export interface Email {
  to: string;
  subject: string;
  text: string;
}

/** The port for outgoing mail. Returns whether the message was handed over. */
export interface EmailSender {
  send: (email: Email) => Promise<boolean>;
}

/** Used when no server is configured, as on the free host, which blocks SMTP. */
export const noEmailSender: EmailSender = { send: () => Promise.resolve(false) };

export function createSmtpEmailSender(options: {
  url: string;
  from: string;
  logger: Logger;
}): EmailSender {
  const transport = createTransport({
    url: options.url,
    // Short, because a request waits for the result.
    connectionTimeout: 3_000,
    greetingTimeout: 3_000,
    socketTimeout: 5_000,
  });

  return {
    async send(email) {
      try {
        await transport.sendMail({ from: options.from, ...email });
        return true;
      } catch (err) {
        // Only the code: SMTP error messages can contain the recipient's address.
        const code = (err as { code?: unknown }).code;
        options.logger.warn({ code }, 'Email could not be sent');
        return false;
      }
    },
  };
}
