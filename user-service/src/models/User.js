const pool = require('../config/database');

class User {
  static async createOrUpdate(id, username, publicKey = null) {
    const result = await pool.query(
      `INSERT INTO users (id, username, public_key, created_at)
       VALUES ($1, $2, $3, NOW())
       ON CONFLICT (id) DO UPDATE
       SET username = EXCLUDED.username, public_key = COALESCE(EXCLUDED.public_key, users.public_key)
       RETURNING id, username, public_key, avatar_url, online_status, last_seen, created_at`,
      [id, username, publicKey]
    );
    return result.rows[0];
  }

    static async getAll() {
    const result = await pool.query(
      `SELECT id, username, public_key, avatar_url, online_status, last_seen, created_at
      FROM users
      ORDER BY username ASC`
    );
    return result.rows;
  }

  static async updatePublicKey(userId, publicKey) {
    const result = await pool.query(
      'UPDATE users SET public_key = $1 WHERE id = $2 RETURNING id, username, public_key, avatar_url, online_status',
      [publicKey, userId]
    );
    return result.rows[0];
  }

  static async updateAvatar(userId, avatarUrl) {
    const result = await pool.query(
      'UPDATE users SET avatar_url = $1 WHERE id = $2 RETURNING id, username, avatar_url',
      [avatarUrl, userId]
    );
    return result.rows[0];
  }

  static async setOnlineStatus(userId, isOnline) {
    const result = await pool.query(
      'UPDATE users SET online_status = $1, last_seen = NOW() WHERE id = $2 RETURNING id, username, avatar_url, online_status, last_seen',
      [isOnline, userId]
    );
    return result.rows[0];
  }

  static async findById(id) {
    const result = await pool.query(
      'SELECT id, username, public_key, avatar_url, online_status, last_seen, created_at FROM users WHERE id = $1',
      [id]
    );
    return result.rows[0];
  }

  static async findByUsername(username) {
    const result = await pool.query(
      'SELECT id, username, public_key, avatar_url, online_status, last_seen, created_at FROM users WHERE username ILIKE $1',
      [username]
    );
    return result.rows[0];
  }

  static async searchUsers(query, limit = 20) {
    const result = await pool.query(
      `SELECT id, username, public_key, avatar_url, online_status, last_seen
       FROM users
       WHERE username ILIKE $1
       ORDER BY online_status DESC, username ASC
       LIMIT $2`,
      [`%${query}%`, limit]
    );
    return result.rows;
  }

  static async getPublicKeys(userIds) {
    const result = await pool.query(
      'SELECT id, username, public_key, avatar_url FROM users WHERE id = ANY($1)',
      [userIds]
    );
    return result.rows;
  }

  static async saveKeyBackup(userId, encryptedKey, salt) {
    const result = await pool.query(
      'UPDATE users SET encrypted_private_key = $1, key_backup_salt = $2 WHERE id = $3 RETURNING id, username',
      [encryptedKey, salt, userId]
    );
    return result.rows[0];
  }

  static async getKeyBackup(userId) {
    const result = await pool.query(
      'SELECT encrypted_private_key, key_backup_salt FROM users WHERE id = $1',
      [userId]
    );
    return result.rows[0];
  }

  static async deleteKeyBackup(userId) {
    const result = await pool.query(
      'UPDATE users SET encrypted_private_key = NULL, key_backup_salt = NULL WHERE id = $1 RETURNING id',
      [userId]
    );
    return result.rows[0];
  }
}

module.exports = User;
