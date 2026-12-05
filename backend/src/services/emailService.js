const crypto = require('crypto');
const { Resend } = require('resend');
const { env } = require('../config/env');

function createEmailService({ config = env, resendClient = null } = {}) {
  const mockOutbox = [];
  let cachedResend = resendClient;

  function getResendClient() {
    if (cachedResend) return cachedResend;
    if (!config.RESEND_API_KEY) {
      return null;
    }
    cachedResend = new Resend(config.RESEND_API_KEY);
    return cachedResend;
  }

  async function sendEmail({ to, subject, html, text, metadata = {} }) {
    const from = config.RESEND_FROM_EMAIL || 'no-reply@sem.fit';

    if (config.MOCK_EMAIL_MODE || !config.RESEND_API_KEY) {
      const record = {
        id: `mock_email_${crypto.randomUUID()}`,
        mocked: true,
        from,
        to,
        subject,
        text: text || '',
        html: html || '',
        metadata,
        sentAt: new Date().toISOString(),
      };
      mockOutbox.push(record);
      return {
        id: record.id,
        mocked: true,
        to,
        subject,
      };
    }

    const client = getResendClient();
    const response = await client.emails.send({
      from,
      to,
      subject,
      html,
      text,
    });

    return {
      id: response?.data?.id || `resend_${crypto.randomUUID()}`,
      mocked: false,
      to,
      subject,
    };
  }

  async function sendPwaInviteEmail({ to, fullName, tenantName, activationUrl, expiresAt, locale = 'es' }) {
    if (!to) {
      return { id: null, mocked: true, skipped: true, reason: 'no_recipient_email' };
    }

    const isEn = locale === 'en';
    const subject = isEn
      ? `Your SEM PWA access for ${tenantName}`
      : `Tu acceso a la PWA de ${tenantName} — SEM`;

    const text = isEn
      ? `Hello ${fullName || ''}, activate your SEM PWA account for ${tenantName} here (valid for 48 hours): ${activationUrl}`
      : `Hola ${fullName || ''}, activa tu cuenta en la PWA de ${tenantName} (válido por 48 horas): ${activationUrl}`;

    const html = `<p>${text}</p><p>Expira: ${expiresAt}</p>`;

    return sendEmail({
      to,
      subject,
      text,
      html,
      metadata: { type: 'pwa_invite', tenantName, activationUrl, expiresAt },
    });
  }

  async function sendTenantStatusEmail({ to, tenantName, status, reason }) {
    if (!to) {
      return { id: null, mocked: true, skipped: true, reason: 'no_recipient_email' };
    }
    const subject =
      status === 'suspended'
        ? `Aviso de suspensión temporal — ${tenantName} (SEM)`
        : `Actualización de estado — ${tenantName} (SEM)`;
    const text =
      status === 'suspended'
        ? `El espacio ${tenantName} fue suspendido temporalmente. Todos tus historiales se conservan intactos. Motivo: ${reason || 'Administrativo'}.`
        : `El espacio ${tenantName} ahora se encuentra en estado: ${status}.`;

    return sendEmail({
      to,
      subject,
      text,
      html: `<p>${text}</p>`,
      metadata: { type: 'tenant_status', tenantName, status },
    });
  }

  function getMockOutbox() {
    return [...mockOutbox];
  }

  function clearMockOutbox() {
    mockOutbox.length = 0;
  }

  return {
    sendEmail,
    sendPwaInviteEmail,
    sendTenantStatusEmail,
    getMockOutbox,
    clearMockOutbox,
  };
}

const defaultEmailService = createEmailService();

module.exports = {
  createEmailService,
  defaultEmailService,
};
