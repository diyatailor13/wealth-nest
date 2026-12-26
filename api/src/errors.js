export function sendError(res, status, code, { fields, message } = {}) {
  const payload = { code };
  if (fields && Object.keys(fields).length > 0) payload.fields = fields;
  if (message) payload.message = message;
  return res.status(status).json({ error: payload });
}

export function isDuplicateKeyError(err) {
  return Boolean(err && (err.code === 11000 || err.cause?.code === 11000));
}
