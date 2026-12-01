const Chat = require('../models/Chat');
const Message = require('../models/Message');
const { verifyToken } = require('../utils/auth');

const connectedUsers = new Map();

const setupSocketHandlers = (io) => {
  io.use(async (socket, next) => {
    const token = socket.handshake.auth.token;
    if (!token) {
      return next(new Error('Authentication token required'));
    }

    const user = await verifyToken(token);
    if (!user) {
      return next(new Error('Invalid token'));
    }

    socket.user = user;
    next();
  });

  io.on('connection', (socket) => {
    console.log(`User connected: ${socket.user.username} (${socket.user.id})`);

    connectedUsers.set(socket.user.id, socket.id);
    socket.emit('connected', { userId: socket.user.id });

    // Уведомляем всех о том, что пользователь онлайн
    io.emit('user:online', { userId: String(socket.user.id) });

    // Отправляем список онлайн пользователей новому подключению
    const onlineUserIds = Array.from(connectedUsers.keys()).map(id => String(id));
    socket.emit('presence:list', { userIds: onlineUserIds });

    socket.on('join_chat', async (data) => {
      try {
        const { chatId } = data;
        console.log(`User ${socket.user.id} (${socket.user.username}) attempting to join chat_${chatId}`);
        const isMember = await Chat.isMember(chatId, socket.user.id);

        if (!isMember) {
          console.log(`User ${socket.user.id} is not a member of chat ${chatId}`);
          socket.emit('error', { message: 'Not a member of this chat' });
          return;
        }

        socket.join(`chat_${chatId}`);
        console.log(`User ${socket.user.id} successfully joined chat_${chatId}`);

        // Логируем всех участников комнаты
        const room = io.sockets.adapter.rooms.get(`chat_${chatId}`);
        console.log(`Room chat_${chatId} now has ${room ? room.size : 0} members:`, room ? Array.from(room) : []);

        socket.emit('joined_chat', { chatId });
      } catch (error) {
        console.error('Join chat error:', error);
        socket.emit('error', { message: 'Failed to join chat' });
      }
    });

    socket.on('leave_chat', (data) => {
      const { chatId } = data;
      socket.leave(`chat_${chatId}`);
      socket.emit('left_chat', { chatId });
    });

    socket.on('message:send', async (data) => {
      try {
        const { chatId, ciphertexts } = data;

        if (!ciphertexts || typeof ciphertexts !== 'object') {
          socket.emit('error', { message: 'Invalid ciphertexts format' });
          return;
        }

        const isMember = await Chat.isMember(chatId, socket.user.id);
        if (!isMember) {
          socket.emit('error', { message: 'Not a member of this chat' });
          return;
        }

        const message = await Message.create(chatId, socket.user.id, ciphertexts);

        const messageData = {
          id: message.id,
          chatId: message.chat_id,
          senderId: message.sender_id,
          ciphertexts: message.ciphertexts,
          createdAt: message.created_at
        };

        io.to(`chat_${chatId}`).emit('message:receive', messageData);
        io.emit('message:receive', messageData);
      } catch (error) {
        console.error('Send message error:', error);
        socket.emit('error', { message: 'Failed to send message' });
      }
    });

    socket.on('typing_start', async (data) => {
      try {
        const { chatId } = data;
        const isMember = await Chat.isMember(chatId, socket.user.id);

        if (isMember) {
          socket.to(`chat_${chatId}`).emit('user_typing', {
            chatId,
            userId: socket.user.id,
            username: socket.user.username
          });
        }
      } catch (error) {
        console.error('Typing start error:', error);
      }
    });

    socket.on('typing_stop', async (data) => {
      try {
        const { chatId } = data;
        const isMember = await Chat.isMember(chatId, socket.user.id);

        if (isMember) {
          socket.to(`chat_${chatId}`).emit('user_stopped_typing', {
            chatId,
            userId: socket.user.id
          });
        }
      } catch (error) {
        console.error('Typing stop error:', error);
      }
    });

    socket.on('disconnect', () => {
      console.log(`User disconnected: ${socket.user.username} (${socket.user.id})`);
      connectedUsers.delete(socket.user.id);

      // Уведомляем всех о том, что пользователь офлайн
      io.emit('user:offline', { userId: String(socket.user.id) });
    });
  });
};

module.exports = { setupSocketHandlers };
