// routes/admin.js - Semua rute panel admin

const express = require('express');
const router  = express.Router();
const bcrypt  = require('bcrypt');
const db      = require('../database/db');
const { isAdmin }                   = require('../middleware/authMiddleware');
const { hitungPayroll, generateNIK, PTKP } = require('../middleware/payrollHelper');

router.use(isAdmin);

// ============================================================
// DASHBOARD
// ============================================================
router.get('/dashboard', (req, res) => {
  const today = new Date().toISOString().slice(0, 10);

  const totalKaryawan  = db.prepare("SELECT COUNT(*) as total FROM karyawan WHERE role='karyawan' AND aktif=1").get();
  const totalHadir     = db.prepare("SELECT COUNT(*) as total FROM absensi WHERE tanggal=? AND status IN ('hadir','terlambat')").get(today);
  const totalTerlambat = db.prepare("SELECT COUNT(*) as total FROM absensi WHERE tanggal=? AND status='terlambat'").get(today);
  const totalAlpa      = db.prepare(`
    SELECT COUNT(*) as total FROM karyawan WHERE role='karyawan' AND aktif=1
    AND id NOT IN (SELECT karyawan_id FROM absensi WHERE tanggal=?)
  `).get(today);

  const belumAbsen = db.prepare(`
    SELECT k.nama,k.posisi,k.nik FROM karyawan k
    WHERE k.role='karyawan' AND k.aktif=1
    AND k.id NOT IN (SELECT karyawan_id FROM absensi WHERE tanggal=?)
    ORDER BY k.nama ASC
  `).all(today);

  const belumClockOut = db.prepare(`
    SELECT k.nama,k.posisi,a.jam_masuk FROM absensi a
    JOIN karyawan k ON a.karyawan_id=k.id
    WHERE a.tanggal=? AND a.jam_masuk IS NOT NULL AND a.jam_keluar IS NULL
    ORDER BY a.jam_masuk ASC
  `).all(today);

  const aktivitasTerbaru = db.prepare(`
    SELECT a.*,k.nama,k.posisi FROM absensi a
    JOIN karyawan k ON a.karyawan_id=k.id
    WHERE a.tanggal=? ORDER BY a.created_at DESC LIMIT 8
  `).all(today);

  const grafik7Hari = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const tgl   = d.toISOString().slice(0, 10);
    const label = d.toLocaleDateString('id-ID', { weekday:'short', day:'numeric', month:'short' });
    const hadir     = db.prepare("SELECT COUNT(*) as total FROM absensi WHERE tanggal=? AND status IN ('hadir','terlambat')").get(tgl);
    const terlambat = db.prepare("SELECT COUNT(*) as total FROM absensi WHERE tanggal=? AND status='terlambat'").get(tgl);
    const alpa      = db.prepare(`SELECT COUNT(*) as total FROM karyawan WHERE role='karyawan' AND aktif=1 AND id NOT IN (SELECT karyawan_id FROM absensi WHERE tanggal=?)`).get(tgl);
    grafik7Hari.push({ tanggal:tgl, label, hadir:hadir.total, terlambat:terlambat.total, alpa:alpa.total });
  }

  const bulanIni = today.slice(0, 7);
  const topRajin = db.prepare(`
    SELECT k.nama,k.posisi,k.nik,
      COUNT(CASE WHEN a.status='hadir' THEN 1 END) as total_hadir_tepat,
      COUNT(CASE WHEN a.status IN ('hadir','terlambat') THEN 1 END) as total_hadir
    FROM karyawan k
    LEFT JOIN absensi a ON k.id=a.karyawan_id AND strftime('%Y-%m',a.tanggal)=?
    WHERE k.role='karyawan' AND k.aktif=1
    GROUP BY k.id ORDER BY total_hadir_tepat DESC, total_hadir DESC LIMIT 3
  `).all(bulanIni);

  const totalHariKerja  = db.prepare("SELECT COUNT(DISTINCT tanggal) as total FROM absensi WHERE strftime('%Y-%m',tanggal)=?").get(bulanIni);
  const totalHadirBulan = db.prepare("SELECT COUNT(*) as total FROM absensi WHERE strftime('%Y-%m',tanggal)=? AND status IN ('hadir','terlambat')").get(bulanIni);
  const rataKehadiran   = totalKaryawan.total > 0 && totalHariKerja.total > 0
    ? Math.round((totalHadirBulan.total / (totalKaryawan.total * totalHariKerja.total)) * 100) : 0;

  res.render('admin/dashboard', {
    title:'Dashboard', today, bulanIni,
    totalKaryawan:totalKaryawan.total, totalHadir:totalHadir.total,
    totalTerlambat:totalTerlambat.total, totalAlpa:totalAlpa.total,
    belumAbsen, belumClockOut, aktivitasTerbaru,
    grafik7Hari: JSON.stringify(grafik7Hari),
    topRajin, totalHariKerja:totalHariKerja.total, rataKehadiran
  });
});

