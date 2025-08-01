import express from 'express';
import bodyParser from 'body-parser';
import dotenv from 'dotenv';
import sql from 'mssql';
import nodemailer from 'nodemailer';
import path from 'path';
import { fileURLToPath } from 'url';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));
app.use(bodyParser.urlencoded({ extended: false }));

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

const pool = new sql.ConnectionPool(dbConfig);
const poolConnect = pool.connect();

const transporter = nodemailer.createTransport({
  service: 'gmail',
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASS,
  },
});

function generateOTP() {
  return Math.floor(100000 + Math.random() * 900000).toString();
}
app.get('/debug-db', async (req, res) => {
  try {
    await poolConnect;
    const result = await pool.request().query('SELECT DB_NAME() AS dbName');
    res.send(`Connected to database: ${result.recordset[0].dbName}`);
  } catch (err) {
    res.send('Error: ' + err.message);
  }
});
app.get('/', (req, res) => {
  res.render('index');
});

app.post('/send-otp', async (req, res) => {
  const { email } = req.body;

  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailRegex.test(email)) {
    return res.send('<h3 style="color: red;">Invalid email format ❌</h3>');
  }

  try {
    await poolConnect;

    const checkUser = await pool.request()
      .input('email', sql.VarChar, email)
      .query(`SELECT * FROM dbo.RegisteredUsers WHERE email = @email`);

    if (checkUser.recordset.length === 0) {
      return res.send('<h3 style="color: orange;">Email not registered ⚠️</h3>');
    }

    const otp = generateOTP();
    const expiry = new Date(Date.now() + 5 * 60000);

    await pool.request()
      .input('email', sql.VarChar, email)
      .query(`DELETE FROM EmailVerification WHERE email = @email`);

    await pool.request()
      .input('email', sql.VarChar, email)
      .input('otp', sql.VarChar, otp)
      .input('expiry', sql.DateTime, expiry)
      .query(`INSERT INTO EmailVerification (email, otp, otp_expires_at) VALUES (@email, @otp, @expiry)`);

    await transporter.sendMail({
      from: `"Samskruthi" <${process.env.EMAIL_USER}>`,
      to: email,
      subject: 'OTP Verification',
      html: `<p>Your OTP is <b>${otp}</b>. It is valid for 5 minutes.</p>`,
    });

    res.render('verify', { email });
  } catch (err) {
    res.send('Error: ' + err.message);
  }
});

app.post('/verify-otp', async (req, res) => {
  const { email, otp } = req.body;

  try {
    await poolConnect;

    const result = await pool.request()
      .input('email', sql.VarChar, email)
      .input('otp', sql.VarChar, otp)
      .query(`SELECT * FROM EmailVerification WHERE email = @email AND otp = @otp`);

    const record = result.recordset[0];

    if (record && new Date(record.otp_expires_at) > new Date()) {
      await pool.request()
        .input('email', sql.VarChar, email)
        .query(`UPDATE EmailVerification SET is_verified = 1 WHERE email = @email`);

      res.send('<h2>Email Verified Successfully ✅</h2>');
    } else {
      res.send('<h2>Invalid or Expired OTP ❌</h2>');
    }
  } catch (err) {
    res.send('Error verifying OTP: ' + err.message);
  }
});

app.listen(5000, () => console.log('🚀 Server running on http://localhost:5000'));
