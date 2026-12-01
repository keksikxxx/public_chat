const express = require('express');
const { body } = require('express-validator');
const { register, login, verify } = require('../controllers/authController');
const { authenticate } = require('../middleware/auth');

const router = express.Router();

router.post('/register',
  [
    body('username').trim().isLength({ min: 3, max: 30 }).matches(/^[a-zA-Z0-9_]+$/),
    body('password').isLength({ min: 6 })
  ],
  register
);

router.post('/login',
  [
    body('username').trim().notEmpty(),
    body('password').notEmpty()
  ],
  login
);

router.get('/verify', authenticate, verify);

module.exports = router;