// ============================================================
// CRUD KARYAWAN
// ============================================================
router.get('/karyawan', (req, res) => {
  const daftarKaryawan = db.prepare(`
    SELECT k.*, d.nama as nama_divisi, d.prefix_nik FROM karyawan k
    LEFT JOIN divisi d ON k.divisi_id=d.id
    WHERE k.role='karyawan' ORDER BY k.nama ASC
  `).all();
  const daftarDivisi = db.prepare('SELECT * FROM divisi ORDER BY nama ASC').all();
  res.render('admin/karyawan', {
    title:'Kelola Karyawan', daftarKaryawan, daftarDivisi,
    success: req.query.success || null,
    error  : req.query.error   || null
  });
});

// API: Preview NIK sebelum form disubmit (dipanggil via JavaScript)
router.get('/karyawan/preview-nik/:divisiId', (req, res) => {
  const divisi = db.prepare('SELECT * FROM divisi WHERE id=?').get(req.params.divisiId);
  if (!divisi) return res.json({ nik: '' });
  const nik = generateNIK(db, divisi.prefix_nik);
  res.json({ nik });
});

router.post('/karyawan/tambah', (req, res) => {
  const { nama, posisi, divisi_id, password, gaji_pokok, uang_makan, status_pajak } = req.body;
  if (!nama || !posisi || !divisi_id || !password)
    return res.redirect('/admin/karyawan?error=Semua+field+wajib+diisi');

  const divisi = db.prepare('SELECT * FROM divisi WHERE id=?').get(divisi_id);
  if (!divisi) return res.redirect('/admin/karyawan?error=Divisi+tidak+valid');

  // Generate NIK otomatis berdasarkan prefix divisi
  const nik  = generateNIK(db, divisi.prefix_nik);
  const hash = bcrypt.hashSync(password, 10);

  db.prepare(`INSERT INTO karyawan (nik,nama,posisi,divisi_id,password,role,gaji_pokok,uang_makan,status_pajak)
    VALUES (?,?,?,?,?,'karyawan',?,?,?)`)
    .run(nik, nama, posisi, divisi_id, hash, gaji_pokok||0, uang_makan||0, status_pajak||'TK/0');

  res.redirect(`/admin/karyawan?success=Karyawan+berhasil+ditambahkan.+NIK+otomatis:+${nik}`);
});

router.get('/karyawan/edit/:id', (req, res) => {
  const karyawan = db.prepare(`
    SELECT k.*, d.nama as nama_divisi FROM karyawan k
    LEFT JOIN divisi d ON k.divisi_id=d.id WHERE k.id=?
  `).get(req.params.id);
  if (!karyawan) return res.redirect('/admin/karyawan?error=Karyawan+tidak+ditemukan');
  const daftarDivisi = db.prepare('SELECT * FROM divisi ORDER BY nama ASC').all();
  res.render('admin/karyawan-edit', {
    title:'Edit Karyawan', karyawan, daftarDivisi,
    statusPajakList: Object.keys(PTKP)
  });
});

router.post('/karyawan/edit/:id', (req, res) => {
  const { nama, posisi, divisi_id, gaji_pokok, uang_makan, status_pajak, password_baru, aktif } = req.body;
  const id = req.params.id;
  if (password_baru && password_baru.trim() !== '') {
    const hash = bcrypt.hashSync(password_baru, 10);
    db.prepare('UPDATE karyawan SET nama=?,posisi=?,divisi_id=?,gaji_pokok=?,uang_makan=?,status_pajak=?,password=?,aktif=? WHERE id=?')
      .run(nama, posisi, divisi_id||null, gaji_pokok, uang_makan, status_pajak||'TK/0', hash, aktif?1:0, id);
  } else {
    db.prepare('UPDATE karyawan SET nama=?,posisi=?,divisi_id=?,gaji_pokok=?,uang_makan=?,status_pajak=?,aktif=? WHERE id=?')
      .run(nama, posisi, divisi_id||null, gaji_pokok, uang_makan, status_pajak||'TK/0', aktif?1:0, id);
  }
  res.redirect('/admin/karyawan?success=Data+karyawan+berhasil+diperbarui');
});

