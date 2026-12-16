import { useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { Boton } from '../../componentes/ui/Boton.jsx';
import { BotonDescargarAppPwa } from '../../componentes/ui/BotonDescargarAppPwa.jsx';
import { LogoSem } from '../../componentes/ui/LogoSem.jsx';
import { SelloHanko } from '../../componentes/ui/SelloHanko.jsx';
import { SelectorIdioma } from '../../componentes/ui/SelectorIdioma.jsx';
import { SelectorMoneda } from '../../componentes/ui/SelectorMoneda.jsx';
import { TarjetaWashi } from '../../componentes/ui/TarjetaWashi.jsx';
import { useI18n } from '../../contextos/I18nContexto.jsx';
import { enviarSolicitudConcierge } from '../../servicios/tenantServicio.js';

const FORMULARIO_INICIAL = {
  applicantType: 'gym',
  businessName: '',
  contactName: '',
  email: '',
  phoneWhatsapp: '',
  branchesCount: '1',
  estimatedClients: '120',
  currencyPreference: 'CRC',
  notes: '',
};

export function LandingConciergePagina() {
  const { t, idioma } = useI18n();
  const [formulario, setFormulario] = useState(FORMULARIO_INICIAL);
  const [enviando, setEnviando] = useState(false);
  const [errorForm, setErrorForm] = useState(null);
  const [solicitudCreada, setSolicitudCreada] = useState(null);

  const esPwaInstalada =
    typeof window !== 'undefined' &&
    (window.matchMedia?.('(display-mode: standalone)')?.matches ||
      window.matchMedia?.('(display-mode: fullscreen)')?.matches ||
      window.matchMedia?.('(display-mode: minimal-ui)')?.matches ||
      window.navigator?.standalone === true);

  if (esPwaInstalada) {
    return <Navigate to="/login" replace />;
  }

  function actualizarCampo(campo, valor) {
    setFormulario((prev) => ({ ...prev, [campo]: valor }));
    if (errorForm) {
      setErrorForm(null);
    }
  }

  async function manejarEnvio(evento) {
    evento.preventDefault();
    const correoValido = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formulario.email.trim());

    if (
      !formulario.businessName.trim() ||
      !formulario.contactName.trim() ||
      !correoValido ||
      !formulario.phoneWhatsapp.trim()
    ) {
      setErrorForm(t('landing.formulario.errorCampos'));
      return;
    }

    setEnviando(true);
    setErrorForm(null);

    try {
      const respuesta = await enviarSolicitudConcierge({
        applicantType: formulario.applicantType,
        businessName: formulario.businessName.trim(),
        contactName: formulario.contactName.trim(),
        email: formulario.email.trim(),
        phoneWhatsapp: formulario.phoneWhatsapp.trim(),
        branchesCount: Number(formulario.branchesCount) || 1,
        estimatedClients: Number(formulario.estimatedClients) || 50,
        currencyPreference: formulario.currencyPreference,
        notes: formulario.notes.trim() || undefined,
      });

      setSolicitudCreada(respuesta?.dato || { requestId: 'concierge-ok', status: 'pending' });
      setFormulario(FORMULARIO_INICIAL);
    } catch (err) {
      setErrorForm(err?.mensaje || t('comun.errorGenerico'));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className="min-h-[100dvh] bg-paper text-ink">
      <a
        href="#contenido-principal"
        className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-50 focus:rounded-xl focus:bg-ink focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-paper"
      >
        {t('accesibilidad.saltarContenido')}
      </a>

      <header className="border-b border-line bg-surface/90 backdrop-blur-xs">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-6 py-4">
          <div className="flex items-center gap-3">
            <LogoSem className="h-7 w-auto object-contain" />
            <span aria-hidden="true" className="hidden h-4 w-px bg-line sm:inline-block" />
            <p className="hidden text-xs text-muted sm:block">{t('marca.lema')}</p>
          </div>

          <nav aria-label="Navegación principal" className="flex flex-wrap items-center gap-2.5 sm:gap-3">
            <SelectorIdioma />
            <BotonDescargarAppPwa
              etiqueta={idioma === 'en' ? 'Download app' : 'Descargar app'}
              etiquetaInstalada={idioma === 'en' ? 'App installed' : 'App instalada'}
              variante="secundario"
              tamano="sm"
            />
            <Link
              to="/login"
              className="inline-flex min-h-[44px] items-center rounded-xl border border-ink bg-ink px-5 text-sm font-semibold text-paper transition hover:bg-ink/90"
            >
              {t('landing.ctaLogin')}
            </Link>
          </nav>
        </div>
      </header>

      <main id="contenido-principal" className="mx-auto max-w-6xl px-6 py-12 sm:py-16">
        <section className="grid items-center gap-10 lg:grid-cols-12">
          <div className="space-y-5 lg:col-span-7">
            <SelloHanko tono="acento">{t('landing.etiqueta')}</SelloHanko>
            <h1 className="sem-serif text-4xl leading-tight text-ink sm:text-5xl">
              {t('landing.titulo')}
            </h1>
            <p className="text-base leading-relaxed text-muted sm:text-lg">
              {t('landing.subtitulo')}
            </p>
            <p className="rounded-2xl border border-line bg-surface px-4 py-3 text-xs leading-relaxed text-muted">
              {t('landing.avisoSinRegistroLibre')}
            </p>
            <div className="flex flex-wrap gap-3 pt-2">
              <a
                href="#solicitud-concierge"
                className="inline-flex min-h-[48px] items-center rounded-xl bg-ink px-6 text-sm font-semibold text-paper transition hover:bg-ink/90"
              >
                {t('landing.ctaSolicitar')}
              </a>
              <BotonDescargarAppPwa
                etiqueta={idioma === 'en' ? 'Download app' : 'Descargar app'}
                etiquetaInstalada={idioma === 'en' ? 'App installed' : 'App instalada'}
                variante="oliva"
                tamano="md"
                autoAbrirConParametro
              />
              <Link
                to="/login"
                className="inline-flex min-h-[48px] items-center rounded-xl border border-line bg-paper px-6 text-sm font-semibold text-ink transition hover:border-ink/40"
              >
                {t('landing.ctaLogin')}
              </Link>
            </div>
          </div>

          <div className="lg:col-span-5">
            <TarjetaWashi className="overflow-hidden p-3">
              <img
                src="/brand/art-anatomy-ink.jpg"
                alt="Ilustración anatómica editorial Wabi-Sabi de SEM"
                className="aspect-[4/5] w-full rounded-xl object-cover"
              />
              <div className="mt-3 flex items-center justify-between px-1">
                <span className="sem-meta text-[11px] font-semibold text-accent">
                  WABI-SABI · MA-AI
                </span>
                <span className="text-xs text-muted">{t('marca.lema')}</span>
              </div>
            </TarjetaWashi>
          </div>
        </section>

        <section aria-label="Pilares de SEM" className="mt-14 grid gap-5 md:grid-cols-3">
          <TarjetaWashi as="article">
            <p className="sem-meta text-[11px] font-semibold text-accent">
              {idioma === 'en' ? '01 · BIOMECHANICS' : '01 · BIOMECÁNICA'}
            </p>
            <h2 className="sem-serif mt-2 text-2xl text-ink">{t('landing.pilares.biomecanicaTitulo')}</h2>
            <p className="mt-2 text-sm leading-relaxed text-muted">
              {t('landing.pilares.biomecanicaDesc')}
            </p>
          </TarjetaWashi>
          <TarjetaWashi as="article">
            <p className="sem-meta text-[11px] font-semibold text-accent">
              {idioma === 'en' ? '02 · CALM FLOOR' : '02 · SALA SERENA'}
            </p>
            <h2 className="sem-serif mt-2 text-2xl text-ink">{t('landing.pilares.salaTitulo')}</h2>
            <p className="mt-2 text-sm leading-relaxed text-muted">
              {t('landing.pilares.salaDesc')}
            </p>
          </TarjetaWashi>
          <TarjetaWashi as="article">
            <p className="sem-meta text-[11px] font-semibold text-accent">
              {idioma === 'en' ? '03 · CUSTOM BRAND' : '03 · MARCA PROPIA'}
            </p>
            <h2 className="sem-serif mt-2 text-2xl text-ink">{t('landing.pilares.marcaTitulo')}</h2>
            <p className="mt-2 text-sm leading-relaxed text-muted">
              {t('landing.pilares.marcaDesc')}
            </p>
          </TarjetaWashi>
        </section>

        <section id="solicitud-concierge" className="mt-14">
          <TarjetaWashi className="mx-auto max-w-3xl">
            <p className="sem-meta text-xs font-semibold text-accent">CONCIERGE SEM</p>
            <h2 className="sem-serif mt-1 text-3xl text-ink">{t('landing.formulario.titulo')}</h2>
            <p className="mt-2 text-sm text-muted">{t('landing.formulario.descripcion')}</p>

            {solicitudCreada ? (
              <div
                role="status"
                aria-live="polite"
                className="mt-6 rounded-2xl border border-olive/40 bg-olive/10 p-5 text-ink"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="sem-serif text-xl text-ink">
                    {t('landing.formulario.exitoTitulo')}
                  </h3>
                  <SelloHanko tono="oliva">{t('superAdmin.bandeja.estadoPendiente')}</SelloHanko>
                </div>
                <p className="mt-2 text-sm text-muted">
                  {t('landing.formulario.exitoDescripcion')}
                </p>
              </div>
            ) : null}

            <form onSubmit={manejarEnvio} noValidate className="mt-6 space-y-5">
              {errorForm ? (
                <p
                  id="concierge-error"
                  role="alert"
                  className="rounded-xl border border-clinical-red/40 bg-clinical-red/10 px-4 py-3 text-sm text-clinical-red"
                >
                  {errorForm}
                </p>
              ) : null}

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="concierge-tipo" className="block text-xs font-semibold text-ink">
                    {t('landing.formulario.tipo')}
                  </label>
                  <select
                    id="concierge-tipo"
                    value={formulario.applicantType}
                    onChange={(e) => actualizarCampo('applicantType', e.target.value)}
                    className="mt-1.5 min-h-[44px] w-full rounded-xl border border-line bg-paper px-3 text-sm text-ink"
                  >
                    <option value="gym">{t('landing.formulario.tipoGym')}</option>
                    <option value="chain">{t('landing.formulario.tipoChain')}</option>
                    <option value="independent_trainer">
                      {t('landing.formulario.tipoIndependent')}
                    </option>
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="concierge-negocio"
                    className="block text-xs font-semibold text-ink"
                  >
                    {t('landing.formulario.nombreNegocio')} *
                  </label>
                  <input
                    id="concierge-negocio"
                    type="text"
                    required
                    value={formulario.businessName}
                    onChange={(e) => actualizarCampo('businessName', e.target.value)}
                    aria-invalid={Boolean(errorForm && !formulario.businessName.trim())}
                    aria-describedby={errorForm ? 'concierge-error' : undefined}
                    className="mt-1.5 min-h-[44px] w-full rounded-xl border border-line bg-paper px-3 text-sm text-ink"
                  />
                </div>

                <div>
                  <label
                    htmlFor="concierge-contacto"
                    className="block text-xs font-semibold text-ink"
                  >
                    {t('landing.formulario.nombreContacto')} *
                  </label>
                  <input
                    id="concierge-contacto"
                    type="text"
                    required
                    value={formulario.contactName}
                    onChange={(e) => actualizarCampo('contactName', e.target.value)}
                    aria-invalid={Boolean(errorForm && !formulario.contactName.trim())}
                    aria-describedby={errorForm ? 'concierge-error' : undefined}
                    className="mt-1.5 min-h-[44px] w-full rounded-xl border border-line bg-paper px-3 text-sm text-ink"
                  />
                </div>

                <div>
                  <label htmlFor="concierge-email" className="block text-xs font-semibold text-ink">
                    {t('landing.formulario.correo')} *
                  </label>
                  <input
                    id="concierge-email"
                    type="email"
                    required
                    value={formulario.email}
                    onChange={(e) => actualizarCampo('email', e.target.value)}
                    aria-invalid={Boolean(errorForm && !formulario.email.trim())}
                    aria-describedby={errorForm ? 'concierge-error' : undefined}
                    className="mt-1.5 min-h-[44px] w-full rounded-xl border border-line bg-paper px-3 text-sm text-ink"
                  />
                </div>

                <div>
                  <label
                    htmlFor="concierge-whatsapp"
                    className="block text-xs font-semibold text-ink"
                  >
                    {t('landing.formulario.whatsapp')} *
                  </label>
                  <input
                    id="concierge-whatsapp"
                    type="tel"
                    required
                    value={formulario.phoneWhatsapp}
                    onChange={(e) => actualizarCampo('phoneWhatsapp', e.target.value)}
                    aria-invalid={Boolean(errorForm && !formulario.phoneWhatsapp.trim())}
                    aria-describedby={errorForm ? 'concierge-error' : undefined}
                    className="mt-1.5 min-h-[44px] w-full rounded-xl border border-line bg-paper px-3 text-sm text-ink"
                  />
                </div>

                <div>
                  <span className="block text-xs font-semibold text-ink">
                    {t('landing.formulario.moneda')}
                  </span>
                  <div className="mt-1.5">
                    <SelectorMoneda
                      valor={formulario.currencyPreference}
                      onChange={(moneda) => actualizarCampo('currencyPreference', moneda)}
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="concierge-sedes" className="block text-xs font-semibold text-ink">
                    {t('landing.formulario.sedes')}
                  </label>
                  <input
                    id="concierge-sedes"
                    type="number"
                    min="1"
                    max="100"
                    value={formulario.branchesCount}
                    onChange={(e) => actualizarCampo('branchesCount', e.target.value)}
                    className="sem-tabular mt-1.5 min-h-[44px] w-full rounded-xl border border-line bg-paper px-3 text-sm text-ink"
                  />
                </div>

                <div>
                  <label
                    htmlFor="concierge-clientes"
                    className="block text-xs font-semibold text-ink"
                  >
                    {t('landing.formulario.clientes')}
                  </label>
                  <input
                    id="concierge-clientes"
                    type="number"
                    min="1"
                    max="50000"
                    value={formulario.estimatedClients}
                    onChange={(e) => actualizarCampo('estimatedClients', e.target.value)}
                    className="sem-tabular mt-1.5 min-h-[44px] w-full rounded-xl border border-line bg-paper px-3 text-sm text-ink"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="concierge-notas" className="block text-xs font-semibold text-ink">
                  {t('landing.formulario.notas')}
                </label>
                <textarea
                  id="concierge-notas"
                  rows={3}
                  value={formulario.notes}
                  onChange={(e) => actualizarCampo('notes', e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-line bg-paper p-3 text-sm text-ink"
                />
              </div>

              <div className="flex justify-end">
                <Boton type="submit" tamano="lg" cargando={enviando}>
                  {enviando ? t('landing.formulario.enviando') : t('landing.formulario.enviar')}
                </Boton>
              </div>
            </form>
          </TarjetaWashi>
        </section>
      </main>

      <footer className="border-t border-line bg-surface py-6 text-center text-xs text-muted">
        {t('inicio.pie')}
      </footer>
    </div>
  );
}
