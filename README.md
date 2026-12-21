# ALMADINAH SECURE CBT

Platform ujian sekolah berbasis **Computer Based Test (CBT)** yang aman, responsif, dan terinspirasi standar pelaksanaan **TKA (Tes Kemampuan Akademik)** di Indonesia. Dibangun untuk jenjang **SD & SMP** menggunakan **Next.js (App Router + TypeScript)**, **Tailwind CSS**, **Supabase (PostgreSQL + Auth + RLS)**, dan siap dideploy ke **Vercel**.

---

## 1. Fitur Utama

### A. Tiga Peran Pengguna (Role-Based Access Control)
1. **Admin (`/admin`)** — 12 Menu Lengkap:
   - Dashboard KPI (Siswa Terdaftar, Peserta Ujian, Sedang Mengerjakan, Sudah Selesai, Belum Memulai, Aktivitas Mencurigakan)
   - Data Siswa, Data Guru/Pengawas, Data Kelas, Mata Pelajaran
   - Bank Soal (6 tipe soal standar TKA)
   - Jadwal Ujian (durasi server-side, acak soal & opsi, wajib fullscreen, wajib SEB, unduh konfigurasi `.seb`)
   - Manajemen Token Ujian (6 karakter tervalidasi server + masa berlaku)
   - Monitoring Ujian real-time
   - Rekap Nilai (per siswa, per kelas, analisis butir soal Benar/Salah, penilaian Esai manual, ekspor Excel `.xlsx` multi-sheet, cetak laporan)
   - Laporan Pelanggaran keamanan lengkap
   - Pengaturan Aplikasi sekolah
2. **Proktor / Pengawas (`/proctor`)**:
   - Memantau daftar peserta & progres jawaban secara berkala
   - Melihat log aktivitas mencurigakan dan memperbarui status penanganan (`reviewed`, `cleared`, `flagged_for_action`)
   - Mengaktifkan/menonaktifkan sesi ujian
   - Menjeda/melanjutkan sesi peserta
   - **Izin Pemulihan Sesi (Session Recovery)** bagi siswa yang mengalami gangguan teknis atau terkunci akibat perangkat bermasalah (tanpa menghapus jawaban)
3. **Siswa (`/student` & `/student/exam/[sessionId]`)**:
   - Login dengan username/NIS dan kata sandi
   - Verifikasi identitas peserta dan input token ujian
   - Antarmuka ujian bergaya TKA (Header identitas & timer hitung mundur server-side, Sidebar nomor soal 1–50+ dengan indikator Dijawab / Ragu-ragu / Kosong, Area Soal fokus dengan tombol besar, Footer status auto-save & tombol Selesai Ujian)
   - Mendukung **6 jenis soal**: Pilihan Ganda (A–E), Pilihan Ganda Kompleks, Benar/Salah, Menjodohkan, Isian Singkat, dan Esai

### B. Sistem Keamanan Anti-Cheating Berlapis
- **Mandatory Fullscreen Mode**: Peserta wajib masuk layar penuh sebelum soal ditampilkan; keluar fullscreen langsung terdeteksi, memunculkan peringatan, dan tercatat ke database.
- **Tab Switch, Window Blur & Visibility Detection**: Mendeteksi perpindahan tab, kehilangan fokus jendela, atau minimize browser.
- **Copy, Paste, Right-Click & Shortcut Protection**: Memblokir copy/paste/cut, klik kanan, seleksi teks pada area soal, serta shortcut browser umum (`Ctrl+C/V/X/U/S/P/A`, `F12`, `Ctrl+Shift+I/J/C`).
- **Single-Session Exam Security**: Satu akun hanya boleh memiliki satu sesi aktif (`session_token` unik + heartbeat 20 detik). Percobaan login bersamaan ditolak dan dicatat.
- **Offline Auto-Sync Buffer**: Jika internet terputus, jawaban tetap tersimpan aman di penyimpanan lokal browser dan otomatis tersinkronisasi kembali ke server saat koneksi pulih.
- **Sistem Peringatan Bertahap**:
  - Pelanggaran ke-1: **Peringatan 1**
  - Pelanggaran ke-2: **Peringatan 2**
  - Pelanggaran ke-3+: **Peringatan 3 — Ditandai untuk Pemeriksaan Pengawas**
  - Sistem **tidak pernah** menghapus jawaban atau mendiskualifikasi siswa secara otomatis.
- **Answer-Key Isolation (Zero-Trust Browser)**:
  - Siswa **tidak memiliki izin `SELECT`** pada tabel `exam_questions` dan `answer_options` melalui RLS Supabase.
  - Soal disajikan melalui server API yang membuang seluruh kunci jawaban (`correct_answer_data`, `is_correct`) sebelum dikirim ke browser.
  - Seluruh penilaian dilakukan di server dan jawaban dikunci permanen oleh database trigger setelah ujian selesai.

### C. Batasan Browser Web & Integrasi Safe Exam Browser (SEB) / Kiosk Mode
Aplikasi web biasa **tidak dapat** memblokir aplikasi sistem operasi lain, tombol sistem (`Alt+Tab`, `Win+Tab`), atau tangkapan layar tingkat OS (`PrintScreen` / Snipping Tool).
Untuk penguncian perangkat penuh setara TKA nasional:
1. Buka menu **Admin → 7. Jadwal Ujian**.
2. Klik tombol **`.seb`** pada ujian terkait untuk mengunduh berkas konfigurasi **Safe Exam Browser**.
3. Distribusikan berkas `.seb` tersebut ke komputer laboratorium ujian (Windows/macOS/iPad) atau aktifkan **Windows Kiosk Mode / Chromebook Managed Kiosk**.
4. Aktifkan opsi **Wajib Safe Exam Browser (SEB)** pada pengaturan ujian apabila sekolah mewajibkan seluruh peserta masuk melalui SEB.

