import { useState } from 'react';
import { RecepcionPinPagina } from '../paginas/recepcion/RecepcionPinPagina.jsx';

/**
 * Guardia de aislamiento para Modo Recepción / Kiosco con PIN de 4 dígitos.
 * Cuando está bloqueado, exige PIN válido antes de renderizar rutas gerenciales
 * o contenido protegido, evitando fugas visuales de finanzas o denuncias anónimas.
 */
export function GuardiaPinRecepcion({
  bloqueadoInicial = true,
  pinEsperado = '1234',
  validarPin,
  maxIntentos = 3,
  alDesbloquear,
  children,
}) {
  const [desbloqueado, setDesbloqueado] = useState(!bloqueadoInicial);

  async function manejarValidacion(pinIngresado) {
    if (typeof validarPin === 'function') {
      const resultado = await validarPin(pinIngresado);
      if (resultado) {
        setDesbloqueado(true);
        alDesbloquear?.();
      }
      return Boolean(resultado);
    }

    const esValido = pinIngresado === pinEsperado;
    if (esValido) {
      setDesbloqueado(true);
      alDesbloquear?.();
    }
    return esValido;
  }

  if (!desbloqueado) {
    return (
      <RecepcionPinPagina
        maxIntentos={maxIntentos}
        alValidarPin={manejarValidacion}
      />
    );
  }

  return children;
}
