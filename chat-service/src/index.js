require('dotenv').config();
const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');
const chatRoutes = require('./routes/chatRoutes');
const internalRoutes = require('./routes/internalRoutes');
const { setupSocketHandlers } = require('./socket/handlers');
const pool = require('./config/database');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: process.env.CORS_ORIGIN || '*',
    methods: ['GET', 'POST']
  },
  maxHttpBufferSize: 10e6, // 10MB для длинных зашифрованных сообщений
  pingTimeout: 60000
});

const PORT = process.env.PORT || 3003;

app.use(cors());
app.use(express.json({ limit: '10mb' })); // Увеличиваем лимит для длинных сообщений
app.use(express.urlencoded({ limit: '10mb', extended: true }));

// Добавляем io в req для использования в контроллерах
app.use((req, res, next) => {
  req.io = io;
  next();
});

app.use('/api', chatRoutes);
app.use('/api/internal', internalRoutes);

app.get('/health', (req, res) => {
  res.json({ status: 'ok', service: 'chat-service' });
});

setupSocketHandlers(io);

const initDatabase = async () => {
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS chats (
        id SERIAL PRIMARY KEY,
        type VARCHAR(10) NOT NULL CHECK (type IN ('direct', 'group')),
        name VARCHAR(255),
        is_group BOOLEAN DEFAULT false,
        avatar_url TEXT,
        created_by INTEGER NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS chat_members (
        chat_id INTEGER NOT NULL REFERENCES chats(id) ON DELETE CASCADE,
        user_id INTEGER NOT NULL,
        role VARCHAR(20) DEFAULT 'member' CHECK (role IN ('creator', 'member')),
        joined_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY (chat_id, user_id)
      );

      CREATE TABLE IF NOT EXISTS messages (
        id SERIAL PRIMARY KEY,
        chat_id INTEGER NOT NULL REFERENCES chats(id) ON DELETE CASCADE,
        sender_id INTEGER NOT NULL,
        ciphertexts TEXT NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );

      CREATE INDEX IF NOT EXISTS idx_chat_members_user_id ON chat_members(user_id);
      CREATE INDEX IF NOT EXISTS idx_chat_members_chat_id ON chat_members(chat_id);
      CREATE INDEX IF NOT EXISTS idx_messages_chat_id ON messages(chat_id);
      CREATE INDEX IF NOT EXISTS idx_messages_created_at ON messages(created_at);

      -- Добавляем недостающие колонки если их нет (для существующих баз данных)
      DO $$
      BEGIN
        IF NOT EXISTS (SELECT 1 FROM information_schema.columns
                      WHERE table_name='chats' AND column_name='name') THEN
          ALTER TABLE chats ADD COLUMN name VARCHAR(255);
        END IF;

        IF NOT EXISTS (SELECT 1 FROM information_schema.columns
                      WHERE table_name='chats' AND column_name='is_group') THEN
          ALTER TABLE chats ADD COLUMN is_group BOOLEAN DEFAULT false;
          UPDATE chats SET is_group = (type = 'group');
        END IF;

        IF NOT EXISTS (SELECT 1 FROM information_schema.columns
                      WHERE table_name='chats' AND column_name='avatar_url') THEN
          ALTER TABLE chats ADD COLUMN avatar_url TEXT;
        END IF;

        IF NOT EXISTS (SELECT 1 FROM information_schema.columns
                      WHERE table_name='chat_members' AND column_name='role') THEN
          ALTER TABLE chat_members ADD COLUMN role VARCHAR(20) DEFAULT 'member' CHECK (role IN ('creator', 'member'));
          -- Set creator role for existing chat creators
          UPDATE chat_members cm
          SET role = 'creator'
          FROM chats c
          WHERE cm.chat_id = c.id
            AND cm.user_id = c.created_by
            AND c.is_group = true;
        END IF;
      END $$;

      -- Fix ciphertexts column type for long messages
      DO $$
      BEGIN
        IF EXISTS (
          SELECT 1 FROM information_schema.columns
          WHERE table_name='messages' AND column_name='ciphertexts' AND data_type='jsonb'
        ) THEN
          ALTER TABLE messages ALTER COLUMN ciphertexts TYPE TEXT USING ciphertexts::TEXT;
        END IF;
      END $$;
    `);
    console.log('Chat database initialized');
  } catch (error) {
    console.error('Database initialization error:', error);
    process.exit(1);
  }
};

const startServer = async () => {
  await initDatabase();
  server.listen(PORT, () => {
    console.log(`Chat service running on port ${PORT}`);
  });
};

startServer();
