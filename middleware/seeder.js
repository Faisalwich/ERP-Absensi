// middleware/seeder.js
// Fungsi untuk generate dummy data karyawan + absensi
// Dipakai untuk keperluan demo & testing

const bcrypt = require('bcrypt');

// Kumpulan nama Indonesia yang realistis
const namaDepan = ['Budi','Siti','Andi','Dewi','Reza','Fitriani','Hendra','Nur','Agus','Rina',
  'Dian','Fajar','Lestari','Wahyu','Indah','Bagas','Amelia','Rizky','Putri','Arif',
  'Maya','Doni','Feni','Gilang','Hani','Irfan','Joko','Karin','Luthfi','Mega'];
const namaBelakang = ['Santoso','Wijaya','Prasetyo','Kusuma','Hidayat','Rahayu','Susanto',
  'Wibowo','Setiawan','Purnama','Hartono','Nugroho','Saputra','Kurniawan','Utama',
  'Firmansyah','Ramadhan','Oktavia','Anggraini','Syahputra'];
const posisiList = {
  'IT'  : ['Frontend Developer','Backend Developer','UI/UX Designer','DevOps Engineer','QA Tester'],
  'HR'  : ['HR Specialist','Recruiter','Training Officer','Payroll Staff','HR Manager'],
  'FIN' : ['Akuntan','Finance Analyst','Tax Specialist','Kasir','CFO'],
  'MKT' : ['Digital Marketer','Content Creator','Social Media Specialist','Brand Manager','Sales Executive'],
  'OPS' : ['Supervisor Operasional','Logistik','Admin Operasional','Koordinator Gudang','Driver'],
};
const statusPajakList = ['TK/0','TK/0','TK/1','K/0','K/1','K/2','TK/0','K/0'];
const gajiRange = {
  'IT'  : [6000000, 15000000],
  'HR'  : [5000000, 10000000],
  'FIN' : [5500000, 12000000],
  'MKT' : [5000000, 11000000],
  'OPS' : [4500000, 8000000],
};

