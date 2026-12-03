const multer = require('multer');
const { ApiError } = require('../utils/api-error');

const supportedTypes = new Set(['image/jpeg', 'image/png', 'image/webp']);

function createProductImageUpload({ maxBytes }) {
  const parseMultipart = multer({
    storage: multer.memoryStorage(),
    limits: {
      fileSize: maxBytes,
      files: 1,
      fields: 0,
      parts: 1,
    },
  }).single('image');

  return (req, res, next) => {
    parseMultipart(req, res, async (error) => {
      if (error) return next(error);
      if (!req.file) {
        return next(
          new ApiError(400, 'IMAGE_REQUIRED', 'Exactly one image file is required.'),
        );
      }

      try {
        const { fileTypeFromBuffer } = await import('file-type');
        const detectedType = await fileTypeFromBuffer(req.file.buffer);
        if (!detectedType || !supportedTypes.has(detectedType.mime)) {
          return next(
            new ApiError(
              415,
              'UNSUPPORTED_IMAGE_TYPE',
              'Only JPEG, PNG, and WebP images are supported.',
            ),
          );
        }
        return next();
      } catch {
        console.error('Image signature validation failed; details redacted.');
        return next(
          new ApiError(
            500,
            'IMAGE_VALIDATION_FAILED',
            'The image could not be validated.',
          ),
        );
      }
    });
  };
}

module.exports = { createProductImageUpload };
