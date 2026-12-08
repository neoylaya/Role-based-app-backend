const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const cors = require('cors');
const path = require('path');

const app = express();
// Hosting platforms (e.g. Render) provide PORT and JWT_SECRET as environment variables.
const PORT = process.env.PORT || 3000;
const SECRET_KEY = process.env.JWT_SECRET || 'dev-only-secret-change-me';

app.use(cors({
  origin: ['http://127.0.0.1:5500', 'http://localhost:5500']
}));

app.use(express.json());

// Serve the frontend from the same server, so the hosted version is one URL.
// Only these three files are public (not server.js or node_modules).
const sendPage = file => (req, res) => res.sendFile(path.join(__dirname, file));
app.get('/', sendPage('index.html'));
app.get('/script.js', sendPage('script.js'));
app.get('/style.css', sendPage('style.css'));

// In-memory "database"
let users = [];

// Pre-hash passwords for demo
users.push({ id: 1, username: 'admin', password: bcrypt.hashSync('admin123', 10), role: 'admin' });
users.push({ id: 2, username: 'alice', password: bcrypt.hashSync('user123', 10), role: 'user' });

// POST /api/register
app.post('/api/register', async (req, res) => {
  // Public sign-up always creates a regular user; any "role" in the body is ignored.
  const { username, password } = req.body;
  const role = 'user';
  if (!username || !password) {
    return res.status(400).json({ error: 'Username and password required' });
  }
  const existing = users.find(u => u.username === username);
  if (existing) {
    return res.status(409).json({ error: 'User already exists' });
  }
  const hashedPassword = await bcrypt.hash(password, 10);
  const newUser = { id: users.length + 1, username, password: hashedPassword, role };
  users.push(newUser);
  res.status(201).json({ message: 'User registered', username, role });
});

// POST /api/login
app.post('/api/login', async (req, res) => {
  const { username, password } = req.body;
  const user = users.find(u => u.username === username);
  if (!user || !await bcrypt.compare(password, user.password)) {
    return res.status(401).json({ error: 'Invalid credentials' });
  }
  const token = jwt.sign(
    { id: user.id, username: user.username, role: user.role },
    SECRET_KEY,
    { expiresIn: '1h' }
  );
  res.json({ token, user: { username: user.username, role: user.role } });
});

// GET /api/profile (protected)
app.get('/api/profile', authenticateToken, (req, res) => {
  res.json({ user: req.user });
});

// GET /api/admin/dashboard (admin only)
app.get('/api/admin/dashboard', authenticateToken, authorizeRole('admin'), (req, res) => {
  res.json({ message: 'Welcome to admin dashboard!', data: 'Secret admin info' });
});

// GET /api/content/guest (public)
app.get('/api/content/guest', (req, res) => {
  res.json({ message: 'Public content for all visitors' });
});

// MIDDLEWARE
function authenticateToken(req, res, next) {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];
  if (!token) {
    return res.status(401).json({ error: 'Access token required' });
  }
  jwt.verify(token, SECRET_KEY, (err, user) => {
    if (err) return res.status(403).json({ error: 'Invalid or expired token' });
    req.user = user;
    next();
  });
}

function authorizeRole(role) {
  return (req, res, next) => {
    if (req.user.role !== role) {
      return res.status(403).json({ error: 'Access denied: Access token required' });
    }
    next();
  };
}

// Start server
app.listen(PORT, () => {
  console.log(`Backend running on port ${PORT}`);
  console.log('Try logging in with:');
  console.log('  - Admin: email = admin@gmail.com, password = admin123');
  console.log('  - User:  email = alice@gmail.com, password = user123');
});