const pool = require('../config/database');

class Chat {
  static async create(type, creatorId, name = null) {
    const result = await pool.query(
      'INSERT INTO chats (type, name, created_by, created_at, is_group) VALUES ($1, $2, $3, NOW(), $4) RETURNING id, type, name, created_by, created_at, is_group, avatar_url',
      [type, name, creatorId, type === 'group']
    );
    return result.rows[0];
  }

  static async findById(chatId) {
    const result = await pool.query(
      'SELECT id, type, name, created_by, created_at, is_group, avatar_url FROM chats WHERE id = $1',
      [chatId]
    );
    return result.rows[0];
  }

  static async updateAvatar(chatId, avatarUrl) {
    const result = await pool.query(
      'UPDATE chats SET avatar_url = $1 WHERE id = $2 RETURNING id, avatar_url',
      [avatarUrl, chatId]
    );
    return result.rows[0];
  }

  static async addMember(chatId, userId, role = 'member') {
    const result = await pool.query(
      'INSERT INTO chat_members (chat_id, user_id, role, joined_at) VALUES ($1, $2, $3, NOW()) ON CONFLICT (chat_id, user_id) DO NOTHING RETURNING chat_id, user_id, role',
      [chatId, userId, role]
    );
    return result.rows[0];
  }

  static async getMemberRole(chatId, userId) {
    const result = await pool.query(
      'SELECT role FROM chat_members WHERE chat_id = $1 AND user_id = $2',
      [chatId, userId]
    );
    return result.rows[0]?.role;
  }

  static async getMembers(chatId) {
    const result = await pool.query(
      'SELECT user_id FROM chat_members WHERE chat_id = $1',
      [chatId]
    );
    return result.rows.map(r => r.user_id);
  }

  static async isMember(chatId, userId) {
    const result = await pool.query(
      'SELECT 1 FROM chat_members WHERE chat_id = $1 AND user_id = $2',
      [chatId, userId]
    );
    return result.rows.length > 0;
  }

  static async getUserChats(userId) {
    const result = await pool.query(
      `SELECT c.id, c.type, c.name, c.created_by, c.created_at, c.is_group, c.avatar_url,
              (SELECT json_agg(user_id) FROM chat_members WHERE chat_id = c.id) as members
       FROM chats c
       INNER JOIN chat_members cm ON c.id = cm.chat_id
       WHERE cm.user_id = $1
       ORDER BY c.created_at DESC`,
      [userId]
    );
    return result.rows;
  }

  static async findDirectChat(userId1, userId2) {
    const result = await pool.query(
      `SELECT c.id, c.type, c.name, c.created_by, c.created_at, c.is_group, c.avatar_url
       FROM chats c
       WHERE c.type = 'direct'
       AND EXISTS (SELECT 1 FROM chat_members WHERE chat_id = c.id AND user_id = $1)
       AND EXISTS (SELECT 1 FROM chat_members WHERE chat_id = c.id AND user_id = $2)
       AND (SELECT COUNT(*) FROM chat_members WHERE chat_id = c.id) = 2`,
      [userId1, userId2]
    );
    return result.rows[0];
  }

  static async removeMember(chatId, userId) {
    const result = await pool.query(
      'DELETE FROM chat_members WHERE chat_id = $1 AND user_id = $2 RETURNING chat_id, user_id',
      [chatId, userId]
    );
    return result.rows[0];
  }

  static async deleteChat(chatId) {
    const result = await pool.query(
      'DELETE FROM chats WHERE id = $1 RETURNING id',
      [chatId]
    );
    return result.rows[0];
  }
}

module.exports = Chat;
