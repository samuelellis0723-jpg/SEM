import { Link } from 'react-router-dom';
import { LogoSem } from '../../componentes/ui/LogoSem.jsx';
import { SelloHanko } from '../../componentes/ui/SelloHanko.jsx';
import { SelectorIdioma } from '../../componentes/ui/SelectorIdioma.jsx';
import { TarjetaWashi } from '../../componentes/ui/TarjetaWashi.jsx';
import { useI18n } from '../../contextos/I18nContexto.jsx';

export function PoliticaPrivacidadPagina() {
  const { idioma } = useI18n();
  const es = idioma !== 'en';

  return (
    <div className="min-h-[100dvh] bg-paper text-ink">
      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex max-w-4xl items-center justify-between px-6 py-4">
          <Link to="/" aria-label="SEM" className="inline-flex items-center">
            <LogoSem className="h-7 w-auto object-contain" />
          </Link>
          <SelectorIdioma />
        </div>
      </header>

      <main className="mx-auto max-w-3xl space-y-6 px-6 py-10">
        <TarjetaWashi className="space-y-5">
          <SelloHanko tono="acento">Ley N.° 8968 · Costa Rica</SelloHanko>
          <h1 className="sem-serif text-3xl text-ink">
            {es ? 'Política de Privacidad y Protección de Datos' : 'Privacy & Data Protection Policy'}
          </h1>
          <p className="text-xs text-muted">
            {es ? 'Versión 1.0 · Plataforma SEM' : 'Version 1.0 · SEM Platform'}
          </p>

          <section className="space-y-2 text-sm leading-relaxed text-ink">
            <h2 className="font-semibold">
              {es ? '1. Datos personales que recopilamos' : '1. Personal Data We Collect'}
            </h2>
            <p className="text-muted">
              {es
                ? 'SEM recopila datos de identificación (nombre completo, correo electrónico, cédula y teléfono), datos biomecánicos y de entrenamiento (antropometría, pruebas físicas, métricas InBody, asistencia y series registradas) y fotografías de progreso opcionales. Las notas privadas del entrenador están estrictamente aisladas y nunca se comparten con terceros ni con modelos de IA.'
                : 'SEM collects identification data (full name, email, national ID, phone), biomechanical and training data (anthropometry, physical tests, InBody metrics, attendance, workout logs), and optional progress photos. Private trainer notes are strictly isolated and never shared with third parties or AI models.'}
            </p>
          </section>

          <section className="space-y-2 text-sm leading-relaxed text-ink">
            <h2 className="font-semibold">
              {es ? '2. Finalidad del tratamiento' : '2. Purpose of Processing'}
            </h2>
            <p className="text-muted">
              {es
                ? 'Los datos se utilizan exclusivamente para gestionar tu membresía en el gimnasio o entrenador asignado, elaborar y aprobar planes de entrenamiento personalizados, llevar control de asistencia mediante QR rotativo y brindar soporte en piso en tiempo real.'
                : 'Data is used solely to manage your gym or trainer membership, build and approve personalized training plans, verify attendance via rotating QR codes, and deliver live floor coaching.'}
            </p>
          </section>

          <section className="space-y-2 text-sm leading-relaxed text-ink">
            <h2 className="font-semibold">
              {es
                ? '3. Terceros, proveedores de IA y APIs externas'
                : '3. Third Parties, AI Providers & External APIs'}
            </h2>
            <ul className="list-disc space-y-1 pl-5 text-muted">
              <li>
                <strong>Anthropic (Claude):</strong>{' '}
                {es
                  ? 'procesa únicamente parámetros biomecánicos anonimizados. Antes de cualquier envío, SEM elimina automáticamente PII (nombre, cédula, correo, teléfono, dirección), fotos de progreso, notas privadas del entrenador y comprobantes de pago.'
                  : 'processes only anonymized biomechanical parameters. SEM automatically strips PII, progress photos, private trainer notes, and payment records prior to every request.'}
              </li>
              <li>
                <strong>Supabase (PostgreSQL y Storage):</strong>{' '}
                {es
                  ? 'almacenamiento seguro con aislamiento multi-tenant por Row-Level Security (RLS) y URLs firmadas temporales (60–300 s) para archivos privados.'
                  : 'secure storage with multi-tenant Row-Level Security (RLS) and short-lived signed URLs (60–300s) for private files.'}
              </li>
              <li>
                <strong>Resend:</strong>{' '}
                {es
                  ? 'envío de correos transaccionales (activación, recuperación de contraseña y confirmación de baja).'
                  : 'transactional email delivery (account activation, password reset, deletion confirmation).'}
              </li>
              <li>
                <strong>BCCR y APIs científicas (PubMed, Europe PMC, OpenAlex, Semantic Scholar):</strong>{' '}
                {es
                  ? 'se consultan únicamente para tipo de cambio público y evidencia científica general; nunca reciben datos personales de usuarios.'
                  : 'queried exclusively for public exchange rates and scientific literature; they never receive user personal data.'}
              </li>
            </ul>
          </section>

          <section className="space-y-2 text-sm leading-relaxed text-ink">
            <h2 className="font-semibold">
              {es ? '4. Protección y conservación de datos' : '4. Security & Retention'}
            </h2>
            <p className="text-muted">
              {es
                ? 'Las contraseñas se almacenan con bcrypt, las sesiones usan cookies HttpOnly y las fotografías pasan por eliminación automática de metadatos EXIF/GPS. Los datos se conservan mientras tu cuenta esté activa. Al solicitar la baja desde tu perfil, tus datos personales se anonimizan de inmediato y solo se conservan los registros contables de pagos durante el plazo legal tributario vigente en Costa Rica.'
                : 'Passwords are hashed with bcrypt, sessions use HttpOnly cookies, and photos undergo automatic EXIF/GPS stripping. Upon account deletion from your profile, personal data is immediately anonymized while only statutory accounting payment records are retained as required by Costa Rican tax law.'}
            </p>
          </section>

          <div className="flex flex-wrap gap-4 border-t border-line pt-4 text-xs">
            <Link to="/terminos" className="font-semibold text-ink underline">
              {es ? 'Ver Términos y Condiciones' : 'View Terms & Conditions'}
            </Link>
            <Link to="/login" className="text-muted underline hover:text-ink">
              {es ? 'Volver al inicio de sesión' : 'Back to login'}
            </Link>
          </div>
        </TarjetaWashi>
      </main>
    </div>
  );
}
