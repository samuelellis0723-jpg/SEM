const RUTAS_LOGO = Object.freeze({
  logo: {
    claro: '/brand/sem-logo-color.png',
    oscuro: '/brand/sem-logo-dark.png',
  },
  sintesis: {
    claro: '/brand/sem-sintesis-color.png',
    oscuro: '/brand/sem-sintesis-dark.png',
    washi: '/brand/sem-sintesis-washi.png',
  },
});

export function LogoSem({
  variante = 'logo',
  tono = 'claro',
  alt = 'SEM',
  className = 'h-7 w-auto object-contain',
}) {
  const grupo = RUTAS_LOGO[variante] || RUTAS_LOGO.logo;
  const src = grupo[tono] || grupo.claro;

  return <img src={src} alt={alt} className={className} />;
}
