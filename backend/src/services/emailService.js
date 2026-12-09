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

  async function sendPasswordResetEmail({ to, fullName, resetUrl, expiresMinutes = 30, locale = 'es' }) {
    if (!to) {
      return { id: null, mocked: true, skipped: true, reason: 'no_recipient_email' };
    }
    const isEn = locale === 'en';
    const subject = isEn
      ? 'Reset your SEM password'
      : 'Restablece tu contraseña en SEM';
    const text = isEn
      ? `Hello ${fullName || ''}, use this link to reset your SEM password (valid for ${expiresMinutes} minutes): ${resetUrl}`
      : `Hola ${fullName || ''}, usa este enlace para restablecer tu contraseña en SEM (válido por ${expiresMinutes} minutos): ${resetUrl}`;
    return sendEmail({
      to,
      subject,
      text,
      html: `<p>${text}</p>`,
      metadata: { type: 'password_reset', expiresMinutes },
    });
  }

  async function sendAccountDeletionEmail({ to, fullName, legalRetentionNote, locale = 'es' }) {
    if (!to) {
      return { id: null, mocked: true, skipped: true, reason: 'no_recipient_email' };
    }
    const isEn = locale === 'en';
    const subject = isEn
      ? 'Confirmation of account deletion and data anonymization — SEM'
      : 'Confirmación de baja de cuenta y anonimización de datos — SEM';
    const text = isEn
      ? `Hello ${fullName || ''}, your SEM account has been closed and your personal data anonymized in accordance with Costa Rica Law 8968. ${legalRetentionNote}`
      : `Hola ${fullName || ''}, tu cuenta en SEM fue dada de baja y tus datos personales fueron anonimizados conforme a la Ley N.° 8968. ${legalRetentionNote}`;
    return sendEmail({
      to,
      subject,
      text,
      html: `<p>${text}</p>`,
      metadata: { type: 'account_deletion' },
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
    sendPasswordResetEmail,
    sendAccountDeletionEmail,
    getMockOutbox,
    clearMockOutbox,
  };
}

const defaultEmailService = createEmailService();

module.exports = {
  createEmailService,
  defaultEmailService,
};
