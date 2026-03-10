// database/db.js
// Koneksi database + inisialisasi semua tabel

const Database = require('better-sqlite3');
const bcrypt   = require('bcrypt');
const path     = require('path');

const DB_PATH = path.join(__dirname, 'absensi.db');
const db      = new Database(DB_PATH);
db.pragma('journal_mode = WAL');

function initializeDatabase() {

  // TABEL: divisi
  // Menyimpan daftar divisi beserta prefix NIK-nya
  db.exec(`
    CREATE TABLE IF NOT EXISTS divisi (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      nama       TEXT NOT NULL UNIQUE,   -- Nama divisi, contoh: "IT", "HR", "Finance"
      prefix_nik TEXT NOT NULL UNIQUE,   -- Prefix untuk NIK, contoh: "IT", "HR", "FIN"
      keterangan TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now','localtime'))
    )
  `);

  // TABEL: karyawan (dengan kolom baru)
  db.exec(`
    CREATE TABLE IF NOT EXISTS karyawan (
      id           INTEGER PRIMARY KEY AUTOINCREMENT,
      nik          TEXT    NOT NULL UNIQUE,
      nama         TEXT    NOT NULL,
      posisi       TEXT    NOT NULL,
      divisi_id    INTEGER,                         -- Relasi ke tabel divisi
      password     TEXT    NOT NULL,
      role         TEXT    NOT NULL DEFAULT 'karyawan',
      gaji_pokok   REAL    NOT NULL DEFAULT 0,
      uang_makan   REAL    NOT NULL DEFAULT 0,
      status_pajak TEXT    NOT NULL DEFAULT 'TK/0', -- Status PTKP: TK/0, K/0, K/1, dst
      aktif        INTEGER NOT NULL DEFAULT 1,
      created_at   TEXT    NOT NULL DEFAULT (datetime('now','localtime')),
      FOREIGN KEY (divisi_id) REFERENCES divisi(id)
    )
  `);

  // Tambah kolom baru ke tabel karyawan jika belum ada (migrasi aman)
  // Ini penting agar user yang sudah punya database lama tidak error
  const kolomAda = db.prepare("PRAGMA table_info(karyawan)").all().map(c => c.name);
  if (!kolomAda.includes('divisi_id')) {
    db.exec("ALTER TABLE karyawan ADD COLUMN divisi_id INTEGER REFERENCES divisi(id)");
  }
  if (!kolomAda.includes('status_pajak')) {
    db.exec("ALTER TABLE karyawan ADD COLUMN status_pajak TEXT NOT NULL DEFAULT 'TK/0'");
  }

  // TABEL: absensi
  db.exec(`
    CREATE TABLE IF NOT EXISTS absensi (
      id              INTEGER PRIMARY KEY AUTOINCREMENT,
      karyawan_id     INTEGER NOT NULL,
      tanggal         TEXT    NOT NULL,
      jam_masuk       TEXT,
      jam_keluar      TEXT,
      foto_masuk      TEXT,
      foto_keluar     TEXT,
      status          TEXT    NOT NULL DEFAULT 'hadir',
      keterangan      TEXT,
      dikoreksi_admin INTEGER NOT NULL DEFAULT 0,
      created_at      TEXT    NOT NULL DEFAULT (datetime('now','localtime')),
      FOREIGN KEY (karyawan_id) REFERENCES karyawan(id) ON DELETE CASCADE
    )
  `);

  // TABEL: pengaturan
  db.exec(`
    CREATE TABLE IF NOT EXISTS pengaturan (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      kunci      TEXT NOT NULL UNIQUE,
      nilai      TEXT NOT NULL,
      keterangan TEXT
    )
  `);

  // Isi pengaturan default
  const jmlPengaturan = db.prepare('SELECT COUNT(*) as total FROM pengaturan').get();
  if (jmlPengaturan.total === 0) {
    db.prepare(`INSERT INTO pengaturan (kunci,nilai,keterangan) VALUES
      ('jam_masuk',  '08:00', 'Batas jam masuk, lewat dari ini dianggap terlambat'),
      ('jam_pulang', '17:00', 'Jam kerja berakhir')
    `).run();
  }

  // Isi divisi default jika belum ada
  const jmlDivisi = db.prepare('SELECT COUNT(*) as total FROM divisi').get();
  if (jmlDivisi.total === 0) {
    db.prepare(`INSERT INTO divisi (nama, prefix_nik, keterangan) VALUES
      ('IT',       'IT',  'Divisi Information Technology'),
      ('HR',       'HR',  'Divisi Human Resources'),
      ('Finance',  'FIN', 'Divisi Keuangan'),
      ('Marketing','MKT', 'Divisi Marketing'),
      ('Operasional','OPS','Divisi Operasional')
    `).run();
    console.log('✅ Divisi default berhasil dibuat.');
  }

  // Buat admin default jika belum ada
  const adminAda = db.prepare("SELECT COUNT(*) as total FROM karyawan WHERE role='admin'").get();
  if (adminAda.total === 0) {
    const hash = bcrypt.hashSync('admin123', 10);
    db.prepare(`INSERT INTO karyawan (nik,nama,posisi,password,role,gaji_pokok,uang_makan)
      VALUES (?,?,?,?,?,?,?)`)
      .run('ADMIN001','Administrator','Admin Sistem', hash,'admin',0,0);
    console.log('✅ Akun admin default dibuat. NIK: ADMIN001, Password: admin123');
  }

  console.log('✅ Database siap.');
}

initializeDatabase();
module.exports = db;
