import { Link } from 'react-router-dom';
import { LogoSem } from '../../componentes/ui/LogoSem.jsx';
import { SelloHanko } from '../../componentes/ui/SelloHanko.jsx';
import { SelectorIdioma } from '../../componentes/ui/SelectorIdioma.jsx';
import { TarjetaWashi } from '../../componentes/ui/TarjetaWashi.jsx';
import { useI18n } from '../../contextos/I18nContexto.jsx';

export function TerminosCondicionesPagina() {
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
          <SelloHanko tono="acento">{es ? 'Términos de Uso' : 'Terms of Service'}</SelloHanko>
          <h1 className="sem-serif text-3xl text-ink">
            {es ? 'Términos y Condiciones de SEM' : 'SEM Terms & Conditions'}
          </h1>
          <p className="text-xs text-muted">
            {es ? 'Versión 1.0 · Vigente en Costa Rica' : 'Version 1.0 · Effective in Costa Rica'}
          </p>

          <section className="space-y-2 text-sm leading-relaxed text-ink">
            <h2 className="font-semibold">
              {es ? '1. Uso aceptable de la plataforma y agentes de IA' : '1. Acceptable Use of Platform & AI Agents'}
            </h2>
            <p className="text-muted">
              {es
                ? 'Los agentes de inteligencia artificial de SEM (prescripción asistida, copiloto, readaptación, extracción InBody, RAG científico y analítica) son herramientas de apoyo técnico para entrenadores y administradores. Queda prohibido introducir datos sensibles de terceros sin autorización, intentar evadir controles de acceso o utilizar los agentes para emitir diagnósticos médicos.'
                : 'SEM AI agents (assisted prescription, copilot, readaptation, InBody extraction, scientific RAG, and analytics) are technical support tools for trainers and gym admins. Submitting unauthorized third-party data, bypassing access controls, or using AI outputs as medical diagnoses is strictly prohibited.'}
            </p>
          </section>

          <section className="space-y-2 text-sm leading-relaxed text-ink">
            <h2 className="font-semibold">
              {es ? '2. Límites de responsabilidad de la IA y autoridad humana' : '2. AI Liability Limits & Human Authority'}
            </h2>
            <p className="text-muted">
              {es
                ? 'Toda rutina o recomendación generada por IA nace en estado de propuesta y requiere revisión y aprobación humana explícita del entrenador titular antes de mostrarse al cliente. SEM no sustituye la evaluación médica, fisioterapéutica ni nutricional profesional. El entrenador conserva en todo momento la autoridad final sobre la prescripción física.'
                : 'Every AI-generated routine or suggestion starts as a proposal requiring explicit human approval by the assigned trainer before reaching the client. SEM does not replace medical, physiotherapy, or clinical nutrition advice. The trainer retains final authority over physical prescription at all times.'}
            </p>
          </section>

          <section className="space-y-2 text-sm leading-relaxed text-ink">
            <h2 className="font-semibold">
              {es ? '3. Cuenta, seguridad y baja voluntaria' : '3. Account, Security & Voluntary Deletion'}
            </h2>
            <p className="text-muted">
              {es
                ? 'El acceso a SEM es personal e intransferible. Puedes solicitar la baja y anonimización de tu cuenta en cualquier momento desde tu perfil confirmando tu contraseña, conforme a la Ley N.° 8968.'
                : 'Access to SEM is personal and non-transferable. You may request account deletion and anonymization at any time from your profile by confirming your password, in compliance with Costa Rica Law 8968.'}
            </p>
          </section>

          <div className="flex flex-wrap gap-4 border-t border-line pt-4 text-xs">
            <Link to="/privacidad" className="font-semibold text-ink underline">
              {es ? 'Ver Política de Privacidad' : 'View Privacy Policy'}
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
