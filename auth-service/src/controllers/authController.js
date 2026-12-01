const User = require('../models/User');
const { generateToken } = require('../utils/jwt');
const { validationResult } = require('express-validator');
const axios = require('axios');

const USER_SERVICE_URL = process.env.USER_SERVICE_URL || 'http://user-service:3002';

const register = async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { username, password, publicKey } = req.body;

    const existingUser = await User.findByUsername(username);
    if (existingUser) {
      return res.status(409).json({ error: 'Username already exists' });
    }

    const user = await User.create(username, password);
    const token = generateToken(user.id, user.username);

    // Синхронизация с user-service, включая публичный ключ
    let avatarUrl = null;
    try {
      const syncResponse = await axios.post(`${USER_SERVICE_URL}/api/users/sync`, {
        id: user.id,
        username: user.username,
        publicKey: publicKey ? JSON.stringify(publicKey) : null
      }, {
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });
      avatarUrl = syncResponse.data.avatar_url || null;
    } catch (syncError) {
      console.error('Failed to sync user with user-service:', syncError.message);
      // Не прерываем регистрацию, если синхронизация не удалась
    }

    res.status(201).json({
      message: 'User registered successfully',
      token,
      user: {
        id: user.id,
        username: user.username,
        avatarUrl: avatarUrl
      }
    });
  } catch (error) {
    console.error('Register error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

const login = async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { username, password } = req.body;

    const user = await User.findByUsername(username);
    if (!user) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    const isValidPassword = await User.verifyPassword(password, user.password_hash);
    if (!isValidPassword) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    const token = generateToken(user.id, user.username);

    // Синхронизация с user-service при логине и получение avatarUrl
    let avatarUrl = null;
    try {
      const syncResponse = await axios.post(`${USER_SERVICE_URL}/api/users/sync`, {
        id: user.id,
        username: user.username
      }, {
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });
      avatarUrl = syncResponse.data.avatar_url || null;
    } catch (syncError) {
      console.error('Failed to sync user with user-service:', syncError.message);
      // Не прерываем логин, если синхронизация не удалась
    }

    res.json({
      message: 'Login successful',
      token,
      user: {
        id: user.id,
        username: user.username,
        avatarUrl: avatarUrl
      }
    });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

const verify = async (req, res) => {
  try {
    const user = await User.findById(req.user.userId);
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    res.json({
      valid: true,
      user: {
        id: user.id,
        username: user.username
      }
    });
  } catch (error) {
    console.error('Verify error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

module.exports = { register, login, verify };
