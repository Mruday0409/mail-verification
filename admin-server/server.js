// admin-server/server.js
import express from 'express';
import bodyParser from 'body-parser';
import dotenv from 'dotenv';
import sql from 'mssql';
import path from 'path';
import { fileURLToPath } from 'url';

dotenv.config();

// Path setup for ES Modules
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Express init
const app = express();

// Middleware
app.use(bodyParser.urlencoded({ extended: false }));

// View engine
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

// SQL Server Configuration
const dbConfig = {
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  server: process.env.DB_SERVER,
  port: parseInt(process.env.DB_PORT),
  database: process.env.DB_DATABASE,
  options: {
    encrypt: false,
    trustServerCertificate: true,
  },
};
console.log('🔗 Connecting to database with config:', dbConfig);
const pool = new sql.ConnectionPool(dbConfig);
const poolConnect = pool.connect();

// Routes
app.get('/', (req, res) => {
  res.redirect('/admin');
});

app.get('/admin', (req, res) => {
  res.render('admin', { message: null });
});

app.post('/admin/add-employee', async (req, res) => {
  const { email } = req.body;

  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailRegex.test(email)) {
    return res.render('admin', { message: '❌ Invalid email format' });
  }

  try {
    await poolConnect;

    const result = await pool.request()
      .input('email', sql.VarChar, email)
      .query('SELECT * FROM RegisteredUsers WHERE email = @email');

    if (result.recordset.length > 0) {
      return res.render('admin', { message: '⚠️ Email already exists' });
    }

    await pool.request()
      .input('email', sql.VarChar, email)
      .query('INSERT INTO RegisteredUsers (email) VALUES (@email)');

    return res.render('admin', { message: '✅ Email added successfully' });

  } catch (err) {
    console.error('❌ DB Error:', err.message);
    return res.render('admin', { message: '❌ Server error: ' + err.message });
  }
});

// Start server
const PORT = process.env.PORT || 5001;
app.listen(PORT, () => {
  console.log(`✅ Admin server running on http://localhost:${PORT}`);
});
