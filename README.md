<img width="2878" height="1631" alt="Screenshot 2026-03-10 102802" src="https://github.com/user-attachments/assets/7d98b667-1e92-40d7-b63c-b048ab3c604b" /><img width="2878" height="1631" alt="Screenshot 2026-03-10 102802" src="https://github.com/user-attachments/assets/7a91970a-239d-4752-9814-3906a843b1fe" /><div align="center">

# 🏢 ERP Absensi

**Sistem Manajemen Kehadiran Karyawan berbasis Web**

![Node.js](https://img.shields.io/badge/Node.js-18+-339933?style=for-the-badge&logo=node.js&logoColor=white)
![Express](https://img.shields.io/badge/Express.js-4.x-000000?style=for-the-badge&logo=express&logoColor=white)
![SQLite](https://img.shields.io/badge/SQLite-3-003B57?style=for-the-badge&logo=sqlite&logoColor=white)
![Bootstrap](https://img.shields.io/badge/Bootstrap-5.3-7952B3?style=for-the-badge&logo=bootstrap&logoColor=white)

</div>

---

## ✨ Tentang Project

ERP Absensi adalah sistem manajemen kehadiran karyawan yang dibangun dengan Node.js. Dirancang untuk memudahkan HRD dalam memantau kehadiran, mengelola karyawan, dan menghitung payroll lengkap dengan BPJS serta PPh 21 — semuanya dalam satu platform.

---

## 🖼️ Screenshot

> *Tambahkan screenshot project kamu di sini setelah dijalankan*
>
> Cara mudah: jalankan project → screenshot tiap halaman → drag & drop ke sini di GitHub

| Dashboard | Absensi Karyawan | Slip Gaji |
|-----------|-----------------|-----------|
| ![dashboard]<img width="2878" height="1631" alt="Screenshot 2026-03-10 102802" src="https://github.com/user-attachments/assets/dca35d1d-a080-4953-9902-51d031d1f837" />
rd] | ![absensi](https://placehold.co/380x220/22C55E/white?text=Absensi) | ![slip](https://placehold.co/380x220/F59E0B/white?text=Slip+Gaji) |

---

## 🚀 Fitur Utama

### 👨‍💼 Panel Admin
- **Dashboard Real-time** — statistik kehadiran hari ini, grafik 7 hari, top karyawan bulan ini
- **Kelola Karyawan** — tambah, edit, nonaktifkan karyawan
- **NIK Otomatis** — generate NIK berdasarkan prefix divisi (IT001, HR002, FIN003...)
- **Monitoring Absensi** — lihat foto selfie, koreksi jam & status secara manual
- **Laporan Bulanan** — rekap kehadiran seluruh karyawan dalam satu tabel
- **Slip Gaji** — cetak slip gaji per karyawan, lengkap dengan rincian potongan
- **Import Massal** — generate dummy data sekali klik, atau import dari file CSV
- **Manajemen Divisi** — tambah divisi baru beserta prefix NIK-nya

### 🧮 Kalkulasi Payroll Transparan
Slip gaji menampilkan rincian lengkap sesuai regulasi Indonesia:

| Komponen | Keterangan |
|----------|------------|
| BPJS Kesehatan | 4% perusahaan + 1% karyawan |
| JHT | 3.7% perusahaan + 2% karyawan |
| JP (Jaminan Pensiun) | 2% perusahaan + 1% karyawan (maks Rp 9.559.600) |
| JKK | 0.24% perusahaan |
| JKM | 0.3% perusahaan |
| PPh 21 | Tarif progresif 5–30%, dikurangi PTKP sesuai status |

### 📱 Panel Karyawan
- **Absen via Kamera** — clock-in & clock-out dengan foto selfie langsung dari browser
- **Riwayat Absensi** — filter per bulan, ringkasan durasi kerja
- **Ganti Password** — mandiri tanpa perlu minta admin

---

## 🛠️ Tech Stack

| Layer | Teknologi |
|-------|-----------|
| Runtime | Node.js 18+ |
| Framework | Express.js 4.x |
| Database | SQLite (better-sqlite3) |
| Template Engine | EJS |
| CSS Framework | Bootstrap 5.3 + Custom CSS |
| Font | Inter (Google Fonts) |
| Auth | express-session + bcrypt |
| Upload | Multer |
| Charts | Chart.js 4 |
| Icons | Bootstrap Icons |

---

## ⚡ Cara Install & Jalankan

### Prasyarat
- [Node.js](https://nodejs.org/) versi 18 ke atas
- npm (sudah termasuk saat install Node.js)

### Langkah-langkah

**1. Clone repository ini**
```bash
git clone https://github.com/USERNAME/erp-absensi.git
cd erp-absensi
```

**2. Install semua dependency**
```bash
npm install
```

**3. Buat folder yang dibutuhkan**
```bash
mkdir uploads tmp
```

**4. Jalankan server**
```bash
# Mode development (auto-restart saat ada perubahan)
npm run dev

# Mode production
npm start
```

**5. Buka di browser**
```
http://localhost:3000
```

---

## 🔑 Akun Default

Setelah pertama kali dijalankan, akun admin otomatis dibuat:

| Field | Value |
|-------|-------|
| NIK | `ADMIN001` |
| Password | `admin123` |
| Role | Admin |

> ⚠️ **Penting:** Ganti password admin setelah login pertama kali!

### Akun Karyawan (setelah generate dummy data)
- Password semua karyawan dummy: `karyawan123`

---

## 📁 Struktur Project

```
erp-absensi/
├── app.js                    # Entry point aplikasi
├── package.json
├── database/
│   └── db.js                 # Koneksi & inisialisasi SQLite
├── middleware/
│   ├── authMiddleware.js     # Proteksi route (isAdmin, isKaryawan)
│   ├── payrollHelper.js      # Kalkulasi BPJS, PPh 21, NIK generator
│   └── seeder.js             # Generator dummy data
├── routes/
│   ├── auth.js               # Login & logout
│   ├── admin.js              # Semua fitur admin
│   └── karyawan.js           # Absen, riwayat, ganti password
├── views/
│   ├── partials/             # Header (sidebar) & footer
│   ├── auth/                 # Halaman login
│   ├── admin/                # Dashboard, karyawan, laporan, dll
│   └── karyawan/             # Absen, riwayat, ganti password
├── public/
│   ├── css/style.css         # Custom CSS (sidebar, animasi, theme)
│   └── template-karyawan.csv # Template import CSV
└── uploads/                  # Foto selfie (tidak di-commit ke git)
```

---

## 📜 Lisensi

Project ini dibuat untuk keperluan belajar dan portofolio.
Bebas digunakan dan dimodifikasi.

---

<div align="center">
  Dibuat dengan ☕ menggunakan Node.js
</div>
