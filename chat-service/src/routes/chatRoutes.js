const express = require('express');
const { body } = require('express-validator');
const {
  createChat,
  getUserChats,
  getMessages,
  deleteMessage,
  editMessage,
  leaveChat,
  deleteChat,
  uploadGroupAvatar,
  deleteGroupAvatar,
  addMember,
  kickMember
} = require('../controllers/chatController');
const { authenticate } = require('../middleware/auth');
const upload = require('../middleware/upload');

const router = express.Router();

router.post('/chats', authenticate, [
  body('type').isIn(['direct', 'group']),
  body('members').isArray()
], createChat);

router.get('/chats', authenticate, getUserChats);

router.get('/chats/:chatId/messages', authenticate, getMessages);

router.post('/chats/:chatId/avatar', authenticate, upload.single('avatar'), uploadGroupAvatar);

router.delete('/chats/:chatId/avatar', authenticate, deleteGroupAvatar);

router.post('/chats/:chatId/members', authenticate, [
  body('userId').notEmpty()
], addMember);

router.delete('/chats/:chatId/members/:userId', authenticate, kickMember);

router.delete('/chats/:chatId/leave', authenticate, leaveChat);

router.delete('/chats/:chatId', authenticate, deleteChat);

router.delete('/messages/:messageId', authenticate, deleteMessage);

router.put('/messages/:messageId', authenticate, [
  body('ciphertexts').isObject()
], editMessage);

module.exports = router;
