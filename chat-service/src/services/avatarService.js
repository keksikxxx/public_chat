const { PutObjectCommand, DeleteObjectCommand } = require('@aws-sdk/client-s3');
const { s3Client, S3_BUCKET } = require('../config/s3');
const crypto = require('crypto');

class AvatarService {
  /**
   * Загружает аватарку группового чата в S3
   * @param {Buffer} fileBuffer - буфер файла
   * @param {string} mimetype - MIME тип файла
   * @param {string} chatId - ID чата
   * @returns {Promise<string>} URL загруженного файла
   */
  async uploadGroupAvatar(fileBuffer, mimetype, chatId) {
    // Генерируем уникальное имя файла
    const fileExtension = mimetype.split('/')[1];
    const fileName = `group-avatars/${chatId}-${crypto.randomBytes(8).toString('hex')}.${fileExtension}`;

    console.log('Uploading group avatar to S3:', { bucket: S3_BUCKET, fileName, mimetype });

    const command = new PutObjectCommand({
      Bucket: S3_BUCKET,
      Key: fileName,
      Body: fileBuffer,
      ContentType: mimetype,
    });

    await s3Client.send(command);

    // Формируем публичный URL для Selectel
    let avatarUrl;
    if (process.env.S3_PUBLIC_URL) {
      // Используем кастомный публичный URL (например, CDN)
      avatarUrl = `${process.env.S3_PUBLIC_URL}/${fileName}`;
    } else {
      // Стандартный формат для Selectel
      const region = process.env.S3_REGION || 'ru-1';
      avatarUrl = `https://${S3_BUCKET}.s3.${region}.storage.selcloud.ru/${fileName}`;
    }

    console.log('Group avatar uploaded:', { fileName, avatarUrl });
    return avatarUrl;
  }

  /**
   * Удаляет аватарку группового чата из S3
   * @param {string} avatarUrl - URL аватарки
   */
  async deleteGroupAvatar(avatarUrl) {
    if (!avatarUrl) return;

    try {
      // Извлекаем имя файла из URL
      const urlParts = avatarUrl.split('/');
      const fileName = urlParts.slice(-2).join('/'); // group-avatars/chatId-hash.ext

      const command = new DeleteObjectCommand({
        Bucket: S3_BUCKET,
        Key: fileName,
      });

      await s3Client.send(command);
      console.log('Group avatar deleted from S3:', fileName);
    } catch (error) {
      console.error('Error deleting group avatar from S3:', error);
      // Не бросаем ошибку, чтобы не блокировать удаление из БД
    }
  }
}

module.exports = new AvatarService();