router.post('/karyawan/hapus/:id', (req, res) => {
  db.prepare('UPDATE karyawan SET aktif=0 WHERE id=?').run(req.params.id);
  res.redirect('/admin/karyawan?success=Karyawan+berhasil+dinonaktifkan');
});

// ============================================================
// MONITORING ABSENSI
// ============================================================
router.get('/absensi', (req, res) => {
  const tanggal = req.query.tanggal || new Date().toISOString().slice(0, 10);
  const dataAbsensi = db.prepare(`
    SELECT a.*,k.nama,k.posisi,k.nik FROM absensi a
    JOIN karyawan k ON a.karyawan_id=k.id
    WHERE a.tanggal=? ORDER BY a.jam_masuk ASC
  `).all(tanggal);
  res.render('admin/absensi', { title:'Monitoring Absensi', dataAbsensi, tanggal });
});

router.post('/absensi/koreksi/:id', (req, res) => {
  const { jam_masuk, jam_keluar, status, keterangan } = req.body;
  db.prepare('UPDATE absensi SET jam_masuk=?,jam_keluar=?,status=?,keterangan=?,dikoreksi_admin=1 WHERE id=?')
    .run(jam_masuk, jam_keluar, status, keterangan, req.params.id);
  const tanggal = req.query.tanggal || new Date().toISOString().slice(0, 10);
  res.redirect(`/admin/absensi?tanggal=${tanggal}`);
});

// ============================================================
// PENGATURAN (termasuk manajemen divisi)
// ============================================================
router.get('/pengaturan', (req, res) => {
  const pengaturan   = db.prepare('SELECT * FROM pengaturan').all();
  const daftarDivisi = db.prepare('SELECT * FROM divisi ORDER BY nama ASC').all();
  res.render('admin/pengaturan', {
    title:'Pengaturan Sistem', pengaturan, daftarDivisi,
    success: req.query.success||null,
    error  : req.query.error  ||null
  });
});

router.post('/pengaturan', (req, res) => {
  const { jam_masuk, jam_pulang } = req.body;
  db.prepare("UPDATE pengaturan SET nilai=? WHERE kunci='jam_masuk'").run(jam_masuk);
  db.prepare("UPDATE pengaturan SET nilai=? WHERE kunci='jam_pulang'").run(jam_pulang);
  res.redirect('/admin/pengaturan?success=Pengaturan+berhasil+disimpan');
});

// Tambah divisi baru
router.post('/pengaturan/divisi/tambah', (req, res) => {
  const { nama, prefix_nik, keterangan } = req.body;
  if (!nama || !prefix_nik)
    return res.redirect('/admin/pengaturan?error=Nama+dan+prefix+NIK+wajib+diisi');
  const prefix = prefix_nik.toUpperCase().replace(/[^A-Z]/g, '');
  try {
    db.prepare('INSERT INTO divisi (nama,prefix_nik,keterangan) VALUES (?,?,?)').run(nama, prefix, keterangan||'');
    res.redirect('/admin/pengaturan?success=Divisi+berhasil+ditambahkan');
  } catch (e) {
    res.redirect('/admin/pengaturan?error=Nama+atau+prefix+divisi+sudah+ada');
  }
});

// Hapus divisi
router.post('/pengaturan/divisi/hapus/:id', (req, res) => {
  const dipakai = db.prepare('SELECT COUNT(*) as total FROM karyawan WHERE divisi_id=?').get(req.params.id);
  if (dipakai.total > 0)
    return res.redirect('/admin/pengaturan?error=Divisi+masih+dipakai+oleh+karyawan,+tidak+bisa+dihapus');
  db.prepare('DELETE FROM divisi WHERE id=?').run(req.params.id);
  res.redirect('/admin/pengaturan?success=Divisi+berhasil+dihapus');
});

