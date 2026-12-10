const { AppError } = require('../utils/errors');

function notFound(_req, _res, next) {
  next(new AppError('That route does not exist.', 404));
}

// Consistent error shape, no stack traces (SRS 6.1)
// eslint-disable-next-line no-unused-vars
function errorHandler(err, _req, res, _next) {
  let status = err.status || 500;
  let message = err.message;
  let field = err.field;

  if (err.code === 11000) {
    status = 409;
    message = 'An account with this email already exists.';
    field = 'email';
  } else if (err.name === 'ValidationError') {
    status = 400;
    const first = Object.values(err.errors)[0];
    message = first.message;
    field = first.path;
  } else if (err.name === 'CastError') {
    status = 404;
    message = 'Record not found.';
  } else if (err.code === 'LIMIT_FILE_SIZE') {
    status = 400;
    message = 'The image is larger than 5 MB.';
    field = 'screenshot';
  } else if (err.type === 'entity.parse.failed') {
    status = 400;
    message = 'The request body is not valid JSON.';
  } else if (status === 500) {
    console.error(err); // full detail stays in the server log only
    message = 'Something went wrong on the server. Please try again.';
  }

  const body = { success: false, message };
  if (field) body.field = field;
  if (err.warnings) body.warnings = err.warnings; // risk-limit warnings (409)
  res.status(status).json(body);
}

module.exports = { notFound, errorHandler };
