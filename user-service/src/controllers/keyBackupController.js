const User = require('../models/User');

const saveKeyBackup = async (req, res) => {
  try {
    const { encryptedKey, salt } = req.body;

    if (!encryptedKey || !salt) {
      return res.status(400).json({ error: 'encryptedKey and salt are required' });
    }

    const userId = req.user.id;

    await User.saveKeyBackup(userId, encryptedKey, salt);

    res.json({
      message: 'Key backup saved successfully'
    });
  } catch (error) {
    console.error('Save key backup error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

const getKeyBackup = async (req, res) => {
  try {
    const userId = req.user.id;

    const backup = await User.getKeyBackup(userId);

    if (!backup || !backup.encrypted_private_key) {
      return res.status(404).json({ error: 'No key backup found' });
    }

    res.json({
      encryptedKey: backup.encrypted_private_key,
      salt: backup.key_backup_salt
    });
  } catch (error) {
    console.error('Get key backup error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

const deleteKeyBackup = async (req, res) => {
  try {
    const userId = req.user.id;

    await User.deleteKeyBackup(userId);

    res.json({
      message: 'Key backup deleted successfully'
    });
  } catch (error) {
    console.error('Delete key backup error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

module.exports = {
  saveKeyBackup,
  getKeyBackup,
  deleteKeyBackup
};
