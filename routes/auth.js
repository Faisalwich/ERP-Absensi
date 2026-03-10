// ============================================================
// routes/auth.js
// File ini menangani semua rute yang berkaitan dengan
// autentikasi: Login dan Logout
// ============================================================

const express = require('express');
const router  = express.Router();
const bcrypt  = require('bcrypt');
const db      = require('../database/db'); // Ambil koneksi database

// ----------------------------------------------------------
// RUTE: GET /login
// Menampilkan halaman form login
// ----------------------------------------------------------
router.get('/login', (req, res) => {
  // Jika sudah login, langsung redirect ke dashboard yang sesuai
  if (req.session.user) {
    return req.session.user.role === 'admin'
      ? res.redirect('/admin/dashboard')
      : res.redirect('/karyawan/absen');
  }
  // Render halaman login (file: views/auth/login.ejs)
  // Kirim variabel 'error' kosong dulu (akan diisi jika login gagal)
  res.render('auth/login', { title: 'Login', error: null });
});

// ----------------------------------------------------------
// RUTE: POST /login
// Memproses data dari form login yang dikirim user
// ----------------------------------------------------------
router.post('/login', (req, res) => {
  // Ambil NIK dan password dari form yang dikirim
  const { nik, password } = req.body;

  // Validasi: pastikan NIK dan password tidak kosong
  if (!nik || !password) {
    return res.render('auth/login', {
      title: 'Login',
      error: 'NIK dan Password tidak boleh kosong.'
    });
  }

  // Cari karyawan di database berdasarkan NIK
  // Menggunakan prepared statement untuk mencegah SQL Injection
  const karyawan = db.prepare(`
    SELECT * FROM karyawan WHERE nik = ? AND aktif = 1
  `).get(nik);

  // Jika NIK tidak ditemukan di database
  if (!karyawan) {
    return res.render('auth/login', {
      title: 'Login',
      error: 'NIK tidak ditemukan atau akun tidak aktif.'
    });
  }

  // Bandingkan password yang diketik dengan hash di database
  // bcrypt.compareSync(passwordPolos, passwordHash)
  const passwordCocok = bcrypt.compareSync(password, karyawan.password);

  if (!passwordCocok) {
    return res.render('auth/login', {
      title: 'Login',
      error: 'Password salah. Silakan coba lagi.'
    });
  }

  // ✅ Login BERHASIL!
  // Simpan data user ke dalam session (seperti "mengingat" siapa yang login)
  // JANGAN simpan password ke session meskipun sudah di-hash
  req.session.user = {
    id    : karyawan.id,
    nik   : karyawan.nik,
    nama  : karyawan.nama,
    posisi: karyawan.posisi,
    role  : karyawan.role
  };

  // Arahkan ke halaman yang sesuai dengan role-nya
  if (karyawan.role === 'admin') {
    res.redirect('/admin/dashboard');
  } else {
    res.redirect('/karyawan/absen');
  }
});

// ----------------------------------------------------------
// RUTE: GET /logout
// Menghapus session dan mengeluarkan user
// ----------------------------------------------------------
router.get('/logout', (req, res) => {
  // Hapus seluruh data session user ini
  req.session.destroy((err) => {
    if (err) {
      console.error('Error saat logout:', err);
    }
    // Redirect ke halaman login setelah session dihapus
    res.redirect('/login');
  });
});

module.exports = router;
