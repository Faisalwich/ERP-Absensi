// ============================================================
// middleware/authMiddleware.js
// "Middleware" adalah fungsi yang berjalan di ANTARA request
// dari browser dan response dari server.
//
// File ini berisi 3 penjaga (guard):
// 1. isLoggedIn    → Cek apakah user sudah login
// 2. isAdmin       → Cek apakah user adalah admin
// 3. isKaryawan    → Cek apakah user adalah karyawan biasa
// ============================================================

// ----------------------------------------------------------
// GUARD 1: Pastikan user sudah login
// Dipakai di semua halaman yang butuh login
// ----------------------------------------------------------
function isLoggedIn(req, res, next) {
  // req.session.user diisi saat proses login berhasil
  if (req.session && req.session.user) {
    // User sudah login → lanjutkan ke halaman yang dituju
    return next();
  }
  // Belum login → redirect ke halaman login
  res.redirect('/login');
}

// ----------------------------------------------------------
// GUARD 2: Pastikan user adalah ADMIN
// Dipakai di semua halaman panel admin
// ----------------------------------------------------------
function isAdmin(req, res, next) {
  if (req.session && req.session.user && req.session.user.role === 'admin') {
    // Sudah login DAN role-nya admin → lanjutkan
    return next();
  }
  // Bukan admin → tampilkan error 403 (Forbidden)
  res.status(403).send(`
    <h2>⛔ Akses Ditolak</h2>
    <p>Halaman ini hanya bisa diakses oleh Admin.</p>
    <a href="/">Kembali ke Beranda</a>
  `);
}

// ----------------------------------------------------------
// GUARD 3: Pastikan user adalah KARYAWAN biasa
// Dipakai di halaman absensi karyawan
// ----------------------------------------------------------
function isKaryawan(req, res, next) {
  if (req.session && req.session.user && req.session.user.role === 'karyawan') {
    return next();
  }
  res.status(403).send(`
    <h2>⛔ Akses Ditolak</h2>
    <p>Halaman ini hanya bisa diakses oleh Karyawan.</p>
    <a href="/">Kembali ke Beranda</a>
  `);
}

// Ekspor semua fungsi agar bisa dipakai di file routes
module.exports = { isLoggedIn, isAdmin, isKaryawan };
