require('dotenv').config();
const express = require('express');
const cors = require('cors');
const userRoutes = require('./routes/userRoutes');
const pool = require('./config/database');

const app = express();
const PORT = process.env.PORT || 3002;

app.use(cors());
app.use(express.json());

app.use('/api/users', userRoutes);

app.get('/health', (req, res) => {
  res.json({ status: 'ok', service: 'user-service' });
});

const initDatabase = async () => {
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY,
        username VARCHAR(30) UNIQUE NOT NULL,
        public_key TEXT,
        avatar_url TEXT,
        online_status BOOLEAN DEFAULT false,
        last_seen TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        encrypted_private_key TEXT,
        key_backup_salt TEXT
      );
      CREATE INDEX IF NOT EXISTS idx_users_username ON users(username);
      CREATE INDEX IF NOT EXISTS idx_users_online_status ON users(online_status);

      -- Добавляем колонку avatar_url если её нет (для существующих баз данных)
      DO $$
      BEGIN
        IF NOT EXISTS (SELECT 1 FROM information_schema.columns
                      WHERE table_name='users' AND column_name='avatar_url') THEN
          ALTER TABLE users ADD COLUMN avatar_url TEXT;
        END IF;
      END $$;

      -- Добавляем колонки для key backup если их нет
      DO $$
      BEGIN
        IF NOT EXISTS (SELECT 1 FROM information_schema.columns
                      WHERE table_name='users' AND column_name='encrypted_private_key') THEN
          ALTER TABLE users ADD COLUMN encrypted_private_key TEXT;
        END IF;
        IF NOT EXISTS (SELECT 1 FROM information_schema.columns
                      WHERE table_name='users' AND column_name='key_backup_salt') THEN
          ALTER TABLE users ADD COLUMN key_backup_salt TEXT;
        END IF;
      END $$;
    `);
    console.log('User database initialized');
  } catch (error) {
    console.error('Database initialization error:', error);
    process.exit(1);
  }
};

const startServer = async () => {
  await initDatabase();
  app.listen(PORT, () => {
    console.log(`User service running on port ${PORT}`);
  });
};

startServer();
