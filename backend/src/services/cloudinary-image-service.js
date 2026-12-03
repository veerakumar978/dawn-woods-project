const cloudinary = require('cloudinary').v2;

function createCloudinaryImageService(config, client = cloudinary) {
  client.config({
    cloud_name: config.CLOUDINARY_CLOUD_NAME,
    api_key: config.CLOUDINARY_API_KEY,
    api_secret: config.CLOUDINARY_API_SECRET,
    secure: true,
  });

  return {
    uploadImage(buffer) {
      return new Promise((resolve, reject) => {
        const upload = client.uploader.upload_stream({
          folder: config.CLOUDINARY_PRODUCT_IMAGES_FOLDER,
          resource_type: 'image',
          allowed_formats: ['jpg', 'jpeg', 'png', 'webp'],
          unique_filename: true,
          use_filename: false,
          overwrite: false,
        }, (error, result) => {
          if (error) return reject(error);
          if (!result) return reject(new Error('Cloudinary returned no result.'));
          return resolve({
            secureUrl: result.secure_url,
            publicId: result.public_id,
          });
        });
        upload.end(buffer);
      });
    },

    async deleteImage(publicId) {
      const result = await client.uploader.destroy(publicId, {
        resource_type: 'image',
        invalidate: true,
      });
      if (result?.result !== 'ok' && result?.result !== 'not found') {
        throw new Error('Cloudinary deletion did not complete.');
      }
    },
  };
}

module.exports = { createCloudinaryImageService };
