import { useId } from 'react';
import { useEmpresaI18n } from '../../i18n/empresaTextos.js';

/**
 * Selector Multi-Sede Adaptativo (Principio Ma-ai).
 * Se oculta completamente del DOM cuando sedes.length <= 1.
 */
export function SelectorSedeAdaptativo({
  sedes = [],
  sedeActivaId = 'todas',
  alCambiarSede,
  incluirConsolidado = true,
  className = '',
}) {
  const { te } = useEmpresaI18n();
  const selectId = useId();

  if (!Array.isArray(sedes) || sedes.length <= 1) {
    return null;
  }

  return (
    <div className={`inline-flex items-center gap-2 ${className}`.trim()}>
      <label
        htmlFor={selectId}
        className="sem-meta text-xs font-medium text-muted"
      >
        {te('comun.sedeLabel')}
      </label>
      <select
        id={selectId}
        value={sedeActivaId}
        onChange={(evento) => alCambiarSede?.(evento.target.value)}
        className="min-h-[44px] rounded-md border border-line bg-surface px-3 py-2 text-sm text-ink transition-colors hover:border-ink"
      >
        {incluirConsolidado ? (
          <option value="todas">{te('comun.todasLasSedes')}</option>
        ) : null}
        {sedes.map((sede) => (
          <option key={sede.id} value={sede.id}>
            {sede.nombre}
          </option>
        ))}
      </select>
    </div>
  );
}
