const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { AppError, asyncHandler } = require('../utils/errors');
const { COOKIE_NAME } = require('../utils/constants');

// BR1: the user id always comes from the verified token, never from the request body.
// The browser sends the token in an httpOnly cookie. An "Authorization: Bearer" header is
// also accepted so tools like Postman can call the API.
module.exports = asyncHandler(async (req, _res, next) => {
  const [type, bearer] = (req.headers.authorization || '').split(' ');
  const token = (type === 'Bearer' && bearer) || (req.cookies && req.cookies[COOKIE_NAME]);
  if (!token) throw new AppError('Please log in to continue.', 401);

  let payload;
  try {
    payload = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ['HS256'] });
  } catch {
    throw new AppError('Your session has expired. Please log in again.', 401);
  }
  if (payload.purpose) {
    throw new AppError('Please complete two-factor authentication.', 401);
  }

  const user = await User.findById(payload.id);
  if (!user) throw new AppError('This account no longer exists.', 401);
  // Reject tokens issued before a password change or "log out all devices" action
  if ((payload.tv ?? 0) !== (user.tokenVersion ?? 0)) {
    throw new AppError('Your session has been signed out. Please log in again.', 401);
  }
  // A password reset signs out every session that started before it
  if (user.passwordChangedAt && payload.iat < Math.floor(user.passwordChangedAt.getTime() / 1000)) {
    throw new AppError('Your password was changed. Please log in again.', 401);
  }
  req.user = user;
  next();
});
