const { PutObjectCommand, DeleteObjectCommand, GetObjectCommand } = require('@aws-sdk/client-s3');
const { s3Client, S3_BUCKET } = require('../config/s3');
const crypto = require('crypto');

class AvatarService {
  /**
   * Загружает аватарку в S3
   * @param {Buffer} fileBuffer - буфер файла
   * @param {string} mimetype - MIME тип файла
   * @param {string} userId - ID пользователя
   * @returns {Promise<string>} URL загруженного файла
   */
  async uploadAvatar(fileBuffer, mimetype, userId) {
    // Генерируем уникальное имя файла
    const fileExtension = mimetype.split('/')[1];
    const fileName = `avatars/${userId}-${crypto.randomBytes(8).toString('hex')}.${fileExtension}`;

    console.log('Uploading to S3:', { bucket: S3_BUCKET, fileName, mimetype });

    const command = new PutObjectCommand({
      Bucket: S3_BUCKET,
      Key: fileName,
      Body: fileBuffer,
      ContentType: mimetype,
    });

    await s3Client.send(command);

    // Формируем публичный URL для Selectel
    // Проверяем, есть ли кастомный публичный домен
    let avatarUrl;
    if (process.env.S3_PUBLIC_URL) {
      // Используем кастомный публичный URL (например, CDN)
      avatarUrl = `${process.env.S3_PUBLIC_URL}/${fileName}`;
    } else {
      // Стандартный формат для Selectel
      const region = process.env.S3_REGION || 'ru-1';
      avatarUrl = `https://${S3_BUCKET}.s3.${region}.storage.selcloud.ru/${fileName}`;
    }

    console.log('Avatar uploaded:', { fileName, avatarUrl });
    return avatarUrl;
  }

  /**
   * Удаляет аватарку из S3
   * @param {string} avatarUrl - URL аватарки
   */
  async deleteAvatar(avatarUrl) {
    if (!avatarUrl) return;

    try {
      // Извлекаем имя файла из URL
      const urlParts = avatarUrl.split('/');
      const fileName = urlParts.slice(-2).join('/'); // avatars/userId-hash.ext

      const command = new DeleteObjectCommand({
        Bucket: S3_BUCKET,
        Key: fileName,
      });

      await s3Client.send(command);
    } catch (error) {
      console.error('Error deleting avatar from S3:', error);
      // Не бросаем ошибку, чтобы не блокировать удаление из БД
    }
  }
}

module.exports = new AvatarService();
