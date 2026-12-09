import { useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { VisorAnatomico } from '../../componentes/anatomia/VisorAnatomico.jsx';
import { Boton } from '../../componentes/ui/Boton.jsx';
import { InsigniaPoweredBySem } from '../../componentes/ui/InsigniaPoweredBySem.jsx';
import { SelloHanko } from '../../componentes/ui/SelloHanko.jsx';
import { TarjetaWashi } from '../../componentes/ui/TarjetaWashi.jsx';
import { useI18n } from '../../contextos/I18nContexto.jsx';
import { extraerListaRespuesta } from '../../servicios/apiCliente.js';
import {
  TOKENS_SEMANTICOS_INTOCABLES,
  autoAjustarAcentoOklch,
  calcularTemaTenant,
  normalizarHex,
} from '../../servicios/colorOklch.js';
import {
  extraerMarcaDesdePdf,
  listarTenantsSuperAdmin,
  publicarMarcaTenant,
} from '../../servicios/tenantServicio.js';

const PRESETS_MARCA = [
  { id: 'sem', nombre: 'SEM Wabi-Sabi', hex: '#A52D23', mode: 'light' },
  { id: 'cobalto', nombre: 'Azul Cobalto', hex: '#1D4ED8', mode: 'light' },
  { id: 'bosque', nombre: 'Verde Bosque', hex: '#1E5631', mode: 'light' },
  { id: 'dorado-oscuro', nombre: 'Dorado Oscuro', hex: '#E0B85A', mode: 'dark' },
];

const EJERCICIO_MUESTRA = {
  id: 'lab-demo',
  nameEs: 'Prensa inclinada 45°',
  nameEn: '45° Incline Leg Press',
  primaryMuscle: 'Cuádriceps y glúteo',
};

export function SuperAdminEstudioMarcaPagina() {
  const { tenantId = 'sem-flagship' } = useParams();
  const { t, idioma } = useI18n();

  const [tenantObjetivoId, setTenantObjetivoId] = useState(tenantId);
  const [slug, setSlug] = useState(tenantId === 'sem-flagship' ? 'sem-flagship' : tenantId);
  const [nombreTenant, setNombreTenant] = useState(
    tenantId === 'sem-flagship' ? 'Gimnasio Oficial SEM' : 'Gimnasio Cliente SEM',
  );
  const [accentHexInput, setAccentHexInput] = useState('#A52D23');
  const [mode, setMode] = useState('light');
  const [publicando, setPublicando] = useState(false);
  const [extrayendoPdf, setExtrayendoPdf] = useState(false);
  const [errorAccion, setErrorAccion] = useState(null);
  const [confirmacionGuardado, setConfirmacionGuardado] = useState(null);
  const [enlaceActivacion, setEnlaceActivacion] = useState(null);
  const [copiadoWhatsapp, setCopiadoWhatsapp] = useState(false);

  useEffect(() => {
    let cancelado = false;
    setTenantObjetivoId(tenantId);
    setConfirmacionGuardado(null);
    setErrorAccion(null);

    listarTenantsSuperAdmin({})
      .then((resp) => {
        if (cancelado) return;
        const lista = extraerListaRespuesta(resp);
        const encontrado = lista.find(
          (item) =>
            String(item.id) === String(tenantId) ||
            String(item.slug || '').toLowerCase() === String(tenantId || '').toLowerCase(),
        );
        if (!encontrado) return;
        setTenantObjetivoId(encontrado.id);
        if (encontrado.slug) setSlug(encontrado.slug);
        if (encontrado.name) setNombreTenant(encontrado.name);
        if (encontrado.brandThemeMode === 'dark' || encontrado.brandThemeMode === 'light') {
          setMode(encontrado.brandThemeMode);
        }
        const acentoActual =
          encontrado.brandTokens?.['--accent-terracotta'] ||
          encontrado.brandTokens?.primaryHex;
        if (acentoActual && normalizarHex(acentoActual)) {
          setAccentHexInput(normalizarHex(acentoActual));
        }
      })
      .catch(() => {
        // Conserva valores iniciales si falla la carga previa
      });

    return () => {
      cancelado = true;
    };
  }, [tenantId]);

  const hexValido = normalizarHex(accentHexInput) || '#A52D23';

  const calculo = useMemo(
    () => calcularTemaTenant({ accentHex: hexValido, mode, autoAjustar: false }),
    [hexValido, mode],
  );

  const { wcagReport, cssTokens, oklchOriginal, feColorMatrix } = calculo;

  function manejarAutoAjuste() {
    const ajustado = autoAjustarAcentoOklch(hexValido, mode, cssTokens['--bg-paper']);
    setAccentHexInput(ajustado);
    setErrorAccion(null);
  }

  async function manejarCargaPdf(evento) {
    const archivo = evento.target.files?.[0];
    if (!archivo) {
      return;
    }
    setExtrayendoPdf(true);
    setErrorAccion(null);
    try {
      const respuesta = await extraerMarcaDesdePdf(tenantId, archivo);
      const extraido = respuesta?.dato?.computedBrand;
      if (extraido?.cssTokens?.['--accent-terracotta']) {
        setAccentHexInput(extraido.cssTokens['--accent-terracotta']);
      }
      if (extraido?.mode) {
        setMode(extraido.mode);
      }
    } catch (err) {
      setErrorAccion(err?.mensaje || t('comun.errorGenerico'));
    } finally {
      setExtrayendoPdf(false);
    }
  }

  async function manejarPublicar() {
    if (!wcagReport.passesAA) {
      setErrorAccion(t('superAdmin.marca.bloqueoMensaje'));
      return;
    }
    setPublicando(true);
    setErrorAccion(null);
    setConfirmacionGuardado(null);
    try {
      const respuesta = await publicarMarcaTenant(tenantObjetivoId || tenantId, {
        primaryHex: hexValido,
        themeMode: mode,
        autoAdjust: false,
        logoStoragePath: '/icons/sem-icon.svg',
      });
      const urlActivacion =
        respuesta?.dato?.activationUrl ||
        `https://sem.fit/activar/tok_${slug}_48h`;
      setEnlaceActivacion(urlActivacion);
      setConfirmacionGuardado(
        idioma === 'en'
          ? `Brand saved and activated for ${nombreTenant} (/g/${slug}).`
          : `Marca guardada y activada para ${nombreTenant} (/g/${slug}).`,
      );
    } catch (err) {
      setErrorAccion(err?.mensaje || t('comun.errorGenerico'));
    } finally {
      setPublicando(false);
    }
  }

  async function copiarPlantillaWhatsapp() {
    if (!enlaceActivacion) {
      return;
    }
    const mensaje = `Hola ${nombreTenant}, tu espacio en SEM (/g/${slug}) está listo. Activa tu acceso (válido 48 h): ${enlaceActivacion}`;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(mensaje);
      }
      setCopiadoWhatsapp(true);
      setTimeout(() => setCopiadoWhatsapp(false), 2500);
    } catch {
      setCopiadoWhatsapp(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="sem-meta text-xs font-semibold text-accent">IDENTIDAD · OKLCH & WCAG AA</p>
          <h1 className="sem-serif mt-0.5 text-3xl text-ink">{t('superAdmin.marca.titulo')}</h1>
          <p className="mt-1 text-sm text-muted">{t('superAdmin.marca.subtitulo')}</p>
        </div>
        <SelloHanko tono="neutro">{t('superAdmin.marca.candadoDiseno')}</SelloHanko>
      </div>

      {confirmacionGuardado ? (
        <p
          role="status"
          aria-live="polite"
          className="rounded-xl border border-olive/40 bg-olive/10 px-4 py-3 text-sm font-medium text-ink"
        >
          ✓ {confirmacionGuardado}
        </p>
      ) : null}

      {errorAccion ? (
        <p
          role="alert"
          className="rounded-xl border border-clinical-red/40 bg-clinical-red/10 px-4 py-3 text-sm text-clinical-red"
        >
          {errorAccion}
        </p>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Panel Izquierdo: Controles */}
        <TarjetaWashi className="space-y-5">
          <div>
            <label htmlFor="marca-slug" className="block text-xs font-semibold text-ink">
              {t('superAdmin.marca.slugEtiqueta')}
            </label>
            <input
              id="marca-slug"
              type="text"
              value={slug}
              onChange={(e) => setSlug(e.target.value)}
              className="mt-1.5 min-h-[44px] w-full rounded-xl border border-line bg-paper px-3 text-sm text-ink"
            />
          </div>

          <div>
            <label htmlFor="marca-nombre" className="block text-xs font-semibold text-ink">
              {t('landing.formulario.nombreNegocio')}
            </label>
            <input
              id="marca-nombre"
              type="text"
              value={nombreTenant}
              onChange={(e) => setNombreTenant(e.target.value)}
              className="mt-1.5 min-h-[44px] w-full rounded-xl border border-line bg-paper px-3 text-sm text-ink"
            />
          </div>

          <div>
            <label htmlFor="marca-hex" className="block text-xs font-semibold text-ink">
              {t('superAdmin.marca.colorAcento')}
            </label>
            <div className="mt-1.5 flex items-center gap-3">
              <input
                aria-label="Selector visual de color primario"
                type="color"
                value={hexValido}
                onChange={(e) => setAccentHexInput(e.target.value.toUpperCase())}
                className="h-11 w-14 cursor-pointer rounded-lg border border-line bg-paper p-1"
              />
              <input
                id="marca-hex"
                type="text"
                value={accentHexInput}
                onChange={(e) => setAccentHexInput(e.target.value)}
                className="sem-tabular min-h-[44px] flex-1 rounded-xl border border-line bg-paper px-3 text-sm text-ink"
              />
            </div>
          </div>

          <div role="group" aria-label="Modo de tema" className="grid grid-cols-2 gap-2">
            <Boton
              variante={mode === 'light' ? 'primario' : 'secundario'}
              tamano="sm"
              aria-pressed={mode === 'light'}
              onClick={() => setMode('light')}
            >
              {t('superAdmin.marca.modoClaro')}
            </Boton>
            <Boton
              variante={mode === 'dark' ? 'primario' : 'secundario'}
              tamano="sm"
              aria-pressed={mode === 'dark'}
              onClick={() => setMode('dark')}
            >
              {t('superAdmin.marca.modoOscuro')}
            </Boton>
          </div>

          <div className="flex flex-wrap gap-2">
            {PRESETS_MARCA.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => {
                  setAccentHexInput(preset.hex);
                  setMode(preset.mode);
                }}
                className="min-h-[44px] cursor-pointer rounded-full border border-line bg-paper px-3 text-xs text-ink hover:bg-surface"
              >
                {preset.nombre}
              </button>
            ))}
          </div>

          <div className="border-t border-line pt-4">
            <label
              htmlFor="marca-pdf"
              className="inline-flex min-h-[44px] cursor-pointer items-center rounded-full border border-line bg-paper px-4 text-xs font-semibold text-ink hover:bg-surface"
            >
              {extrayendoPdf ? t('comun.cargando') : t('superAdmin.marca.extraerPdf')}
            </label>
            <input
              id="marca-pdf"
              type="file"
              accept="application/pdf"
              onChange={manejarCargaPdf}
              className="sr-only"
            />
          </div>
        </TarjetaWashi>

        {/* Panel Central: OKLCH + WCAG AA + feColorMatrix */}
        <TarjetaWashi className="space-y-5">
          <div>
            <h2 className="sem-serif text-xl text-ink">{t('superAdmin.marca.semaforoTitulo')}</h2>
            <p className="sem-tabular mt-1 text-xs text-muted">
              OKLCH: L={oklchOriginal.l} · C={oklchOriginal.c} · H={oklchOriginal.h}°
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-paper p-4">
            <SelloHanko tono={wcagReport.passesAA ? 'oliva' : 'clinico'}>
              {wcagReport.passesAA ? t('superAdmin.marca.passAA') : t('superAdmin.marca.bloqueadoAA')}
            </SelloHanko>

            {!wcagReport.passesAA ? (
              <Boton variante="secundario" tamano="sm" onClick={manejarAutoAjuste}>
                {t('superAdmin.marca.autoAjustar')}
              </Boton>
            ) : null}
          </div>

          <dl className="sem-tabular grid grid-cols-2 gap-2 text-xs">
            <div className="rounded-lg border border-line bg-paper p-2.5">
              <dt className="text-muted">Texto / Fondo</dt>
              <dd className="font-semibold text-ink">{wcagReport.textOnPaperRatio}:1</dd>
            </div>
            <div className="rounded-lg border border-line bg-paper p-2.5">
              <dt className="text-muted">Secundario / Superficie</dt>
              <dd className="font-semibold text-ink">{wcagReport.secondaryOnSurfaceRatio}:1</dd>
            </div>
            <div className="rounded-lg border border-line bg-paper p-2.5">
              <dt className="text-muted">Acento / Fondo</dt>
              <dd className="font-semibold text-ink">{wcagReport.accentOnPaperRatio}:1</dd>
            </div>
            <div className="rounded-lg border border-line bg-paper p-2.5">
              <dt className="text-muted">Botón / Texto</dt>
              <dd className="font-semibold text-ink">{wcagReport.accentButtonRatio}:1</dd>
            </div>
          </dl>

          <div className="rounded-xl border border-line bg-paper p-3">
            <p className="sem-meta text-[11px] font-semibold text-muted">
              {t('superAdmin.marca.semanticosIntocables')}
            </p>
            <div className="mt-2 flex flex-wrap gap-2 text-xs">
              {Object.entries(TOKENS_SEMANTICOS_INTOCABLES).map(([clave, valor]) => (
                <span
                  key={clave}
                  className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface px-2.5 py-1 text-ink"
                >
                  <span
                    aria-hidden="true"
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: valor }}
                  />
                  {clave}: {valor}
                </span>
              ))}
            </div>
          </div>

          <div className="space-y-2 border-t border-line pt-4">
            <h3 className="sem-serif text-lg text-ink">
              {t('superAdmin.marca.laboratorioTitulo')}
            </h3>
            <p className="text-xs text-muted">{t('superAdmin.marca.laboratorioDesc')}</p>
            <VisorAnatomico
              ejercicio={EJERCICIO_MUESTRA}
              isActive
              feColorMatrixPersonalizada={feColorMatrix}
            />
          </div>
        </TarjetaWashi>

        {/* Panel Derecho: Preview /g/:slug + Entrega 48h */}
        <TarjetaWashi className="space-y-5">
          <h2 className="sem-serif text-xl text-ink">{t('superAdmin.marca.previewTitulo')}</h2>

          <div
            data-testid="preview-movil-tenant"
            style={{
              backgroundColor: cssTokens['--bg-paper'],
              color: cssTokens['--ink-primary'],
              borderColor: cssTokens['--border-line'],
            }}
            className="space-y-4 rounded-2xl border p-5"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="sem-serif text-lg">{nombreTenant}</span>
              <span className="text-[11px] opacity-80">/g/{slug}</span>
            </div>

            <div
              style={{
                backgroundColor: cssTokens['--bg-surface'],
                borderColor: cssTokens['--border-line'],
              }}
              className="rounded-xl border p-4"
            >
              <p className="text-xs opacity-75">Rutina de hoy · SEM</p>
              <p className="sem-serif mt-1 text-base">Prensa inclinada 45°</p>
              <button
                type="button"
                tabIndex={-1}
                style={{
                  backgroundColor: cssTokens['--accent-terracotta'],
                  color: mode === 'dark' ? '#171714' : '#FAF9F5',
                }}
                className="mt-3 w-full rounded-full px-4 py-2 text-xs font-semibold"
              >
                Iniciar entrenamiento
              </button>
            </div>

            <div className="flex justify-center">
              <InsigniaPoweredBySem />
            </div>
          </div>

          {!wcagReport.passesAA ? (
            <p role="alert" className="text-xs text-clinical-red">
              {t('superAdmin.marca.bloqueoMensaje')}
            </p>
          ) : null}

          <Boton
            variante="primario"
            tamano="lg"
            disabled={!wcagReport.passesAA}
            cargando={publicando}
            onClick={manejarPublicar}
            className="w-full"
          >
            {t('superAdmin.marca.aprobarActivar')}
          </Boton>

          {enlaceActivacion ? (
            <div
              role="status"
              aria-live="polite"
              className="space-y-3 rounded-xl border border-olive/40 bg-olive/10 p-4"
            >
              <p className="text-xs font-semibold text-ink">
                {t('superAdmin.marca.enlaceGenerado')}
              </p>
              <p className="break-all font-mono text-xs text-ink">{enlaceActivacion}</p>
              <Boton variante="secundario" tamano="sm" onClick={copiarPlantillaWhatsapp}>
                {copiadoWhatsapp ? t('comun.copiado') : t('superAdmin.marca.copiarWhatsapp')}
              </Boton>
            </div>
          ) : null}
        </TarjetaWashi>
      </div>
    </div>
  );
}
