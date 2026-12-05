import { useI18n } from '../../contextos/I18nContexto.jsx';

export function InsigniaPoweredBySem({ className = '' }) {
  const { t } = useI18n();

  return (
    <span
      className={`sem-meta inline-flex items-center gap-2 rounded-full border border-line bg-paper px-3 py-1 text-[11px] font-medium text-muted ${className}`}
    >
      <span aria-hidden="true" className="h-2 w-2 rounded-full bg-accent" />
      <span>{t('comun.poweredBySem')}</span>
    </span>
  );
}
