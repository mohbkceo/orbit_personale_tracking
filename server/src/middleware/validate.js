export const validate = (schema, source = 'body') => (req, res, next) => {
  const result = schema.safeParse(req[source]);
  if (!result.success) {
    return res.status(422).json({
      success: false,
      message: 'Validation failed',
      errors: result.error.flatten().fieldErrors,
    });
  }
  req[source] = result.data;
  next();
};

/**
 * Validate a PATCH body and keep only the fields that were sent. `.partial()` still
 * applies defaults, so on its own `{ status }` would also reset every defaulted field.
 */
export const validatePatch = (schema) => {
  const check = validate(schema.partial());
  return (req, res, next) => {
    const sent = new Set(Object.keys(req.body || {}));
    check(req, res, (error) => {
      if (!error) req.body = Object.fromEntries(Object.entries(req.body).filter(([key]) => sent.has(key)));
      next(error);
    });
  };
};
