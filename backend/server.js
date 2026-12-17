const express = require('express');
const cors = require('cors');
const fs = require('fs');
const path = require('path');
const sqlite3 = require('sqlite3').verbose();

const app = express();
const PORT = process.env.PORT || 3000;

const DATA_DIR = path.join(__dirname, 'data');
const DB_PATH = path.join(DATA_DIR, 'quabid.db');
const FRONTEND_DIR = path.join(__dirname, '..', 'frontend');

if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

const db = new sqlite3.Database(DB_PATH, (err) => {
  if (err) {
    console.error('Failed to connect to SQLite:', err.message);
    process.exit(1);
  }
  console.log('Connected to SQLite database at:', DB_PATH);
});

db.serialize(() => {
  db.run(`
    CREATE TABLE IF NOT EXISTS service_requests (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      service TEXT NOT NULL,
      full_name TEXT NOT NULL,
      email TEXT NOT NULL,
      phone TEXT NOT NULL,
      requested_at TEXT,
      created_at TEXT NOT NULL
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS contact_messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT NOT NULL,
      subject TEXT NOT NULL,
      message TEXT NOT NULL,
      submitted_at TEXT,
      created_at TEXT NOT NULL
    )
  `);
});

app.use(cors());
app.use(express.json());
app.use(express.static(FRONTEND_DIR));

const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// POST: Request Service
app.post('/api/service-requests', (req, res) => {
  const service = String(req.body.service || '').trim();
  const fullName = String(req.body.fullName || req.body.name || '').trim();
  const email = String(req.body.email || '').trim();
  const phone = String(req.body.phone || '').trim();
  const requestedAt = req.body.requestedAt ? String(req.body.requestedAt) : null;

  if (!service || !fullName || !emailRegex.test(email) || phone.length < 7) {
    return res.status(400).json({
      success: false,
      message: 'Please provide a valid service, full name, email address, and phone number.'
    });
  }

  const createdAt = new Date().toISOString();
  const sql = `
    INSERT INTO service_requests (service, full_name, email, phone, requested_at, created_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `;

  db.run(sql, [service, fullName, email, phone, requestedAt, createdAt], function (err) {
    if (err) {
      console.error('SQLite insert error (service_requests):', err.message);
      return res.status(500).json({
        success: false,
        message: 'Could not save service request to database.'
      });
    }

    return res.status(201).json({
      success: true,
      message: 'Service request saved.',
      data: {
        id: this.lastID,
        service,
        name: fullName,
        fullName,
        email,
        phone,
        requestedAt,
        createdAt
      }
    });
  });
});

// POST: Contact Us
app.post('/api/contact-messages', (req, res) => {
  const name = String(req.body.name || '').trim();
  const email = String(req.body.email || '').trim();
  const subject = String(req.body.subject || 'General Inquiry').trim() || 'General Inquiry';
  const message = String(req.body.message || '').trim();
  const submittedAt = req.body.submittedAt ? String(req.body.submittedAt) : null;

  if (!name || !emailRegex.test(email) || !message) {
    return res.status(400).json({
      success: false,
      message: 'Please provide your name, a valid email address, and a message.'
    });
  }

  const createdAt = new Date().toISOString();
  const sql = `
    INSERT INTO contact_messages (name, email, subject, message, submitted_at, created_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `;

  db.run(sql, [name, email, subject, message, submittedAt, createdAt], function (err) {
    if (err) {
      console.error('SQLite insert error (contact_messages):', err.message);
      return res.status(500).json({
        success: false,
        message: 'Could not save contact message to database.'
      });
    }

    return res.status(201).json({
      success: true,
      message: 'Contact message saved.',
      data: {
        id: this.lastID,
        name,
        email,
        subject,
        message,
        submittedAt,
        createdAt
      }
    });
  });
});

// GET: View saved SQLite records
app.get('/api/submissions', (req, res) => {
  db.all('SELECT * FROM service_requests ORDER BY id DESC', [], (err, serviceRequests) => {
    if (err) {
      return res.status(500).json({ success: false, message: err.message });
    }
    db.all('SELECT * FROM contact_messages ORDER BY id DESC', [], (err2, contactMessages) => {
      if (err2) {
        return res.status(500).json({ success: false, message: err2.message });
      }
      return res.json({
        success: true,
        serviceRequests,
        contactMessages
      });
    });
  });
});


const ADMIN_KEY = process.env.ADMIN_KEY || 'quabid-admin-2026';

function requireAdminAuth(req, res, next) {
  const providedKey = req.header('x-admin-key') || req.query.key;
  if (!providedKey || providedKey !== ADMIN_KEY) {
    return res.status(401).json({
      success: false,
      message: 'Unauthorized: invalid or missing admin key.'
    });
  }
  next();
}

// GET: Protected admin view of all database records
app.get('/api/admin/submissions', requireAdminAuth, (req, res) => {
  db.all('SELECT * FROM service_requests ORDER BY id DESC', [], (err, serviceRequests) => {
    if (err) {
      return res.status(500).json({ success: false, message: err.message });
    }
    db.all('SELECT * FROM contact_messages ORDER BY id DESC', [], (err2, contactMessages) => {
      if (err2) {
        return res.status(500).json({ success: false, message: err2.message });
      }
      return res.json({
        success: true,
        serviceRequests,
        contactMessages
      });
    });
  });
});

// Optional: Serve /admin directly
app.get('/admin', (req, res) => {
  res.sendFile(path.join(FRONTEND_DIR, 'admin.html'));
});


// Clean shutdown
process.on('SIGINT', () => {
  db.close((err) => {
    if (err) {
      console.error('Error closing SQLite database:', err.message);
    }
    process.exit(0);
  });
});

app.listen(PORT, () => {
  console.log(`Server running at http://localhost:${PORT}`);
});