// ============================================================
// LAPORAN BULANAN
// ============================================================
router.get('/laporan', (req, res) => {
  const bulan = req.query.bulan || new Date().toISOString().slice(0, 7);
  const karyawanList = db.prepare(`
    SELECT k.*,d.nama as nama_divisi FROM karyawan k
    LEFT JOIN divisi d ON k.divisi_id=d.id
    WHERE k.role='karyawan' AND k.aktif=1 ORDER BY k.nama ASC
  `).all();

  // Hitung payroll lengkap untuk setiap karyawan
  const laporan = karyawanList.map(k => {
    const totalHadir = db.prepare(`
      SELECT COUNT(*) as total FROM absensi
      WHERE karyawan_id=? AND strftime('%Y-%m',tanggal)=? AND status IN ('hadir','terlambat')
    `).get(k.id, bulan).total;
    const totalTerlambat = db.prepare(`
      SELECT COUNT(*) as total FROM absensi
      WHERE karyawan_id=? AND strftime('%Y-%m',tanggal)=? AND status='terlambat'
    `).get(k.id, bulan).total;
    const totalIzin  = db.prepare("SELECT COUNT(*) as total FROM absensi WHERE karyawan_id=? AND strftime('%Y-%m',tanggal)=? AND status='izin'").get(k.id, bulan).total;
    const totalSakit = db.prepare("SELECT COUNT(*) as total FROM absensi WHERE karyawan_id=? AND strftime('%Y-%m',tanggal)=? AND status='sakit'").get(k.id, bulan).total;
    const totalAlpa  = db.prepare("SELECT COUNT(*) as total FROM absensi WHERE karyawan_id=? AND strftime('%Y-%m',tanggal)=? AND status='alpa'").get(k.id, bulan).total;

    const payroll = hitungPayroll(k, totalHadir);
    return { ...k, totalHadir, totalTerlambat, totalIzin, totalSakit, totalAlpa, ...payroll };
  });

  res.render('admin/laporan', { title:'Laporan Bulanan', laporan, bulan });
});

// ============================================================
// SLIP GAJI (cetak per karyawan)
// ============================================================
router.get('/slip-gaji/:id', (req, res) => {
  const bulan = req.query.bulan || new Date().toISOString().slice(0, 7);
  const karyawan = db.prepare(`
    SELECT k.*,d.nama as nama_divisi FROM karyawan k
    LEFT JOIN divisi d ON k.divisi_id=d.id WHERE k.id=?
  `).get(req.params.id);

  if (!karyawan) return res.redirect('/admin/laporan?error=Karyawan+tidak+ditemukan');

  const totalHadir = db.prepare(`
    SELECT COUNT(*) as total FROM absensi
    WHERE karyawan_id=? AND strftime('%Y-%m',tanggal)=? AND status IN ('hadir','terlambat')
  `).get(karyawan.id, bulan).total;

  const payroll = hitungPayroll(karyawan, totalHadir);

  // Ambil detail absensi bulan ini untuk rincian
  const detailAbsensi = db.prepare(`
    SELECT * FROM absensi WHERE karyawan_id=? AND strftime('%Y-%m',tanggal)=? ORDER BY tanggal ASC
  `).all(karyawan.id, bulan);

  res.render('admin/slip-gaji', {
    title    : 'Slip Gaji',
    karyawan,
    payroll,
    detailAbsensi,
    bulan
  });
});

// Laporan cetak semua karyawan
router.get('/laporan/cetak', (req, res) => {
  const bulan = req.query.bulan || new Date().toISOString().slice(0, 7);
  const karyawanList = db.prepare("SELECT k.*,d.nama as nama_divisi FROM karyawan k LEFT JOIN divisi d ON k.divisi_id=d.id WHERE k.role='karyawan' AND k.aktif=1 ORDER BY k.nama ASC").all();
  const laporan = karyawanList.map(k => {
    const totalHadir = db.prepare("SELECT COUNT(*) as total FROM absensi WHERE karyawan_id=? AND strftime('%Y-%m',tanggal)=? AND status IN ('hadir','terlambat')").get(k.id, bulan).total;
    const payroll    = hitungPayroll(k, totalHadir);
    return { ...k, totalHadir, ...payroll };
  });
  res.render('admin/laporan-cetak', { title:'Cetak Laporan', laporan, bulan });
});

module.exports = router;

// ============================================================
// IMPORT & DUMMY DATA (tambahan di bawah route yang sudah ada)
// ============================================================
const { generateDummyKaryawan, generateDummyAbsensi } = require('../middleware/seeder');
const multer  = require('multer');
const fs      = require('fs');
const path    = require('path');

// Multer untuk upload CSV (simpan sementara di /tmp)
const uploadCsv = multer({ dest: 'tmp/' });