---

## 2. Prasyarat & Instalasi Lokal

Pastikan di komputer Anda sudah terpasang:
- **Node.js 20 LTS** atau lebih baru (`https://nodejs.org`)
- Akun **Supabase** (`https://supabase.com`)

Langkah instalasi:
```bash
cd almadinah-secure-cbt
npm install
```

---

## 3. Konfigurasi Database Supabase

1. Buat proyek baru di [Supabase Dashboard](https://supabase.com/dashboard).
2. Buka **SQL Editor** di Supabase, lalu jalankan file migrasi berikut secara berurutan:
   - `supabase/migrations/001_initial_schema.sql` (14 tabel relasional, index, trigger imutabilitas jawaban)
   - `supabase/migrations/002_rls_policies.sql` (kebijakan Row Level Security ketat untuk Admin, Proktor, Guru, Siswa)
   - `supabase/migrations/003_seed_sample_data.sql` (data contoh kelas SD/SMP, mata pelajaran, serta 1 ujian contoh lengkap 6 tipe soal + token `ALM202`)

---

## 4. Konfigurasi Environment Variables

Salin `.env.example` menjadi `.env.local`:
```bash
cp .env.example .env.local
```

Isi variabel berikut dari **Supabase → Project Settings → API**:
```env
NEXT_PUBLIC_SUPABASE_URL=https://PROJECT_ID.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJhbGciOi...
SUPABASE_SERVICE_ROLE_KEY=eyJhbGciOi...
NEXT_PUBLIC_APP_NAME="ALMADINAH SECURE CBT"
NEXT_PUBLIC_APP_URL=http://localhost:3000
CBT_EMAIL_DOMAIN=cbt.almadinah.sch.id
```

> **PENTING**: Jangan pernah membagikan `SUPABASE_SERVICE_ROLE_KEY` ke sisi klien atau repositori publik.

---

## 5. Membuat Akun Awal (Admin, Proktor, Siswa Demo)

Setelah `.env.local` terisi dan 3 migrasi SQL dijalankan, jalankan skrip bootstrap berikut:
```bash
node --env-file=.env.local scripts/bootstrap-admin.mjs
```

Akun awal yang dibuat:
| Peran | Username | Password |
| :--- | :--- | :--- |
| **Admin** | `admin` | `AdminCBT2026!` |
| **Proktor / Pengawas** | `proktor01` | `ProktorCBT2026!` |
| **Siswa Demo (9A SMP)** | `siswa001` | `SiswaCBT2026!` |

Token ujian demo (dari `003_seed_sample_data.sql`): **`ALM202`**

> Segera ubah kata sandi default tersebut sebelum digunakan di lingkungan produksi sekolah.

---

## 6. Menjalankan Aplikasi & Pengujian

Jalankan mode pengembangan:
```bash
npm run dev
```
Buka `http://localhost:3000`.

Menjalankan pengujian otomatis (Vitest), pemeriksaan tipe TypeScript, dan build produksi:
```bash
npm test
npm run typecheck
npm run build
```

Cakupan pengujian otomatis (`tests/`):
- `tests/scoring.test.ts` — Penilaian otomatis seluruh 6 tipe soal & normalisasi skor 0–100.
- `tests/security-and-sanitizer.test.ts` — Verifikasi penghapusan kunci jawaban, acak deterministik per sesi, eskalasi peringatan 1–3 tanpa hapus jawaban, blokir shortcut, deteksi SEB + XML `.seb`, serta ketahanan antrean offline.
- `tests/excel-export.test.ts` — Verifikasi rekap per kelas dan integritas workbook Excel multi-sheet (`.xlsx`).

---

## 7. Deployment ke Vercel

1. Push proyek ini ke repositori Git (GitHub / GitLab / Bitbucket).
2. Masuk ke [Vercel](https://vercel.com) → **Add New Project** → pilih repositori.
3. Tambahkan seluruh environment variables dari `.env.example` di menu **Project Settings → Environment Variables** (ubah `NEXT_PUBLIC_APP_URL` menjadi domain produksi sekolah, misalnya `https://cbt.almadinah.sch.id`).
4. Klik **Deploy**. Region default pada `vercel.json` sudah disetel ke `sin1` (Singapura) agar latensi di Indonesia sangat rendah.

---

## 8. Panduan Operasional Singkat

1. **Persiapan oleh Admin**:
   - Tambahkan Kelas, Mata Pelajaran, Guru/Proktor, dan Siswa.
   - Buat Jadwal Ujian, masukkan soal ke Bank Soal (pilih salah satu dari 6 jenis soal), lalu aktifkan ujian.
   - Buat Token Ujian di menu **Manajemen Token** dan berikan kepada Proktor.
2. **Pelaksanaan oleh Proktor & Siswa**:
   - Siswa login di `/login` (tab Siswa), mengecek identitas, memasukkan token, dan masuk ke mode Fullscreen.
   - Proktor memantau ruang ujian di `/proctor`. Jika siswa mengalami komputer mati/koneksi putus, Proktor cukup klik **Pulihkan Sesi** agar siswa dapat melanjutkan tanpa kehilangan jawaban.
3. **Evaluasi & Pelaporan**:
   - Setelah sesi selesai, Admin membuka **Rekap Nilai**, menilai jawaban Esai (bila ada), meninjau Analisis Benar/Salah, lalu klik **Ekspor Excel (.xlsx)** atau **Cetak Laporan**.
