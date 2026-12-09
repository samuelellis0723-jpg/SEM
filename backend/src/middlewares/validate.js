function validate(schemas = {}) {
  return (req, _res, next) => {
    try {
      req.validated = req.validated || {};

      if (schemas.params) {
        req.validated.params = schemas.params.parse(req.params || {});
      }

      if (schemas.query) {
        req.validated.query = schemas.query.parse(req.query || {});
      }

      if (schemas.body) {
        const parsedBody = schemas.body.parse(req.body ?? {});
        req.body = parsedBody;
        req.validated.body = parsedBody;
      }

      next();
    } catch (err) {
      next(err);
    }
  };
}

module.exports = {
  validate,
};