// Halaman import & dummy data
router.get('/karyawan/import', (req, res) => {
  res.render('admin/karyawan-import', {
    title  : 'Import & Dummy Data',
    success: req.query.success || null,
    error  : req.query.error   || null
  });
});

// Generate dummy karyawan
router.post('/karyawan/generate-dummy', (req, res) => {
  try {
    const jumlah  = Math.min(parseInt(req.body.jumlah) || 20, 50); // Maksimal 50
    const berhasil = generateDummyKaryawan(db, jumlah);

    // Generate juga absensi dummy jika diminta
    let pesanAbsensi = '';
    if (req.body.dengan_absensi === 'ya') {
      const totalAbsensi = generateDummyAbsensi(db);
      pesanAbsensi = ` + ${totalAbsensi} record absensi 14 hari terakhir`;
    }

    res.redirect(`/admin/karyawan/import?success=${encodeURIComponent(`Berhasil generate ${berhasil} karyawan${pesanAbsensi}. Password semua: karyawan123`)}`);
  } catch (e) {
    res.redirect('/admin/karyawan/import?error=' + encodeURIComponent(e.message));
  }
});

// Import dari CSV
router.post('/karyawan/import-csv', uploadCsv.single('file_csv'), (req, res) => {
  if (!req.file) return res.redirect('/admin/karyawan/import?error=File+CSV+tidak+ditemukan');

  try {
    const isiFile  = fs.readFileSync(req.file.path, 'utf-8');
    const baris    = isiFile.trim().split('\n');
    const header   = baris[0].split(',').map(h => h.trim().toLowerCase());

    // Validasi kolom wajib ada
    const kolomWajib = ['nama','posisi','password'];
    for (const k of kolomWajib) {
      if (!header.includes(k)) {
        fs.unlinkSync(req.file.path);
        return res.redirect(`/admin/karyawan/import?error=Kolom "${k}" tidak ditemukan di CSV`);
      }
    }

    const passwordHash = (p) => bcrypt.hashSync(p || 'karyawan123', 10);
    const daftarDivisi = db.prepare('SELECT * FROM divisi').all();
    const { generateNIK: genNIK } = require('../middleware/payrollHelper');

    let berhasil = 0, gagal = 0, pesanGagal = [];

    for (let i = 1; i < baris.length; i++) {
      if (!baris[i].trim()) continue;

      // Parse CSV dengan mempertimbangkan nilai yang mungkin mengandung koma
      const nilai = baris[i].split(',').map(v => v.trim());
      const row   = {};
      header.forEach((h, idx) => { row[h] = nilai[idx] || ''; });

      if (!row.nama || !row.posisi) { gagal++; pesanGagal.push(`Baris ${i+1}: nama/posisi kosong`); continue; }

      // Cari divisi berdasarkan nama (case insensitive)
      const divisiNama = (row.divisi || '').toLowerCase();
      const divisi = daftarDivisi.find(d =>
        d.nama.toLowerCase() === divisiNama ||
        d.prefix_nik.toLowerCase() === divisiNama
      ) || daftarDivisi[0]; // Default divisi pertama jika tidak ditemukan

      const nikBaru = row.nik || genNIK(db, divisi.prefix_nik);
      const hash    = passwordHash(row.password);

      try {
        db.prepare(`INSERT INTO karyawan (nik,nama,posisi,divisi_id,password,role,gaji_pokok,uang_makan,status_pajak)
          VALUES (?,?,?,?,?,'karyawan',?,?,?)`)
          .run(nikBaru, row.nama, row.posisi, divisi.id, hash,
            parseFloat(row.gaji_pokok)||0, parseFloat(row.uang_makan)||0, row.status_pajak||'TK/0');
        berhasil++;
      } catch (e) {
        gagal++;
        pesanGagal.push(`Baris ${i+1} (${row.nama}): NIK duplikat`);
      }
    }

    // Hapus file temporary setelah selesai
    fs.unlinkSync(req.file.path);

    let pesan = `Berhasil import ${berhasil} karyawan`;
    if (gagal > 0) pesan += `. ${gagal} baris gagal: ${pesanGagal.slice(0,3).join(', ')}`;
    res.redirect('/admin/karyawan/import?success=' + encodeURIComponent(pesan));

  } catch (e) {
    if (req.file && fs.existsSync(req.file.path)) fs.unlinkSync(req.file.path);
    res.redirect('/admin/karyawan/import?error=' + encodeURIComponent('Error parsing CSV: ' + e.message));
  }
});
