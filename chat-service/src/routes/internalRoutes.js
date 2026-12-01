const express = require('express');
const router = express.Router();

// Внутренний эндпоинт для уведомления об обновлении аватарки
router.post('/avatar-updated', (req, res) => {
  try {
    const { userId, avatarUrl } = req.body;

    console.log('Avatar updated event received:', { userId, avatarUrl });

    // Отправляем событие всем подключенным пользователям через WebSocket
    if (req.io) {
      req.io.emit('user:avatar-updated', {
        userId: String(userId),
        avatarUrl: avatarUrl
      });
      console.log('Avatar update event broadcasted to all users');
    }

    res.json({ success: true });
  } catch (error) {
    console.error('Avatar update broadcast error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

module.exports = router;
