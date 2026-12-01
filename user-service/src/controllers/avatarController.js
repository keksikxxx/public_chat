const User = require('../models/User');
const avatarService = require('../services/avatarService');
const axios = require('axios');

const CHAT_SERVICE_URL = process.env.CHAT_SERVICE_URL || 'http://chat-service:3003';

const uploadAvatar = async (req, res) => {
  try {
    console.log('Upload avatar request received');
    console.log('User ID:', req.user.id);
    console.log('File:', req.file ? { size: req.file.size, mimetype: req.file.mimetype } : 'No file');

    if (!req.file) {
      return res.status(400).json({ error: 'No file uploaded' });
    }

    const userId = req.user.id;

    // Проверяем размер файла (макс 5MB)
    if (req.file.size > 5 * 1024 * 1024) {
      return res.status(400).json({ error: 'File size must be less than 5MB' });
    }

    // Проверяем тип файла
    const allowedMimeTypes = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'];
    if (!allowedMimeTypes.includes(req.file.mimetype)) {
      return res.status(400).json({ error: 'Only image files are allowed (JPEG, PNG, GIF, WebP)' });
    }

    // Получаем текущего пользователя
    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    console.log('Current user:', { id: user.id, username: user.username, currentAvatar: user.avatar_url });

    // Удаляем старую аватарку если есть
    if (user.avatar_url) {
      console.log('Deleting old avatar:', user.avatar_url);
      await avatarService.deleteAvatar(user.avatar_url);
    }

    // Загружаем новую аватарку
    console.log('Uploading new avatar to S3...');
    const avatarUrl = await avatarService.uploadAvatar(
      req.file.buffer,
      req.file.mimetype,
      userId
    );

    console.log('Avatar uploaded to S3:', avatarUrl);

    // Обновляем URL в базе данных
    const updatedUser = await User.updateAvatar(userId, avatarUrl);

    console.log('Avatar URL updated in database:', updatedUser);

    // Отправляем событие через chat-service для обновления у других пользователей
    try {
      await axios.post(`${CHAT_SERVICE_URL}/api/internal/avatar-updated`, {
        userId: userId,
        avatarUrl: avatarUrl
      });
      console.log('Avatar update event sent to chat-service');
    } catch (error) {
      console.error('Failed to send avatar update event:', error.message);
      // Не бросаем ошибку, так как аватарка уже загружена
    }

    res.json({
      message: 'Avatar uploaded successfully',
      avatarUrl: updatedUser.avatar_url
    });
  } catch (error) {
    console.error('Upload avatar error:', error);
    res.status(500).json({ error: 'Internal server error', details: error.message });
  }
};

const deleteAvatar = async (req, res) => {
  try {
    const userId = req.user.id;

    // Получаем текущего пользователя
    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    // Удаляем аватарку из S3
    if (user.avatar_url) {
      await avatarService.deleteAvatar(user.avatar_url);
    }

    // Удаляем URL из базы данных
    await User.updateAvatar(userId, null);

    res.json({ message: 'Avatar deleted successfully' });
  } catch (error) {
    console.error('Delete avatar error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

module.exports = {
  uploadAvatar,
  deleteAvatar
};
