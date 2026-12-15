import { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import { ModalAccesible } from '../ui/ModalAccesible.jsx';

function generarSlugNombre(nombre) {
  return (
    String(nombre || '')
      .trim()
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '.')
      .replace(/^\.+|\.+$/g, '') || 'cliente.sem'
  );
}

function obtenerIniciales(nombre) {
  const partes = String(nombre || 'SM')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  return (
    partes
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase() || '')
      .join('') || 'SM'
  );
}

export function generarCredencialesPwaCliente(cliente = {}) {
  const nombre = cliente?.fullName || cliente?.name || cliente?.clientName || 'Cliente SEM';
  const slug = generarSlugNombre(nombre);
  const iniciales = cliente?.initials || obtenerIniciales(nombre);
  const username = cliente?.username || cliente?.email || `${slug}@sem.fit`;
  const password = cliente?.password || `SEM-4821-${iniciales}`;
  const origen =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : 'https://app.sem.fit';
  const inviteToken =
    cliente?.activationToken ||
    cliente?.inviteToken ||
    `${cliente?.id || 'cli'}-${iniciales.toLowerCase()}`;
  const inviteUrl =
    cliente?.activationLink ||
    cliente?.activationUrl ||
    (cliente?.activationToken
      ? `${origen}/activar/${encodeURIComponent(cliente.activationToken)}`
      : `${origen}/login?correo=${encodeURIComponent(username)}`);
  return { nombre, username, password, inviteToken, inviteUrl };
}

export function ModalQrPwaCliente({ abierto, onCerrar, cliente }) {
  const [copiado, setCopiado] = useState(false);

  useEffect(() => {
    if (!abierto) {
      setCopiado(false);
    }
  }, [abierto]);

  const credenciales = useMemo(() => generarCredencialesPwaCliente(cliente), [cliente]);

  const qrSvg = useMemo(() => {
    const qr = QRCode.create(credenciales.inviteUrl, { errorCorrectionLevel: 'L' });
    const size = qr.modules.size;
    const data = qr.modules.data;
    const margen = 2;
    const totalSize = size + margen * 2;
    const comandos = [];
    for (let y = 0; y < size; y += 1) {
      for (let x = 0; x < size; x += 1) {
        if (data[y * size + x]) {
          comandos.push(`M${x + margen},${y + margen}h1v1h-1z`);
        }
      }
    }
    return { size: totalSize, pathD: comandos.join('') };
  }, [credenciales.inviteUrl]);

  async function manejarCopiarAcceso() {
    const origen =
      typeof window !== 'undefined' && window.location?.origin
        ? window.location.origin
        : 'https://app.sem.fit';
    const texto = [
      `¡Hola ${credenciales.nombre}!`,
      `Tu perfil en SEM ya está activo (Cliente).`,
      '',
      `🔗 Acceso web: ${origen}/login`,
      `📧 Correo: ${credenciales.username}`,
      `🔑 Contraseña temporal: ${credenciales.password}`,
      `🛡️ Activar cuenta / cambiar contraseña (válido 48 h): ${credenciales.inviteUrl}`,
      '',
      '— Equipo SEM',
    ].join('\n');
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(texto);
      }
    } catch {
      // Fallback silencioso si el navegador bloquea el portapapeles
    }
    setCopiado(true);
  }

  return (
    <ModalAccesible
      abierto={abierto}
      onCerrar={onCerrar}
      titulo="Descarga e ingreso a la PWA"
      descripcion="QR de Acceso a la PWA (distinto al QR de entrada en sala)"
    >
      <div className="space-y-5 text-center">
        <p className="text-xs text-muted">
          Pide a <strong className="text-ink">{credenciales.nombre}</strong> que escanee este{' '}
          <strong className="text-ink">QR de Acceso a la PWA</strong> para instalar la app, entrar
          directo con token de primer ingreso y elegir su contraseña personal (o usar la clave
          temporal).
        </p>

        {/* Código QR SVG real escaneable */}
        <div className="mx-auto flex h-48 w-48 items-center justify-center rounded-xl border-2 border-ink bg-[#FAF9F5] p-3 shadow-sm">
          <svg
            viewBox={`0 0 ${qrSvg.size} ${qrSvg.size}`}
            className="h-full w-full text-ink"
            shapeRendering="crispEdges"
            role="img"
            aria-label="Código QR para descargar PWA SEM"
          >
            <rect width={qrSvg.size} height={qrSvg.size} fill="#FAF9F5" />
            <path fill="currentColor" d={qrSvg.pathD} />
          </svg>
        </div>

        <div className="space-y-2 rounded-xl border border-line bg-paper p-3.5 text-left text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-muted">Perfil / Usuario:</span>
            <strong className="font-mono text-ink">{credenciales.username}</strong>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-muted">Contraseña:</span>
            <strong className="font-mono text-accent">{credenciales.password}</strong>
          </div>
          <div className="flex items-start justify-between gap-2 border-t border-line pt-1.5">
            <span className="shrink-0 text-muted">Enlace directo (1 toque):</span>
            <a
              href={credenciales.inviteUrl}
              target="_blank"
              rel="noreferrer"
              className="break-all text-right font-mono text-[11px] text-olive underline hover:text-ink"
            >
              {credenciales.inviteUrl}
            </a>
          </div>
        </div>

        {copiado ? (
          <p
            role="status"
            className="rounded-xl border border-olive/40 bg-olive/10 px-3 py-2 text-xs font-medium text-olive"
          >
            ✓ Usuario, contraseña y enlace de primer ingreso copiados.
          </p>
        ) : null}

        <div className="flex flex-wrap justify-center gap-2.5">
          <button
            type="button"
            onClick={manejarCopiarAcceso}
            className="sword-ink min-h-[44px] cursor-pointer rounded-xl border border-ink bg-surface px-4 py-2 text-xs font-semibold text-ink transition hover:bg-ink hover:text-surface"
          >
            {copiado ? '✓ Kit WhatsApp copiado' : 'Copiar kit WhatsApp'}
          </button>
          <button
            type="button"
            onClick={onCerrar}
            className="sword-olive min-h-[44px] cursor-pointer rounded-xl border border-olive bg-olive px-5 py-2 text-xs font-semibold text-surface transition hover:bg-ink hover:border-ink"
          >
            Listo
          </button>
        </div>
      </div>
    </ModalAccesible>
  );
}
