const express = require('express');
const { v4: uuidv4 } = require('uuid');
const { body, param, validationResult } = require('express-validator');
const { authenticate } = require('../middleware/auth');
const store = require('../models/store');

const router = express.Router();

// All routes require authentication
router.use(authenticate);

// GET /api/tasks — list all tasks for authenticated user
router.get('/', (req, res) => {
  const { status, priority, search } = req.query;
  let tasks = store.tasks.filter(t => t.userId === req.user.id);

  if (status) tasks = tasks.filter(t => t.status === status);
  if (priority) tasks = tasks.filter(t => t.priority === priority);
  if (search) {
    const q = search.toLowerCase();
    tasks = tasks.filter(t => t.title.toLowerCase().includes(q) || (t.description || '').toLowerCase().includes(q));
  }

  // Sort by createdAt desc
  tasks.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

  res.json({
    success: true,
    data: { tasks, total: tasks.length }
  });
});

// GET /api/tasks/:id
router.get('/:id',
  param('id').isUUID().withMessage('Invalid task ID'),
  (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ success: false, errors: errors.array() });

    const task = store.tasks.find(t => t.id === req.params.id && t.userId === req.user.id);
    if (!task) return res.status(404).json({ success: false, message: 'Task not found' });

    res.json({ success: true, data: { task } });
  }
);

// POST /api/tasks
router.post('/',
  [
    body('title').trim().notEmpty().withMessage('Title is required'),
    body('description').optional().trim(),
    body('priority').optional().isIn(['low', 'medium', 'high']).withMessage('Priority must be low, medium, or high'),
    body('dueDate').optional().isISO8601().withMessage('Due date must be a valid date'),
  ],
  (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ success: false, errors: errors.array() });

    const task = {
      id: uuidv4(),
      userId: req.user.id,
      title: req.body.title,
      description: req.body.description || '',
      priority: req.body.priority || 'medium',
      status: 'todo',
      dueDate: req.body.dueDate || null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    store.tasks.push(task);
    res.status(201).json({ success: true, message: 'Task created', data: { task } });
  }
);

// PUT /api/tasks/:id
router.put('/:id',
  [
    param('id').isUUID().withMessage('Invalid task ID'),
    body('title').optional().trim().notEmpty().withMessage('Title cannot be empty'),
    body('description').optional().trim(),
    body('priority').optional().isIn(['low', 'medium', 'high']),
    body('status').optional().isIn(['todo', 'in-progress', 'done']),
    body('dueDate').optional({ nullable: true }).isISO8601().withMessage('Due date must be a valid date'),
  ],
  (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ success: false, errors: errors.array() });

    const idx = store.tasks.findIndex(t => t.id === req.params.id && t.userId === req.user.id);
    if (idx === -1) return res.status(404).json({ success: false, message: 'Task not found' });

    const { title, description, priority, status, dueDate } = req.body;
    const task = store.tasks[idx];
    if (title !== undefined) task.title = title;
    if (description !== undefined) task.description = description;
    if (priority !== undefined) task.priority = priority;
    if (status !== undefined) task.status = status;
    if (dueDate !== undefined) task.dueDate = dueDate;
    task.updatedAt = new Date().toISOString();

    res.json({ success: true, message: 'Task updated', data: { task } });
  }
);

// DELETE /api/tasks/:id
router.delete('/:id',
  param('id').isUUID().withMessage('Invalid task ID'),
  (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ success: false, errors: errors.array() });

    const idx = store.tasks.findIndex(t => t.id === req.params.id && t.userId === req.user.id);
    if (idx === -1) return res.status(404).json({ success: false, message: 'Task not found' });

    store.tasks.splice(idx, 1);
    res.json({ success: true, message: 'Task deleted' });
  }
);

module.exports = router;
