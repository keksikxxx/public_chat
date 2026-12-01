const Chat = require('../models/Chat');
const Message = require('../models/Message');
const { validationResult } = require('express-validator');
const axios = require('axios');
const avatarService = require('../services/avatarService');

const USER_SERVICE_URL = process.env.USER_SERVICE_URL || 'http://user-service:3002';

// Функция для получения информации о пользователях
async function getUsersInfo(userIds, token) {
  if (!userIds || userIds.length === 0) {
    return [];
  }

  if (!token) {
    console.error('No token provided to getUsersInfo');
    return userIds.map(id => ({ id: String(id), username: 'Unknown' }));
  }

  try {
    // Всегда добавляем Bearer, так как токен приходит без него
    const authHeader = `Bearer ${token}`;

    console.log('Fetching users info for IDs:', userIds);
    const response = await axios.post(
      `${USER_SERVICE_URL}/api/users/public-keys`,
      { userIds },
      { headers: { Authorization: authHeader } }
    );

    console.log('Users info response:', response.data);
    const publicKeys = response.data.publicKeys || {};
    const result = userIds.map(id => {
      // Пробуем найти по числу и по строке
      const userInfo = publicKeys[id] || publicKeys[String(id)] || publicKeys[Number(id)];
      console.log(`User ${id}: found info =`, userInfo);
      return {
        id: String(id),
        username: userInfo?.username || 'Unknown',
        avatarUrl: userInfo?.avatarUrl || userInfo?.avatar_url || undefined
      };
    });
    console.log('Final users info:', result);
    return result;
  } catch (error) {
    console.error('Failed to fetch users info:', error.message);
    console.error('Token was:', token ? 'present' : 'missing');
    return userIds.map(id => ({ id: String(id), username: 'Unknown' }));
  }
}

