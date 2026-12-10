// One error type for the whole API. The error handler turns it into
// { success: false, message, field } (SDS 5.8).
class AppError extends Error {
  constructor(message, status = 400, field) {
    super(message);
    this.status = status;
    this.field = field;
  }
}

// Lets async controllers throw errors without try/catch in every function.
const asyncHandler = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

module.exports = { AppError, asyncHandler };
