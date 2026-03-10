// app.js - File utama aplikasi ERP Absensi

const express = require('express');
const session = require('express-session');
const path    = require('path');

const authRoutes     = require('./routes/auth');
const adminRoutes    = require('./routes/admin');
const karyawanRoutes = require('./routes/karyawan');

require('./database/db');

const app  = express();
const PORT = process.env.PORT || 3000;

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));
app.set('layout', false);

app.use(express.urlencoded({ extended: true }));
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

app.use(session({
  secret: 'erp-absensi-secret-key-ganti-ini-nanti',
  resave: false,
  saveUninitialized: false,
  cookie: { secure: false, maxAge: 8 * 60 * 60 * 1000 }
}));

// Kirim data user ke semua halaman otomatis
app.use((req, res, next) => {
  res.locals.user = req.session.user || null;
  next();
});

app.use('/', authRoutes);
app.use('/admin', adminRoutes);
app.use('/karyawan', karyawanRoutes);

app.get('/', (req, res) => {
  if (!req.session.user) return res.redirect('/login');
  if (req.session.user.role === 'admin') {
    res.redirect('/admin/dashboard');
  } else {
    res.redirect('/karyawan/absen');
  }
});

app.use((req, res) => {
  res.status(404).render('auth/login', {
    title: 'Halaman Tidak Ditemukan',
    error: `Halaman "${req.path}" tidak ditemukan.`
  });
});

app.listen(PORT, () => {
  console.log(`\n🚀 Server berjalan di http://localhost:${PORT}\n`);
});