const createChat = async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { type, members, name } = req.body;
    console.log('Creating chat with:', { type, members, name });

    if (type !== 'direct' && type !== 'group') {
      return res.status(400).json({ error: 'Type must be "direct" or "group"' });
    }

    if (!Array.isArray(members) || members.length === 0) {
      return res.status(400).json({ error: 'Members array is required' });
    }

    if (type === 'direct') {
      if (members.length !== 1) {
        return res.status(400).json({ error: 'Direct chat must have exactly 1 other member' });
      }

      const existingChat = await Chat.findDirectChat(req.user.id, members[0]);
      if (existingChat) {
        const allMembers = await Chat.getMembers(existingChat.id);
        const membersInfo = await getUsersInfo(allMembers, req.token);

        return res.json({
          message: 'Direct chat already exists',
          id: existingChat.id,
          name: existingChat.name,
          isGroup: false,
          members: membersInfo
        });
      }
    }

    const chatName = type === 'group' ? (name || 'Group Chat') : null;
    console.log('Creating chat with name:', chatName);
    const chat = await Chat.create(type, req.user.id, chatName);
    console.log('Chat created:', chat);

    // Add creator with 'creator' role for group chats
    const creatorRole = type === 'group' ? 'creator' : 'member';
    await Chat.addMember(chat.id, req.user.id, creatorRole);

    for (const memberId of members) {
      if (memberId !== req.user.id) {
        await Chat.addMember(chat.id, memberId, 'member');
      }
    }

    const allMembers = await Chat.getMembers(chat.id);
    const membersInfo = await getUsersInfo(allMembers, req.token);

    res.status(201).json({
      message: 'Chat created successfully',
      id: chat.id,
      name: chat.name,
      isGroup: chat.type === 'group',
      members: membersInfo,
      createdAt: chat.created_at,
      createdBy: chat.created_by,
      avatarUrl: chat.avatar_url
    });
  } catch (error) {
    console.error('Create chat error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

const getUserChats = async (req, res) => {
  try {
    const chats = await Chat.getUserChats(req.user.id);

    const chatsWithDetails = await Promise.all(
      chats.map(async (chat) => {
        const lastMessage = await Message.getLastMessage(chat.id);
        const membersInfo = await getUsersInfo(chat.members || [], req.token);

        return {
          id: chat.id,
          name: chat.name,
          isGroup: chat.type === 'group',
          members: membersInfo,
          lastMessage: lastMessage ? {
            id: lastMessage.id,
            senderId: lastMessage.sender_id,
            ciphertext: lastMessage.ciphertexts,
            createdAt: lastMessage.created_at
          } : null,
          createdAt: chat.created_at,
          createdBy: chat.created_by,
          avatarUrl: chat.avatar_url
        };
      })
    );

    res.json({ chats: chatsWithDetails });
  } catch (error) {
    console.error('Get user chats error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

const getMessages = async (req, res) => {
  try {
    const { chatId } = req.params;
    const { limit, before } = req.query;

    const isMember = await Chat.isMember(chatId, req.user.id);
    if (!isMember) {
      return res.status(403).json({ error: 'Not a member of this chat' });
    }

    const messages = await Message.getMessages(
      chatId,
      parseInt(limit) || 50,
      before ? parseInt(before) : null
    );

    res.json({
      messages: messages.map(m => ({
        id: m.id,
        chatId: m.chat_id,
        senderId: m.sender_id,
        ciphertexts: m.ciphertexts,
        createdAt: m.created_at
      }))
    });
  } catch (error) {
    console.error('Get messages error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

const deleteMessage = async (req, res) => {
  try {
    const { messageId } = req.params;

    const message = await Message.findById(messageId);
    if (!message) {
      return res.status(404).json({ error: 'Message not found' });
    }

    // Проверяем, что пользователь - отправитель сообщения
    if (message.sender_id !== req.user.id) {
      return res.status(403).json({ error: 'You can only delete your own messages' });
    }

    const chatId = message.chat_id;
    await Message.delete(messageId);

    console.log('Message deleted, emitting event to chat room:', chatId);
    // Отправляем событие через сокет
    req.io.to(`chat_${chatId}`).emit('message:deleted', {
      id: messageId,
      chatId: chatId
    });
    console.log('Event emitted');

    res.json({ message: 'Message deleted successfully' });
  } catch (error) {
    console.error('Delete message error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

const editMessage = async (req, res) => {
  try {
    const { messageId } = req.params;
    const { ciphertexts } = req.body;

    if (!ciphertexts || typeof ciphertexts !== 'object') {
      return res.status(400).json({ error: 'Ciphertexts object is required' });
    }

    const message = await Message.findById(messageId);
    if (!message) {
      return res.status(404).json({ error: 'Message not found' });
    }

    // Проверяем, что пользователь - отправитель сообщения
    if (message.sender_id !== req.user.id) {
      return res.status(403).json({ error: 'You can only edit your own messages' });
    }

    const updatedMessage = await Message.update(messageId, JSON.stringify(ciphertexts));

    const messageData = {
      id: updatedMessage.id,
      chatId: updatedMessage.chat_id,
      senderId: updatedMessage.sender_id,
      ciphertexts: updatedMessage.ciphertexts,
      createdAt: updatedMessage.created_at,
      edited: true
    };

    // Отправляем событие через сокет
    req.io.to(`chat_${updatedMessage.chat_id}`).emit('message:edited', messageData);

    res.json(messageData);
  } catch (error) {
    console.error('Edit message error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

const leaveChat = async (req, res) => {
  try {
    const { chatId } = req.params;

    const isMember = await Chat.isMember(chatId, req.user.id);
    if (!isMember) {
      return res.status(403).json({ error: 'Not a member of this chat' });
    }

    await Chat.removeMember(chatId, req.user.id);

    // Уведомляем других участников о выходе
    req.io.to(`chat_${chatId}`).emit('member:left', {
      chatId,
      userId: req.user.id
    });

    res.json({ message: 'Left chat successfully' });
  } catch (error) {
    console.error('Leave chat error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

const deleteChat = async (req, res) => {
  try {
    const { chatId } = req.params;

    const chat = await Chat.findById(chatId);
    if (!chat) {
      return res.status(404).json({ error: 'Chat not found' });
    }

    // Получаем список всех участников до удаления
    const members = await Chat.getMembers(chatId);

    // Проверяем права на удаление
    if (chat.type === 'group') {
      // Для групповых чатов - только создатель может удалить
      if (chat.created_by !== req.user.id) {
        return res.status(403).json({ error: 'Only chat creator can delete the chat' });
      }
    } else {
      // Для личных чатов - любой участник может удалить
      const isMember = await Chat.isMember(chatId, req.user.id);
      if (!isMember) {
        return res.status(403).json({ error: 'Not a member of this chat' });
      }
    }

    await Chat.deleteChat(chatId);

    console.log(`Chat ${chatId} deleted, notifying members:`, members);

    // Уведомляем всех участников об удалении чата
    // Отправляем в комнату чата и глобально
    const deleteEvent = { chatId };
    req.io.to(`chat_${chatId}`).emit('chat:deleted', deleteEvent);
    req.io.emit('chat:deleted', deleteEvent);

    res.json({ message: 'Chat deleted successfully' });
  } catch (error) {
    console.error('Delete chat error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

const uploadGroupAvatar = async (req, res) => {
  try {
    const { chatId } = req.params;

    console.log('=== Upload Group Avatar ===');
    console.log('Chat ID:', chatId);
    console.log('User ID:', req.user?.id);
    console.log('File:', req.file ? 'present' : 'missing');

    const chat = await Chat.findById(chatId);
    if (!chat) {
      console.log('Chat not found');
      return res.status(404).json({ error: 'Chat not found' });
    }

    console.log('Chat found:', { id: chat.id, type: chat.type, is_group: chat.is_group });

    if (chat.type !== 'group' && !chat.is_group) {
      console.log('Not a group chat');
      return res.status(400).json({ error: 'Only group chats can have avatars' });
    }

    const isMember = await Chat.isMember(chatId, req.user.id);
    if (!isMember) {
      console.log('User is not a member');
      return res.status(403).json({ error: 'Not a member of this chat' });
    }

    if (!req.file) {
      console.log('No file in request');
      return res.status(400).json({ error: 'No file uploaded' });
    }

    console.log('File details:', {
      mimetype: req.file.mimetype,
      size: req.file.size,
      buffer: req.file.buffer ? 'present' : 'missing'
    });

    // Удаляем старую аватарку если есть
    if (chat.avatar_url) {
      console.log('Deleting old avatar:', chat.avatar_url);
      await avatarService.deleteGroupAvatar(chat.avatar_url);
    }

    // Загружаем новую аватарку через сервис
    console.log('Uploading new avatar to S3...');
    const avatarUrl = await avatarService.uploadGroupAvatar(
      req.file.buffer,
      req.file.mimetype,
      chatId
    );

    console.log('Avatar uploaded successfully:', avatarUrl);

    await Chat.updateAvatar(chatId, avatarUrl);

    req.io.to(`chat_${chatId}`).emit('chat:avatar-updated', {
      chatId,
      avatarUrl,
    });

    console.log('=== Upload Complete ===');
    res.json({ avatarUrl });
  } catch (error) {
    console.error('=== Upload Group Avatar Error ===');
    console.error('Error:', error);
    console.error('Stack:', error.stack);
    res.status(500).json({ error: 'Internal server error', details: error.message });
  }
};

const deleteGroupAvatar = async (req, res) => {
  try {
    const { chatId } = req.params;

    const chat = await Chat.findById(chatId);
    if (!chat) {
      return res.status(404).json({ error: 'Chat not found' });
    }

    if (chat.type !== 'group' && !chat.is_group) {
      return res.status(400).json({ error: 'Only group chats can have avatars' });
    }

    const isMember = await Chat.isMember(chatId, req.user.id);
    if (!isMember) {
      return res.status(403).json({ error: 'Not a member of this chat' });
    }

    if (chat.avatar_url) {
      await avatarService.deleteGroupAvatar(chat.avatar_url);
    }

    await Chat.updateAvatar(chatId, null);

    req.io.to(`chat_${chatId}`).emit('chat:avatar-updated', {
      chatId,
      avatarUrl: null,
    });

    res.json({ message: 'Avatar deleted successfully' });
  } catch (error) {
    console.error('Delete group avatar error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

const addMember = async (req, res) => {
  try {
    const { chatId } = req.params;
    const { userId } = req.body;

    if (!userId) {
      return res.status(400).json({ error: 'userId is required' });
    }

    const chat = await Chat.findById(chatId);
    if (!chat) {
      return res.status(404).json({ error: 'Chat not found' });
    }

    if (!chat.is_group) {
      return res.status(400).json({ error: 'Can only add members to group chats' });
    }

    const isMember = await Chat.isMember(chatId, req.user.id);
    if (!isMember) {
      return res.status(403).json({ error: 'Not a member of this chat' });
    }

    const isAlreadyMember = await Chat.isMember(chatId, userId);
    if (isAlreadyMember) {
      return res.status(400).json({ error: 'User is already a member' });
    }

    await Chat.addMember(chatId, userId, 'member');

    const allMembers = await Chat.getMembers(chatId);
    const membersInfo = await getUsersInfo(allMembers, req.token);

    console.log('Add member - allMembers:', allMembers);
    console.log('Add member - membersInfo:', membersInfo);
    console.log('Add member - membersInfo is array:', Array.isArray(membersInfo));

    req.io.to(`chat_${chatId}`).emit('member:added', {
      chatId,
      userId,
      members: membersInfo,
    });

    res.json({ message: 'Member added successfully', members: membersInfo || [] });
  } catch (error) {
    console.error('Add member error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

const kickMember = async (req, res) => {
  try {
    const { chatId, userId } = req.params;

    const chat = await Chat.findById(chatId);
    if (!chat) {
      return res.status(404).json({ error: 'Chat not found' });
    }

    if (!chat.is_group) {
      return res.status(400).json({ error: 'Can only kick members from group chats' });
    }

    // Check if requester is the creator
    const requesterRole = await Chat.getMemberRole(chatId, req.user.id);
    if (requesterRole !== 'creator') {
      return res.status(403).json({ error: 'Only chat creator can kick members' });
    }

    if (String(userId) === String(req.user.id)) {
      return res.status(400).json({ error: 'Cannot kick yourself' });
    }

    const isMember = await Chat.isMember(chatId, userId);
    if (!isMember) {
      return res.status(400).json({ error: 'User is not a member' });
    }

    await Chat.removeMember(chatId, userId);

    const allMembers = await Chat.getMembers(chatId);
    const membersInfo = await getUsersInfo(allMembers, req.token);

    req.io.to(`chat_${chatId}`).emit('member:kicked', {
      chatId,
      userId,
      members: membersInfo,
    });

    res.json({ message: 'Member kicked successfully', members: membersInfo });
  } catch (error) {
    console.error('Kick member error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

module.exports = {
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
  kickMember,
};
