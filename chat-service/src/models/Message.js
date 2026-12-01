const pool = require('../config/database');

class Message {
  static async create(chatId, senderId, ciphertexts) {
    // Store as TEXT to support long encrypted messages
    const ciphertextsStr = typeof ciphertexts === 'string' ? ciphertexts : JSON.stringify(ciphertexts);
    const result = await pool.query(
      'INSERT INTO messages (chat_id, sender_id, ciphertexts, created_at) VALUES ($1, $2, $3, NOW()) RETURNING id, chat_id, sender_id, ciphertexts, created_at',
      [chatId, senderId, ciphertextsStr]
    );
    const row = result.rows[0];
    // Parse ciphertexts back to object for API response
    if (row && typeof row.ciphertexts === 'string') {
      row.ciphertexts = JSON.parse(row.ciphertexts);
    }
    return row;
  }

  static async getMessages(chatId, limit = 50, before = null) {
    let query;
    let params;

    if (before) {
      query = `SELECT id, chat_id, sender_id, ciphertexts, created_at
               FROM messages
               WHERE chat_id = $1 AND id < $2
               ORDER BY id DESC
               LIMIT $3`;
      params = [chatId, before, limit];
    } else {
      query = `SELECT id, chat_id, sender_id, ciphertexts, created_at
               FROM messages
               WHERE chat_id = $1
               ORDER BY id DESC
               LIMIT $2`;
      params = [chatId, limit];
    }

    const result = await pool.query(query, params);
    // Parse ciphertexts back to object for API response
    const messages = result.rows.map(row => {
      if (typeof row.ciphertexts === 'string') {
        row.ciphertexts = JSON.parse(row.ciphertexts);
      }
      return row;
    });
    return messages.reverse();
  }

  static async getLastMessage(chatId) {
    const result = await pool.query(
      'SELECT id, chat_id, sender_id, ciphertexts, created_at FROM messages WHERE chat_id = $1 ORDER BY id DESC LIMIT 1',
      [chatId]
    );
    const row = result.rows[0];
    // Parse ciphertexts back to object for API response
    if (row && typeof row.ciphertexts === 'string') {
      row.ciphertexts = JSON.parse(row.ciphertexts);
    }
    return row;
  }

  static async findById(messageId) {
    const result = await pool.query(
      'SELECT id, chat_id, sender_id, ciphertexts, created_at FROM messages WHERE id = $1',
      [messageId]
    );
    const row = result.rows[0];
    // Parse ciphertexts back to object for API response
    if (row && typeof row.ciphertexts === 'string') {
      row.ciphertexts = JSON.parse(row.ciphertexts);
    }
    return row;
  }

  static async delete(messageId) {
    const result = await pool.query(
      'DELETE FROM messages WHERE id = $1 RETURNING id',
      [messageId]
    );
    return result.rows[0];
  }

  static async update(messageId, ciphertexts) {
    // Store as TEXT to support long encrypted messages
    const ciphertextsStr = typeof ciphertexts === 'string' ? ciphertexts : JSON.stringify(ciphertexts);
    const result = await pool.query(
      'UPDATE messages SET ciphertexts = $1 WHERE id = $2 RETURNING id, chat_id, sender_id, ciphertexts, created_at',
      [ciphertextsStr, messageId]
    );
    const row = result.rows[0];
    // Parse ciphertexts back to object for API response
    if (row && typeof row.ciphertexts === 'string') {
      row.ciphertexts = JSON.parse(row.ciphertexts);
    }
    return row;
  }
}

module.exports = Message;
