const express = require('express');
const cors = require('cors');
const fs = require('fs');
const path = require('path');
const { createClient } = require('@libsql/client');

const app = express();
const PORT = process.env.PORT || 3000;

const DATA_DIR = path.join(__dirname, 'data');
const LOCAL_DB_URL = `file:${path.join(DATA_DIR, 'quabid.db')}`;
const FRONTEND_DIR = path.join(__dirname, '..', 'frontend');

const dbUrl = process.env.TURSO_DATABASE_URL || LOCAL_DB_URL;

if (!process.env.TURSO_DATABASE_URL && !fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

const db = createClient({
  url: dbUrl,
  authToken: process.env.TURSO_AUTH_TOKEN,
});

async function ensureStatusColumn(tableName) {
  try {
    await db.execute(
      `ALTER TABLE ${tableName} ADD COLUMN status TEXT NOT NULL DEFAULT 'pending'`
    );
    console.log(`Added status column to ${tableName}`);
  } catch (err) {
    // Ignore error if column already exists
    if (!String(err.message).toLowerCase().includes('duplicate column')) {
      console.warn(`Column migration check (${tableName}):`, err.message);
    }
  }
}

async function initDb() {
  await db.execute(`
    CREATE TABLE IF NOT EXISTS service_requests (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      service TEXT NOT NULL,
      full_name TEXT NOT NULL,
      email TEXT NOT NULL,
      phone TEXT NOT NULL,
      requested_at TEXT,
      created_at TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending'
    )
  `);

  await db.execute(`
    CREATE TABLE IF NOT EXISTS contact_messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT NOT NULL,
      subject TEXT NOT NULL,
      message TEXT NOT NULL,
      submitted_at TEXT,
      created_at TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending'
    )
  `);

  // Safe migration for tables created before the status column existed
  await ensureStatusColumn('service_requests');
  await ensureStatusColumn('contact_messages');

  console.log(
    'Connected to database:',
    process.env.TURSO_DATABASE_URL ? 'Turso cloud SQLite' : LOCAL_DB_URL
  );
}

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.static(FRONTEND_DIR));

const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// POST: Request Service
app.post('/api/service-requests', async (req, res) => {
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
    INSERT INTO service_requests (service, full_name, email, phone, requested_at, created_at, status)
    VALUES (?, ?, ?, ?, ?, ?, 'pending')
  `;

  try {
    const result = await db.execute({
      sql,
      args: [service, fullName, email, phone, requestedAt, createdAt]
    });

    const insertedId =
      result.lastInsertRowid !== undefined ? Number(result.lastInsertRowid) : null;

    return res.status(201).json({
      success: true,
      message: 'Service request saved.',
      data: {
        id: insertedId,
        service,
        name: fullName,
        fullName,
        email,
        phone,
        requestedAt,
        createdAt,
        status: 'pending'
      }
    });
  } catch (err) {
    console.error('Turso insert error (service_requests):', err.message);
    return res.status(500).json({
      success: false,
      message: 'Could not save service request to database.'
    });
  }
});

// POST: Contact Us
app.post('/api/contact-messages', async (req, res) => {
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
    INSERT INTO contact_messages (name, email, subject, message, submitted_at, created_at, status)
    VALUES (?, ?, ?, ?, ?, ?, 'pending')
  `;

  try {
    const result = await db.execute({
      sql,
      args: [name, email, subject, message, submittedAt, createdAt]
    });

    const insertedId =
      result.lastInsertRowid !== undefined ? Number(result.lastInsertRowid) : null;

    return res.status(201).json({
      success: true,
      message: 'Contact message saved.',
      data: {
        id: insertedId,
        name,
        email,
        subject,
        message,
        submittedAt,
        createdAt,
        status: 'pending'
      }
    });
  } catch (err) {
    console.error('Turso insert error (contact_messages):', err.message);
    return res.status(500).json({
      success: false,
      message: 'Could not save contact message to database.'
    });
  }
});

async function fetchAllSubmissions() {
  const [serviceRes, messageRes] = await Promise.all([
    db.execute('SELECT * FROM service_requests ORDER BY id DESC'),
    db.execute('SELECT * FROM contact_messages ORDER BY id DESC')
  ]);

  return {
    serviceRequests: serviceRes.rows,
    contactMessages: messageRes.rows
  };
}

