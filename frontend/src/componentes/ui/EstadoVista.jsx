import { useI18n } from '../../contextos/I18nContexto.jsx';
import { Boton } from './Boton.jsx';
import { TarjetaWashi } from './TarjetaWashi.jsx';

/**
 * Componente estándar para los 4 estados de UI:
 * 'loading' | 'empty' | 'error' | 'success'
 */
export function EstadoVista({
  estado,
  mensajeCarga,
  tituloVacio,
  descripcionVacio,
  accionVacio,
  tituloError,
  mensajeError,
  onReintentar,
  children,
}) {
  const { t } = useI18n();

  if (estado === 'loading') {
    return (
      <TarjetaWashi
        role="status"
        aria-live="polite"
        className="flex flex-col items-center justify-center gap-3 py-12 text-center"
      >
        <span
          aria-hidden="true"
          className="h-8 w-8 animate-spin rounded-full border-2 border-line border-t-accent"
        />
        <p className="text-sm text-muted">{mensajeCarga || t('comun.cargando')}</p>
      </TarjetaWashi>
    );
  }

  if (estado === 'error') {
    return (
      <TarjetaWashi role="alert" className="border-clinical-red/40 py-8 text-center">
        <h2 className="sem-serif text-xl text-ink">{tituloError || t('comun.errorTitulo')}</h2>
        <p className="mx-auto mt-2 max-w-md text-sm text-muted">
          {mensajeError || t('comun.errorGenerico')}
        </p>
        {typeof onReintentar === 'function' ? (
          <div className="mt-5">
            <Boton variante="secundario" onClick={onReintentar}>
              {t('comun.reintentar')}
            </Boton>
          </div>
        ) : null}
      </TarjetaWashi>
    );
  }

  if (estado === 'empty') {
    return (
      <TarjetaWashi className="py-10 text-center">
        <h2 className="sem-serif text-xl text-ink">{tituloVacio || t('comun.vacioTitulo')}</h2>
        <p className="mx-auto mt-2 max-w-md text-sm text-muted">
          {descripcionVacio || t('comun.vacioDescripcion')}
        </p>
        {accionVacio ? <div className="mt-5 flex justify-center">{accionVacio}</div> : null}
      </TarjetaWashi>
    );
  }

  return <>{children}</>;
}
