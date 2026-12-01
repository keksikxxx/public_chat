const User = require('../models/User');
const { validationResult } = require('express-validator');

const getProfile = async (req, res) => {
  try {
    const userId = req.params.id || req.user.id;
    const user = await User.findById(userId);

    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    res.json({
      id: user.id,
      username: user.username,
      publicKey: user.public_key,
      onlineStatus: user.online_status,
      lastSeen: user.last_seen
    });
  } catch (error) {
    console.error('Get profile error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

const getAllUsers = async (req, res) => {
  try {
    const users = await User.getAll();

    res.json(
      users.map(u => ({
        id: u.id,
        username: u.username,
        publicKey: u.public_key,
        onlineStatus: u.online_status,
        lastSeen: u.last_seen
      }))
    );
  } catch (e) {
    res.status(500).json({ error: "Internal server error" });
  }
};

const updatePublicKey = async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { publicKey } = req.body;
    const publicKeyStr = typeof publicKey === 'string' ? publicKey : JSON.stringify(publicKey);

    await User.createOrUpdate(req.user.id, req.user.username, publicKeyStr);
    const user = await User.updatePublicKey(req.user.id, publicKeyStr);

    res.json({
      message: 'Public key updated successfully',
      user: {
        id: user.id,
        username: user.username,
        publicKey: user.public_key
      }
    });
  } catch (error) {
    console.error('Update public key error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

const searchUsers = async (req, res) => {
  try {
    const { q, limit } = req.query;

    if (!q || q.trim().length < 2) {
      return res.status(400).json({ error: 'Query must be at least 2 characters' });
    }

    const users = await User.searchUsers(q.trim(), parseInt(limit) || 20);

    res.json({
      users: users.map(u => ({
        id: u.id,
        username: u.username,
        publicKey: u.public_key,
        onlineStatus: u.online_status,
        lastSeen: u.last_seen
      }))
    });
  } catch (error) {
    console.error('Search users error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

const getPublicKeys = async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { userIds } = req.body;

    if (!Array.isArray(userIds) || userIds.length === 0) {
      return res.status(400).json({ error: 'userIds must be a non-empty array' });
    }

    const users = await User.getPublicKeys(userIds);

    res.json({
      publicKeys: users.reduce((acc, u) => {
        acc[u.id] = {
          username: u.username,
          publicKey: u.public_key,
          avatarUrl: u.avatar_url
        };
        return acc;
      }, {})
    });
  } catch (error) {
    console.error('Get public keys error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

const setOnlineStatus = async (req, res) => {
  try {
    const { online } = req.body;
    await User.createOrUpdate(req.user.id, req.user.username);
    const user = await User.setOnlineStatus(req.user.id, online === true);

    res.json({
      message: 'Online status updated',
      onlineStatus: user.online_status
    });
  } catch (error) {
    console.error('Set online status error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

module.exports = {
  getProfile,
  updatePublicKey,
  searchUsers,
  getPublicKeys,
  setOnlineStatus,
  getAllUsers
};
