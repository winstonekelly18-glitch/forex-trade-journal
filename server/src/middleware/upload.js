const multer = require('multer');
const { AppError } = require('../utils/errors');
const { MAX_IMAGE_BYTES } = require('../utils/constants');

module.exports = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_IMAGE_BYTES, files: 1 },
  fileFilter: (_req, file, cb) => {
    if (!['image/png', 'image/jpeg'].includes(file.mimetype)) {
      return cb(new AppError('Only PNG or JPG images are allowed.', 400, 'screenshot'));
    }
    cb(null, true);
  }
}).single('screenshot');
