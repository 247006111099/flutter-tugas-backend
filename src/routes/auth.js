const express = require('express');
const bcrypt = require('bcryptjs');
const { v4: uuidv4 } = require('uuid');
const { body, validationResult } = require('express-validator');
const { generateAccessToken, generateRefreshToken, verifyRefreshToken } = require('../utils/jwt');
const { authenticate } = require('../middleware/auth');
const store = require('../models/store');

const router = express.Router();

// POST /api/auth/register
router.post('/register',
  [
    body('name').trim().notEmpty().withMessage('Name is required'),
    body('email').isEmail().normalizeEmail().withMessage('Valid email required'),
    body('password').isLength({ min: 6 }).withMessage('Password must be at least 6 characters'),
  ],
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ success: false, errors: errors.array() });
    }

    const { name, email, password } = req.body;

    const existing = store.users.find(u => u.email === email);
    if (existing) {
      return res.status(409).json({ success: false, message: 'Email already registered' });
    }

    const hashedPassword = await bcrypt.hash(password, 12);
    const user = {
      id: uuidv4(),
      name,
      email,
      password: hashedPassword,
      createdAt: new Date().toISOString()
    };

    store.users.push(user);

    const { password: _, ...userSafe } = user;
    res.status(201).json({
      success: true,
      message: 'User registered successfully',
      data: { user: userSafe }
    });
  }
);

// POST /api/auth/login
router.post('/login',
  [
    body('email').isEmail().normalizeEmail().withMessage('Valid email required'),
    body('password').notEmpty().withMessage('Password is required'),
  ],
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ success: false, errors: errors.array() });
    }

    const { email, password } = req.body;
    const user = store.users.find(u => u.email === email);

    if (!user) {
      return res.status(401).json({ success: false, message: 'Invalid credentials' });
    }

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(401).json({ success: false, message: 'Invalid credentials' });
    }

    const accessToken = generateAccessToken(user);
    const refreshToken = generateRefreshToken(user);
    store.refreshTokens.add(refreshToken);

    const { password: _, ...userSafe } = user;
    res.json({
      success: true,
      message: 'Login successful',
      data: {
        user: userSafe,
        accessToken,
        refreshToken
      }
    });
  }
);

// POST /api/auth/refresh
router.post('/refresh', (req, res) => {
  const { refreshToken } = req.body;

  if (!refreshToken) {
    return res.status(401).json({ success: false, message: 'Refresh token required' });
  }

  if (!store.refreshTokens.has(refreshToken)) {
    return res.status(403).json({ success: false, message: 'Invalid refresh token' });
  }

  try {
    const decoded = verifyRefreshToken(refreshToken);
    const user = store.users.find(u => u.id === decoded.id);
    if (!user) {
      return res.status(403).json({ success: false, message: 'User not found' });
    }

    const newAccessToken = generateAccessToken(user);
    res.json({
      success: true,
      data: { accessToken: newAccessToken }
    });
  } catch (err) {
    store.refreshTokens.delete(refreshToken);
    return res.status(403).json({ success: false, message: 'Refresh token expired or invalid' });
  }
});

// POST /api/auth/logout
router.post('/logout', authenticate, (req, res) => {
  const { refreshToken } = req.body;
  if (refreshToken) {
    store.refreshTokens.delete(refreshToken);
  }
  res.json({ success: true, message: 'Logged out successfully' });
});

// GET /api/auth/me
router.get('/me', authenticate, (req, res) => {
  const user = store.users.find(u => u.id === req.user.id);
  if (!user) return res.status(404).json({ success: false, message: 'User not found' });
  const { password, ...userSafe } = user;
  res.json({ success: true, data: { user: userSafe } });
});

module.exports = router;
