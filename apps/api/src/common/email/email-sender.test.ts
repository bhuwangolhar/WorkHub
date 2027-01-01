import { describe, expect, it } from 'vitest';
import { buildCapturingLogger } from '../../test/helpers';
import { createSmtpEmailSender, noEmailSender } from './email-sender';

const message = { to: 'private.person@example.com', subject: 's', text: 'secret-link' };

describe('email senders', () => {
  it('reports nothing sent when no server is configured', async () => {
    await expect(noEmailSender.send(message)).resolves.toBe(false);
  });

  it('reports a failure without throwing or logging the address', async () => {
    const { logger, lines } = buildCapturingLogger();
    // Port 1 refuses the connection.
    const sender = createSmtpEmailSender({ url: 'smtp://127.0.0.1:1', from: 'a@b.test', logger });

    await expect(sender.send(message)).resolves.toBe(false);
    const output = lines.join('');
    expect(output).toContain('Email could not be sent');
    expect(output).not.toContain('private.person');
    expect(output).not.toContain('secret-link');
  });
});
