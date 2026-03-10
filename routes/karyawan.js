// routes/karyawan.js - Semua rute untuk halaman karyawan

const express = require('express');
const router  = express.Router();
const bcrypt  = require('bcrypt');
const path    = require('path');
const fs      = require('fs');
const db      = require('../database/db');
const { isKaryawan } = require('../middleware/authMiddleware');

router.use(isKaryawan);

// Fungsi bantu: simpan foto Base64 ke file .jpg di folder uploads
function simpanFotoBase64(base64String, namaFile) {
  try {
    if (!base64String) return null;
    const base64Data = base64String.replace(/^data:image\/\w+;base64,/, '');
    const buffer     = Buffer.from(base64Data, 'base64');
    const folder     = path.join(__dirname, '../uploads');
    if (!fs.existsSync(folder)) fs.mkdirSync(folder, { recursive: true });
    fs.writeFileSync(path.join(folder, namaFile), buffer);
    return namaFile;
  } catch (err) {
    console.error('Gagal simpan foto:', err);
    return null;
  }
}

// HALAMAN ABSEN
router.get('/absen', (req, res) => {
  const today          = new Date().toISOString().slice(0, 10);
  const karyawanId     = req.session.user.id;
  const absensiHariIni = db.prepare('SELECT * FROM absensi WHERE karyawan_id=? AND tanggal=?').get(karyawanId, today);
  const setting        = db.prepare("SELECT nilai FROM pengaturan WHERE kunci='jam_masuk'").get();
  const jamMasuk       = setting ? setting.nilai : '08:00';
  res.render('karyawan/absen', { title: 'Absensi', absensiHariIni, jamMasuk, today });
});

// CLOCK-IN
router.post('/clock-in', (req, res) => {
  const karyawanId  = req.session.user.id;
  const today       = new Date().toISOString().slice(0, 10);
  const jamSekarang = new Date().toTimeString().slice(0, 8);

  const sudahAbsen = db.prepare('SELECT id FROM absensi WHERE karyawan_id=? AND tanggal=?').get(karyawanId, today);
  if (sudahAbsen) return res.redirect('/karyawan/absen?error=Kamu+sudah+Clock-In+hari+ini');

  const namaFoto     = `selfie_${karyawanId}_in_${Date.now()}.jpg`;
  const fotoDisimpan = simpanFotoBase64(req.body.foto_base64, namaFoto);
  const setting      = db.prepare("SELECT nilai FROM pengaturan WHERE kunci='jam_masuk'").get();
  const batasJam     = (setting ? setting.nilai : '08:00') + ':00';
  const status       = jamSekarang > batasJam ? 'terlambat' : 'hadir';

  db.prepare('INSERT INTO absensi (karyawan_id,tanggal,jam_masuk,foto_masuk,status) VALUES (?,?,?,?,?)')
    .run(karyawanId, today, jamSekarang, fotoDisimpan, status);

  const pesan = status === 'terlambat'
    ? `Clock-In jam ${jamSekarang} - Kamu terlambat!`
    : `Clock-In jam ${jamSekarang} - Tepat waktu!`;
  res.redirect('/karyawan/absen?success=' + encodeURIComponent(pesan));
});

// CLOCK-OUT
router.post('/clock-out', (req, res) => {
  const karyawanId  = req.session.user.id;
  const today       = new Date().toISOString().slice(0, 10);
  const jamSekarang = new Date().toTimeString().slice(0, 8);

  const absensiHariIni = db.prepare('SELECT * FROM absensi WHERE karyawan_id=? AND tanggal=? AND jam_keluar IS NULL').get(karyawanId, today);
  if (!absensiHariIni) return res.redirect('/karyawan/absen?error=Belum+Clock-In+atau+sudah+Clock-Out');

  const namaFoto     = `selfie_${karyawanId}_out_${Date.now()}.jpg`;
  const fotoDisimpan = simpanFotoBase64(req.body.foto_base64, namaFoto);

  db.prepare('UPDATE absensi SET jam_keluar=?,foto_keluar=? WHERE id=?').run(jamSekarang, fotoDisimpan, absensiHariIni.id);
  res.redirect('/karyawan/absen?success=' + encodeURIComponent(`Clock-Out jam ${jamSekarang}. Sampai jumpa!`));
});

// RIWAYAT
router.get('/riwayat', (req, res) => {
  const karyawanId = req.session.user.id;
  const bulan      = req.query.bulan || new Date().toISOString().slice(0, 7);
  const riwayat    = db.prepare(`
    SELECT * FROM absensi WHERE karyawan_id=? AND strftime('%Y-%m',tanggal)=? ORDER BY tanggal DESC
  `).all(karyawanId, bulan);
  const ringkasan = {
    hadir    : riwayat.filter(a => a.status==='hadir').length,
    terlambat: riwayat.filter(a => a.status==='terlambat').length,
    izin     : riwayat.filter(a => a.status==='izin').length,
    sakit    : riwayat.filter(a => a.status==='sakit').length,
    alpa     : riwayat.filter(a => a.status==='alpa').length,
  };
  res.render('karyawan/riwayat', { title: 'Riwayat Absensi', riwayat, ringkasan, bulan });
});

// GANTI PASSWORD - Tampilkan form
router.get('/ganti-password', (req, res) => {
  res.render('karyawan/ganti-password', {
    title  : 'Ganti Password',
    success: req.query.success || null,
    error  : req.query.error   || null
  });
});

// GANTI PASSWORD - Proses
router.post('/ganti-password', (req, res) => {
  const { password_lama, password_baru, password_konfirmasi } = req.body;
  const karyawanId = req.session.user.id;

  // Validasi: password baru dan konfirmasi harus sama
  if (password_baru !== password_konfirmasi) {
    return res.redirect('/karyawan/ganti-password?error=Password+baru+dan+konfirmasi+tidak+cocok');
  }

  // Validasi: minimal 6 karakter
  if (password_baru.length < 6) {
    return res.redirect('/karyawan/ganti-password?error=Password+baru+minimal+6+karakter');
  }

  // Ambil data karyawan dari database untuk verifikasi password lama
  const karyawan = db.prepare('SELECT * FROM karyawan WHERE id=?').get(karyawanId);
  const passwordLamaCocok = bcrypt.compareSync(password_lama, karyawan.password);

  if (!passwordLamaCocok) {
    return res.redirect('/karyawan/ganti-password?error=Password+lama+salah');
  }

  // Hash password baru lalu simpan
  const hashedBaru = bcrypt.hashSync(password_baru, 10);
  db.prepare('UPDATE karyawan SET password=? WHERE id=?').run(hashedBaru, karyawanId);

  res.redirect('/karyawan/ganti-password?success=Password+berhasil+diubah');
});

module.exports = router;
