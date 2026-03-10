// middleware/payrollHelper.js
// Kumpulan fungsi kalkulasi gaji, BPJS, dan pajak
// Dipisah ke file sendiri agar bisa dipakai di banyak route

// ============================================================
// KONSTANTA BPJS & PAJAK (sesuai regulasi 2024)
// ============================================================

// Tarif BPJS Kesehatan
const BPJS_KES_PERUSAHAAN = 0.04;  // 4% ditanggung perusahaan
const BPJS_KES_KARYAWAN   = 0.01;  // 1% dipotong dari karyawan

// Tarif BPJS Ketenagakerjaan
const JHT_PERUSAHAAN  = 0.037;  // 3.7%
const JHT_KARYAWAN    = 0.02;   // 2%
const JP_PERUSAHAAN   = 0.02;   // 2%
const JP_KARYAWAN     = 0.01;   // 1%
const JKK_PERUSAHAAN  = 0.0024; // 0.24% (risiko kerja menengah)
const JKM_PERUSAHAAN  = 0.003;  // 0.3%

// Batas upah untuk BPJS Ketenagakerjaan (JP) = Rp 9.559.600 (2024)
const BATAS_UPAH_JP = 9559600;

// PTKP (Penghasilan Tidak Kena Pajak) per tahun - 2024
// TK = Tidak Kawin, K = Kawin, angka = jumlah tanggungan
const PTKP = {
  'TK/0': 54000000,
  'TK/1': 58500000,
  'TK/2': 63000000,
  'TK/3': 67500000,
  'K/0' : 58500000,
  'K/1' : 63000000,
  'K/2' : 67500000,
  'K/3' : 72000000,
};

// ============================================================
// FUNGSI: Hitung PPh 21 (per bulan)
// Menggunakan tarif progresif sesuai UU HPP
// ============================================================
function hitungPPh21(gajiSetahun, statusPajak) {
  const ptkpTahunan = PTKP[statusPajak] || PTKP['TK/0'];

  // Penghasilan Kena Pajak = Gaji Setahun - PTKP
  const pkp = Math.max(0, gajiSetahun - ptkpTahunan);

  // Hitung pajak setahun dengan tarif progresif
  let pajakSetahun = 0;
  if (pkp <= 60000000) {
    pajakSetahun = pkp * 0.05;
  } else if (pkp <= 250000000) {
    pajakSetahun = 60000000 * 0.05 + (pkp - 60000000) * 0.15;
  } else if (pkp <= 500000000) {
    pajakSetahun = 60000000 * 0.05 + 190000000 * 0.15 + (pkp - 250000000) * 0.25;
  } else {
    pajakSetahun = 60000000 * 0.05 + 190000000 * 0.15 + 250000000 * 0.25 + (pkp - 500000000) * 0.30;
  }

  // Kembalikan pajak per bulan
  return Math.round(pajakSetahun / 12);
}

// ============================================================
// FUNGSI UTAMA: Hitung seluruh komponen payroll seorang karyawan
// ============================================================
function hitungPayroll(karyawan, totalHadir) {
  const gajiPokok  = karyawan.gaji_pokok || 0;
  const uangMakan  = karyawan.uang_makan  || 0;
  const statusPajak = karyawan.status_pajak || 'TK/0';

  // --- PENGHASILAN (Pendapatan Kotor) ---
  const tunjMakan   = uangMakan * totalHadir;     // Uang makan x hari hadir
  const totalBruto  = gajiPokok + tunjMakan;      // Total sebelum potongan

  // --- BPJS KESEHATAN ---
  const bpjsKesPerusahaan = Math.round(gajiPokok * BPJS_KES_PERUSAHAAN);
  const bpjsKesKaryawan   = Math.round(gajiPokok * BPJS_KES_KARYAWAN);

  // --- BPJS KETENAGAKERJAAN ---
  // JP dihitung dari gaji pokok, maksimal Rp 9.559.600
  const dasarJP = Math.min(gajiPokok, BATAS_UPAH_JP);

  const jhtPerusahaan = Math.round(gajiPokok * JHT_PERUSAHAAN);
  const jhtKaryawan   = Math.round(gajiPokok * JHT_KARYAWAN);
  const jpPerusahaan  = Math.round(dasarJP   * JP_PERUSAHAAN);
  const jpKaryawan    = Math.round(dasarJP   * JP_KARYAWAN);
  const jkkPerusahaan = Math.round(gajiPokok * JKK_PERUSAHAAN);
  const jkmPerusahaan = Math.round(gajiPokok * JKM_PERUSAHAAN);

  // Total BPJS ketenagakerjaan yang dipotong dari karyawan
  const totalBpjsTKKaryawan = jhtKaryawan + jpKaryawan;

  // --- PPh 21 ---
  // Dasar pengenaan PPh = gaji pokok setahun (simplified, tanpa tunjangan)
  const gajiSetahun = gajiPokok * 12;
  const pph21Bulanan = hitungPPh21(gajiSetahun, statusPajak);

  // --- TOTAL POTONGAN dari karyawan ---
  const totalPotongan = bpjsKesKaryawan + totalBpjsTKKaryawan + pph21Bulanan;

  // --- GAJI BERSIH (Take Home Pay) ---
  const gajiBersih = Math.max(0, totalBruto - totalPotongan);

  // --- TOTAL BIAYA PERUSAHAAN (termasuk kontribusi BPJS) ---
  const totalBiayaPerusahaan = totalBruto + bpjsKesPerusahaan + jhtPerusahaan + jpPerusahaan + jkkPerusahaan + jkmPerusahaan;

  return {
    // Penghasilan
    gajiPokok,
    tunjMakan,
    totalBruto,
    totalHadir,

    // BPJS Kesehatan
    bpjsKesPerusahaan,
    bpjsKesKaryawan,

    // BPJS Ketenagakerjaan - Perusahaan
    jhtPerusahaan,
    jpPerusahaan,
    jkkPerusahaan,
    jkmPerusahaan,

    // BPJS Ketenagakerjaan - Karyawan
    jhtKaryawan,
    jpKaryawan,
    totalBpjsTKKaryawan,

    // Pajak
    pph21Bulanan,
    statusPajak,
    ptkpTahunan: PTKP[statusPajak] || PTKP['TK/0'],

    // Ringkasan
    totalPotongan,
    gajiBersih,
    totalBiayaPerusahaan,
  };
}

// ============================================================
// FUNGSI: Generate NIK otomatis berdasarkan prefix divisi
// Format: [PREFIX][nomor urut 3 digit] → contoh: IT001, HR003
// ============================================================
function generateNIK(db, prefixNik) {
  // Cari NIK terakhir dengan prefix yang sama
  const nikTerakhir = db.prepare(`
    SELECT nik FROM karyawan
    WHERE nik LIKE ? ORDER BY nik DESC LIMIT 1
  `).get(prefixNik + '%');

  if (!nikTerakhir) {
    // Belum ada karyawan dengan prefix ini → mulai dari 001
    return prefixNik + '001';
  }

  // Ambil angka di belakang prefix, tambah 1
  const angkaTerakhir = parseInt(nikTerakhir.nik.replace(prefixNik, ''), 10);
  const angkaBaru     = angkaTerakhir + 1;

  // Pad dengan nol di depan agar selalu 3 digit: 1 → "001", 12 → "012"
  return prefixNik + String(angkaBaru).padStart(3, '0');
}

module.exports = { hitungPayroll, generateNIK, PTKP };