// GET: View saved database records
app.get('/api/submissions', async (req, res) => {
  try {
    const { serviceRequests, contactMessages } = await fetchAllSubmissions();
    return res.json({
      success: true,
      serviceRequests,
      contactMessages
    });
  } catch (err) {
    console.error('Turso query error (/api/submissions):', err.message);
    return res.status(500).json({ success: false, message: err.message });
  }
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
app.get('/api/admin/submissions', requireAdminAuth, async (req, res) => {
  try {
    const { serviceRequests, contactMessages } = await fetchAllSubmissions();
    return res.json({
      success: true,
      serviceRequests,
      contactMessages
    });
  } catch (err) {
    console.error('Turso query error (/api/admin/submissions):', err.message);
    return res.status(500).json({ success: false, message: err.message });
  }
});

// PATCH: Update status of a service request ('pending' | 'attended')
app.patch('/api/admin/service-requests/:id/status', requireAdminAuth, async (req, res) => {
  const id = Number(req.params.id);
  const status = String(req.body.status || '').toLowerCase();

  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ success: false, message: 'Invalid service request ID.' });
  }
  if (!['pending', 'attended'].includes(status)) {
    return res.status(400).json({ success: false, message: 'Status must be "pending" or "attended".' });
  }

  try {
    const result = await db.execute({
      sql: 'UPDATE service_requests SET status = ? WHERE id = ?',
      args: [status, id]
    });

    if (result.rowsAffected === 0) {
      return res.status(404).json({ success: false, message: 'Service request not found.' });
    }

    return res.json({ success: true, id, status });
  } catch (err) {
    console.error('Turso update error (service_requests):', err.message);
    return res.status(500).json({ success: false, message: 'Could not update status.' });
  }
});

// DELETE: Remove a service request
app.delete('/api/admin/service-requests/:id', requireAdminAuth, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ success: false, message: 'Invalid service request ID.' });
  }

  try {
    const result = await db.execute({
      sql: 'DELETE FROM service_requests WHERE id = ?',
      args: [id]
    });

    if (result.rowsAffected === 0) {
      return res.status(404).json({ success: false, message: 'Service request not found.' });
    }

    return res.json({ success: true, id });
  } catch (err) {
    console.error('Turso delete error (service_requests):', err.message);
    return res.status(500).json({ success: false, message: 'Could not delete service request.' });
  }
});

// PATCH: Update status of a contact message ('pending' | 'attended')
app.patch('/api/admin/contact-messages/:id/status', requireAdminAuth, async (req, res) => {
  const id = Number(req.params.id);
  const status = String(req.body.status || '').toLowerCase();

  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ success: false, message: 'Invalid contact message ID.' });
  }
  if (!['pending', 'attended'].includes(status)) {
    return res.status(400).json({ success: false, message: 'Status must be "pending" or "attended".' });
  }

  try {
    const result = await db.execute({
      sql: 'UPDATE contact_messages SET status = ? WHERE id = ?',
      args: [status, id]
    });

    if (result.rowsAffected === 0) {
      return res.status(404).json({ success: false, message: 'Contact message not found.' });
    }

    return res.json({ success: true, id, status });
  } catch (err) {
    console.error('Turso update error (contact_messages):', err.message);
    return res.status(500).json({ success: false, message: 'Could not update status.' });
  }
});

// DELETE: Remove a contact message
app.delete('/api/admin/contact-messages/:id', requireAdminAuth, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ success: false, message: 'Invalid contact message ID.' });
  }

  try {
    const result = await db.execute({
      sql: 'DELETE FROM contact_messages WHERE id = ?',
      args: [id]
    });

    if (result.rowsAffected === 0) {
      return res.status(404).json({ success: false, message: 'Contact message not found.' });
    }

    return res.json({ success: true, id });
  } catch (err) {
    console.error('Turso delete error (contact_messages):', err.message);
    return res.status(500).json({ success: false, message: 'Could not delete contact message.' });
  }
});

// Serve /admin directly
app.get('/admin', (req, res) => {
  res.sendFile(path.join(FRONTEND_DIR, 'admin.html'));
});

async function startServer() {
  try {
    await initDb();
    app.listen(PORT, () => {
      console.log(`Server running at http://localhost:${PORT}`);
    });
  } catch (err) {
    console.error('Failed to initialize database:', err.message);
    process.exit(1);
  }
}

startServer();