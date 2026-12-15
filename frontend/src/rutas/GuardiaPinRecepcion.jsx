import { useState } from 'react';
import { useSesionOpcional } from '../contextos/SesionContexto.jsx';
import { RecepcionPinPagina } from '../paginas/recepcion/RecepcionPinPagina.jsx';
import { desbloquearPinRecepcion } from '../servicios/authServicio.js';

/**
 * Guardia de aislamiento para Modo Recepción / Kiosco con PIN de 4 dígitos.
 * Cuando está bloqueado, exige PIN válido antes de renderizar rutas gerenciales
 * o contenido protegido, evitando fugas visuales de finanzas o denuncias anónimas.
 */
export function GuardiaPinRecepcion({
  bloqueadoInicial = true,
  pinEsperado,
  validarPin,
  maxIntentos = 3,
  alDesbloquear,
  children,
}) {
  const sesion = useSesionOpcional();
  const [desbloqueado, setDesbloqueado] = useState(!bloqueadoInicial);

  const esSesionKiosco = Boolean(
    sesion?.estaAutenticado && sesion?.tieneRol?.(['RECEPTION_KIOSK', 'RECEPTION']),
  );
  const esAdminEmpresaDirecto = Boolean(
    typeof validarPin !== 'function' &&
      typeof pinEsperado !== 'string' &&
      sesion?.estaAutenticado &&
      sesion?.tieneRol?.([
        'COMPANY_ADMIN',
        'GYM_OWNER',
        'ADMIN_GIMNASIO',
        'BRANCH_MANAGER',
        'ENCARGADO_SEDE',
      ]),
  );

  async function manejarValidacion(pinIngresado, branchIdOpcional) {
    if (typeof validarPin === 'function') {
      const resultado = await validarPin(pinIngresado);
      if (resultado) {
        setDesbloqueado(true);
        alDesbloquear?.();
      }
      return Boolean(resultado);
    }

    if (typeof pinEsperado === 'string') {
      const esValido = pinIngresado === pinEsperado;
      if (esValido) {
        setDesbloqueado(true);
        alDesbloquear?.();
      }
      return esValido;
    }

    const branchId = sesion?.entornoActivo?.branchId || branchIdOpcional;
    if (!branchId) {
      throw new Error('Ingresa el ID de la sede antes de validar el PIN.');
    }

    const respuesta = await desbloquearPinRecepcion({
      branchId,
      pin: pinIngresado,
    });
    const dato = respuesta?.dato || null;
    const kiosk = dato?.kiosk || {
      branchId: dato?.branchId || branchId,
      tenantId: dato?.tenantId || sesion?.entornoActivo?.tenantId,
      role: 'RECEPTION_KIOSK',
      scope: 'kiosk:reception',
    };
    if (sesion?.aplicarDatoSesion) {
      sesion.aplicarDatoSesion({ kiosk });
    }
    setDesbloqueado(true);
    alDesbloquear?.();
    return true;
  }

  if (!desbloqueado && !esSesionKiosco && !esAdminEmpresaDirecto) {
    return (
      <RecepcionPinPagina
        maxIntentos={maxIntentos}
        mostrarCampoSede={
          typeof validarPin !== 'function' &&
          typeof pinEsperado !== 'string' &&
          !sesion?.entornoActivo?.branchId
        }
        alValidarPin={manejarValidacion}
      />
    );
  }

  return children;
}
