const express = require('express');
const { body } = require('express-validator');
const {
  getProfile,
  updatePublicKey,
  searchUsers,
  getPublicKeys,
  setOnlineStatus,
  getAllUsers
} = require('../controllers/userController');
const { uploadAvatar, deleteAvatar } = require('../controllers/avatarController');
const { saveKeyBackup, getKeyBackup, deleteKeyBackup } = require('../controllers/keyBackupController');
const { authenticate } = require('../middleware/auth');
const upload = require('../middleware/upload');
const User = require('../models/User');

const router = express.Router();

router.get('/', authenticate, getAllUsers);

router.post('/sync', authenticate, async (req, res) => {
  try {
    const { id, username, publicKey } = req.body;

    const user = await User.createOrUpdate(id, username, publicKey);

    res.json(user);
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: "Sync failed" });
  }
});

router.get('/search', authenticate, searchUsers);

router.get('/profile', authenticate, getProfile);

router.get('/:id/public-key', authenticate, async (req, res) => {
  try {
    const user = await User.findById(req.params.id);
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    let publicKey = null;
    if (user.public_key) {
      try {
        publicKey = JSON.parse(user.public_key);
      } catch (e) {
        console.error('Failed to parse public key:', e);
      }
    }

    res.json({ publicKey });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Internal server error' });
  }
});

router.get('/profile/:id', authenticate, getProfile);

router.put('/public-key', authenticate, [
  body('publicKey').notEmpty()
], updatePublicKey);

router.get('/search', authenticate, searchUsers);

router.post('/public-keys', authenticate, getPublicKeys);

router.put('/status', authenticate, setOnlineStatus);

// Avatar routes
router.post('/avatar', authenticate, upload.single('avatar'), uploadAvatar);
router.delete('/avatar', authenticate, deleteAvatar);

// Key backup routes
router.post('/key-backup', authenticate, saveKeyBackup);
router.get('/key-backup', authenticate, getKeyBackup);
router.delete('/key-backup', authenticate, deleteKeyBackup);

module.exports = router;