function acak(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
function acakInt(min, max) { return Math.floor(Math.random() * (max - min + 1)) + min; }

// Generate NIK berikutnya berdasarkan prefix
function generateNIK(db, prefix) {
  const last = db.prepare("SELECT nik FROM karyawan WHERE nik LIKE ? ORDER BY nik DESC LIMIT 1").get(prefix + '%');
  if (!last) return prefix + '001';
  const num = parseInt(last.nik.replace(prefix, ''), 10) + 1;
  return prefix + String(num).padStart(3, '0');
}

// ============================================================
// FUNGSI UTAMA: Generate N karyawan dummy
// ============================================================
function generateDummyKaryawan(db, jumlah = 20) {
  const daftarDivisi = db.prepare('SELECT * FROM divisi').all();
  if (daftarDivisi.length === 0) throw new Error('Tidak ada divisi. Tambahkan divisi dulu.');

  const passwordHash = bcrypt.hashSync('karyawan123', 10); // Semua pakai password sama
  const namaYangSudahAda = new Set(
    db.prepare("SELECT nama FROM karyawan WHERE role='karyawan'").all().map(k => k.nama)
  );

  let berhasil = 0;

  for (let i = 0; i < jumlah; i++) {
    // Pilih divisi secara bergilir agar merata
    const divisi   = daftarDivisi[i % daftarDivisi.length];
    const prefix   = divisi.prefix_nik;
    const posisiArr = posisiList[prefix] || ['Staff'];
    const gajiArr   = gajiRange[prefix]  || [4500000, 8000000];

    // Generate nama unik
    let nama;
    let percobaan = 0;
    do {
      nama = acak(namaDepan) + ' ' + acak(namaBelakang);
      percobaan++;
    } while (namaYangSudahAda.has(nama) && percobaan < 20);
    namaYangSudahAda.add(nama);

    const nik         = generateNIK(db, prefix);
    const posisi      = acak(posisiArr);
    const gajiPokok   = Math.round(acakInt(gajiArr[0], gajiArr[1]) / 100000) * 100000;
    const uangMakan   = acak([25000, 30000, 35000, 40000]);
    const statusPajak = acak(statusPajakList);

    try {
      db.prepare(`INSERT INTO karyawan (nik,nama,posisi,divisi_id,password,role,gaji_pokok,uang_makan,status_pajak)
        VALUES (?,?,?,?,?,'karyawan',?,?,?)`)
        .run(nik, nama, posisi, divisi.id, passwordHash, gajiPokok, uangMakan, statusPajak);
      berhasil++;
    } catch (e) {
      // Skip jika NIK duplikat (race condition)
      console.warn('Skip duplikat:', e.message);
    }
  }

  return berhasil;
}

// ============================================================
// FUNGSI: Generate data absensi dummy (14 hari terakhir)
// ============================================================
function generateDummyAbsensi(db) {
  const karyawanList = db.prepare("SELECT * FROM karyawan WHERE role='karyawan' AND aktif=1").all();
  const setting      = db.prepare("SELECT nilai FROM pengaturan WHERE kunci='jam_masuk'").get();
  const batasJam     = (setting ? setting.nilai : '08:00') + ':00';

  let totalRecord = 0;

  for (let hariLalu = 13; hariLalu >= 0; hariLalu--) {
    const d = new Date();
    d.setDate(d.getDate() - hariLalu);

    // Skip hari Sabtu (6) dan Minggu (0)
    if (d.getDay() === 0 || d.getDay() === 6) continue;

    const tanggal = d.toISOString().slice(0, 10);

    karyawanList.forEach(k => {
      // Cek sudah ada record belum
      const sudahAda = db.prepare('SELECT id FROM absensi WHERE karyawan_id=? AND tanggal=?').get(k.id, tanggal);
      if (sudahAda) return;

      // 85% kemungkinan hadir, 5% izin, 5% sakit, 5% alpa
      const rand = Math.random();
      let status, jamMasuk, jamKeluar;

      if (rand < 0.05) {
        status = 'alpa'; jamMasuk = null; jamKeluar = null;
      } else if (rand < 0.10) {
        status = 'izin'; jamMasuk = null; jamKeluar = null;
      } else if (rand < 0.15) {
        status = 'sakit'; jamMasuk = null; jamKeluar = null;
      } else {
        // Hadir: 80% tepat waktu, 20% terlambat
        const terlambat = Math.random() < 0.2;
        const jamMasukMenit = terlambat
          ? acakInt(8 * 60 + 5, 9 * 60 + 30)   // 08:05 - 09:30
          : acakInt(7 * 60 + 30, 8 * 60);        // 07:30 - 08:00

        const jamMasukJam = Math.floor(jamMasukMenit / 60);
        const jamMasukMin = jamMasukMenit % 60;
        jamMasuk = String(jamMasukJam).padStart(2,'0') + ':' + String(jamMasukMin).padStart(2,'0') + ':00';

        // Jam keluar: 16:30 - 18:30 (untuk hari sebelum hari ini)
        // Hari ini: 50% belum clock-out
        if (hariLalu === 0 && Math.random() < 0.5) {
          jamKeluar = null; // Masih di kantor
        } else {
          const jamKeluarMenit = acakInt(16 * 60 + 30, 18 * 60 + 30);
          jamKeluar = String(Math.floor(jamKeluarMenit/60)).padStart(2,'0') + ':' + String(jamKeluarMenit%60).padStart(2,'0') + ':00';
        }

        status = jamMasuk > batasJam ? 'terlambat' : 'hadir';
      }

      db.prepare(`INSERT INTO absensi (karyawan_id,tanggal,jam_masuk,jam_keluar,status)
        VALUES (?,?,?,?,?)`)
        .run(k.id, tanggal, jamMasuk, jamKeluar, status);
      totalRecord++;
    });
  }

  return totalRecord;
}

module.exports = { generateDummyKaryawan, generateDummyAbsensi };
