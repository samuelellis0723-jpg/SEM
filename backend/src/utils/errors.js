const ERROR_CODES = Object.freeze({
  SOLICITUD_INVALIDA: 'SOLICITUD_INVALIDA',
  NO_AUTENTICADO: 'NO_AUTENTICADO',
  TOKEN_EXPIRADO: 'TOKEN_EXPIRADO',
  SIN_PERMISO: 'SIN_PERMISO',
  ORIGEN_NO_PERMITIDO: 'ORIGEN_NO_PERMITIDO',
  TENANT_SUSPENDIDO: 'TENANT_SUSPENDIDO',
  PIN_INVALIDO: 'PIN_INVALIDO',
  EDICION_CLIENTE_BLOQUEADA: 'EDICION_CLIENTE_BLOQUEADA',
  MODO_DIA_CERO_BLOQUEADO: 'MODO_DIA_CERO_BLOQUEADO',
  NO_ENCONTRADO: 'NO_ENCONTRADO',
  CONFLICTO_ESTADO: 'CONFLICTO_ESTADO',
  DUPLICADO: 'DUPLICADO',
  VALIDACION_FALLIDA: 'VALIDACION_FALLIDA',
  QR_EXPIRADO_O_INVALIDO: 'QR_EXPIRADO_O_INVALIDO',
  CONTRASTE_WCAG_INSUFICIENTE: 'CONTRASTE_WCAG_INSUFICIENTE',
  LIMITE_EXCEDIDO: 'LIMITE_EXCEDIDO',
  CUOTA_IA_EXCEDIDA: 'CUOTA_IA_EXCEDIDA',
  IA_NO_DISPONIBLE: 'IA_NO_DISPONIBLE',
  ERROR_INTERNO: 'ERROR_INTERNO',
});

class ErrorAplicacion extends Error {
  constructor(
    mensajeOrOptions,
    statusCode = 500,
    codigo = ERROR_CODES.ERROR_INTERNO,
    detalles = undefined
  ) {
    const isObject =
      mensajeOrOptions !== null &&
      typeof mensajeOrOptions === 'object' &&
      !Array.isArray(mensajeOrOptions);

    const resolvedMensaje = isObject
      ? mensajeOrOptions.mensaje || 'Error en la solicitud.'
      : mensajeOrOptions || 'Error en la solicitud.';
    const resolvedStatus = isObject ? mensajeOrOptions.statusCode || 500 : statusCode;
    const resolvedCodigo = isObject
      ? mensajeOrOptions.codigo || ERROR_CODES.ERROR_INTERNO
      : codigo;
    const resolvedDetalles = isObject ? mensajeOrOptions.detalles : detalles;

    super(resolvedMensaje);

    this.name = 'ErrorAplicacion';
    this.statusCode = resolvedStatus;
    this.codigo = resolvedCodigo;
    this.mensaje = resolvedMensaje;
    this.detalles = resolvedDetalles;
    this.isOperational = true;

    if (Error.captureStackTrace) {
      Error.captureStackTrace(this, this.constructor);
    }
  }
}

function notFoundHandler(req, _res, next) {
  next(
    new ErrorAplicacion({
      statusCode: 404,
      codigo: ERROR_CODES.NO_ENCONTRADO,
      mensaje: `Recurso no encontrado: ${req.method} ${req.originalUrl}`,
    })
  );
}

function normalizeError(err) {
  if (err instanceof ErrorAplicacion) {
    return {
      statusCode: err.statusCode,
      codigo: err.codigo,
      mensaje: err.mensaje,
      detalles: err.detalles,
      isOperational: true,
    };
  }

  if (
    err instanceof SyntaxError &&
    (err.status === 400 || err.statusCode === 400) &&
    'body' in err
  ) {
    return {
      statusCode: 400,
      codigo: ERROR_CODES.SOLICITUD_INVALIDA,
      mensaje: 'El cuerpo JSON enviado está mal formado.',
      isOperational: true,
    };
  }

  if (err && err.type === 'entity.too.large') {
    return {
      statusCode: 413,
      codigo: ERROR_CODES.SOLICITUD_INVALIDA,
      mensaje: 'El tamaño de la solicitud excede el límite permitido.',
      isOperational: true,
    };
  }

  if (err && err.name === 'ZodError') {
    const rawIssues = err.issues || err.errors || [];
    const detalles = rawIssues.map((issue) => ({
      campo: Array.isArray(issue.path) ? issue.path.join('.') : '',
      mensaje: issue.message,
    }));
    return {
      statusCode: 422,
      codigo: ERROR_CODES.VALIDACION_FALLIDA,
      mensaje: 'Revisa los campos enviados.',
      detalles,
      isOperational: true,
    };
  }

  return {
    statusCode: 500,
    codigo: ERROR_CODES.ERROR_INTERNO,
    mensaje: 'Ocurrió un error interno en el servidor.',
    isOperational: false,
  };
}

function errorHandler(err, req, res, _next) {
  const normalized = normalizeError(err);
  const requestId = req.requestId || 'req_desconocido';

  if (!normalized.isOperational && process.env.NODE_ENV !== 'test') {
    // Registro detallado solo en servidor; nunca se expone stack al cliente.
    console.error(`[${requestId}] Error interno no controlado:`, err);
  }

  const errorPayload = {
    codigo: normalized.codigo,
    mensaje: normalized.mensaje,
    requestId,
  };

  if (Array.isArray(normalized.detalles) && normalized.detalles.length > 0) {
    errorPayload.detalles = normalized.detalles;
  }

  res.status(normalized.statusCode).json({ error: errorPayload });
}

module.exports = {
  ERROR_CODES,
  ErrorAplicacion,
  notFoundHandler,
  errorHandler,
};
