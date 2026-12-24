# Brief desain UI/UX responsive (untuk pembuat mockup)

Mutaba'ah Tahfidz · 21 Desember 2026 · Status: **rancangan ponsel disetujui pemilik untuk diterapkan (21 Des 2026); tablet dan bagian 10 belum diputuskan**

Permintaan: aplikasi desktop ini akan dibuat juga untuk Android dan harus nyaman di berbagai ukuran layar. Tugas pembaca dokumen ini adalah membuat **mockup**, bukan kode.

Bagian 1–5 menjelaskan yang **sudah ada** (dibaca dari kode, [DESIGN.md](DESIGN.md), dan tangkapan layar di `images/`). Bagian 6–9 adalah **usulan** untuk layar kecil.

## 1. Produk dan pengguna

- Alat kerja **satu guru tahfidz**: mencatat setoran harian, menilai hafalan, dan membuat rekap untuk wali.
- 10–40 santri per halaqah. Guru menyimak sambil mencatat, sering dengan satu tangan memegang mushaf.
- Offline penuh. Tidak ada akun, login, peran, portal wali, atau sinkronisasi. Jangan menggambar fitur-fitur itu.
- Halaqah sering ba'da Subuh dan Maghrib, jadi tema gelap penting.
- Yang harus langsung terasa: **siapa yang belum setor hari ini** dan **sampai ayat mana** tiap santri.

## 2. Karakter visual

Rasa: **tenang, cermat, cekatan**, seperti buku mutaba'ah yang rapi, bukan dasbor startup.

Hindari: deret kartu statistik, grafik tanpa pertanyaan, latar krem atau kertas, gradien, glow, efek kaca, ikon dalam kotak di tiap baris, teks motivasi, ornamen islami dekoratif.

**Motif identitas "pita 30 juz":** 30 ruas tipis yang menunjukkan cakupan hafalan. Hafal = tinggi penuh, sebagian = setengah, belum = garis dasar, sehingga terbaca tanpa warna. Muncul mini di baris santri, besar berlabel di profil, dan di rekap wali. Judul di layar: "Hafalan 30 juz".

## 3. Token

| Peran | Terang | Gelap |
| --- | --- | --- |
| Latar aplikasi | `#F5F9F5` | `#0F1410` |
| Kartu / panel | `#FFFFFF` | `#181E19` |
| Teks utama | `#162018` | `#EBF0EC` |
| Teks sekunder | `#565D57` | `#A9B0AA` |
| Garis pemisah | `#DCE1DD` | `#303732` |
| Tepi input | `#7B837C` | `#636B65` |
| Primary (aksi, menu aktif, fokus) | `#007F35`, teks putih | `#5EDB81`, teks `#0B2010` |
| Tint primary (baris terpilih) | `#E2F9E6` | `#1C3723` |
| Perlu tindakan (belum setor, diulang, salah) | `#AB4400` | `#F39762` |

Warna kategori, status, dan hover ada di [DESIGN.md](DESIGN.md) dan `desktop/src/styles/tokens.css`. Oranye hanya untuk "perlu tindakan". Warna kategori hanya untuk jenis kegiatan: Ziyadah (`book-open`), Murajaah (`repeat`), Tasmi' (`mic`), Penilaian (`clipboard-check`), Target (`target`), Libur (`calendar-off`). Status selalu **ikon + kata**.

- Font antarmuka: Plus Jakarta Sans. Font ayat: Amiri Quran.
- Teks dasar 14 px di desktop, judul halaman 24 px, angka memakai `tabular-nums`.
- Ayat: 28 px (bisa diatur 22–40), tinggi baris 2,3, RTL, harakat tidak boleh terpotong.
- Radius kontrol 6 px, panel 8 px. Pemisah memakai border; bayangan hanya untuk dialog dan popover.
- Ikon Lucide, garis 1,75.
- Format: `19 Des 2026`, `06.52`, `87,5`, `≈ 1,5 hlm`, rentang `Al-Mulk 1–15`, kosong `—`.

## 4. Struktur desktop saat ini

Sidebar 240 px (bisa jadi rail ikon 64 px) + topbar 52 px + area kerja. Topbar berisi breadcrumb, pilih kelompok halaqah, navigasi tanggal (di layar Hari ini), pilih bahasa (Indonesia / Melayu), dan tombol tema. Bawah sidebar menampilkan status cadangan data.

| Grup menu | Item |
| --- | --- |
| Halaqah | Hari ini, Santri, Penilaian, Al-Qur'an |
| Laporan | Rekap hafalan (dengan turunan Rekap untuk wali) |
| Persiapan | Kelompok halaqah, Kurikulum hafalan, Kriteria nilai, Kalender libur |
| Lainnya | Pengaturan, Cadangan data |

Komponen: tombol (primary, sekunder, teks, ikon), segmented control, select, input, textarea, stepper angka, checkbox, tab, tabel, badge status, dialog, menu popover, pita 30 juz, grafik batang pekanan, bar target, kalender bulan, pratinjau A4.

## 5. Inventaris layar

### 5.1 Hari ini (`images/hari-ini.png`)
Desktop: daftar santri di kiri, form setoran santri terpilih di kanan.
- Subjudul: tanggal · "7 dari 12 santri sudah setor".
- Filter: Semua / Belum setor / Sudah setor, beserta jumlahnya. Pencarian santri.
- Baris: nomor, nama, hafalan terakhir, pita 30 juz, setoran hari ini (jenis · jumlah ayat, atau "Perlu diulang", atau "Belum setor").
- Form: nama, kode, setoran terakhir, target; Jenis setoran (Ziyadah/Murajaah/Tasmi'); Dari ayat dan Sampai ayat (select surah + nomor ayat); ringkasan "n ayat · ≈ x hlm"; Kelancaran (pilihan dapat diatur guru, bawaan Lancar/Cukup/Perlu diulang); Jumlah salah (stepper); Catatan; **Simpan & lanjut** dan Simpan.
- Bila sudah ada setoran pada tanggal itu: daftar "Sudah dicatat pada tanggal ini" dengan aksi Batalkan (dialog, alasan wajib).
- Varian hari libur: pemberitahuan libur, "Catat setoran tetap", "Ke hari sebelumnya".

### 5.2 Santri
- Segmented Aktif / Sudah keluar; cari nama, kode, atau wali.
- Tabel: centang, nomor, nama, kode, wali, pita 30 juz, tombol Profil. "Muat lebih banyak".
- Aksi: Tambah santri; Pindah halaqah (n) untuk yang dicentang.
- Dialog santri: nama, kode, halaqah, nama wali, No. HP wali, jenis kelamin, catatan.

### 5.3 Profil santri (`images/profil-santri.png`)
- Header: nama, kode · halaqah · wali. Aksi: Ubah data, Tandai keluar, Rekap untuk wali, **Catat setoran**.
- Kiri: ringkasan hafalan 30 juz (ayat hafal, halaman, hafalan terakhir, pita besar + legenda); grafik "Berapa ayat ziyadah tiap pekan? (12 pekan terakhir)"; tabel "Ayat yang sering keliru saat penilaian".
- Kanan: Target (bar progres, Ubah); Riwayat setoran; Penilaian terakhir.
- Dialog target: jenis, jumlah, satuan (ayat/halaman), periode (pekan/hari), berlaku mulai, Akhiri.

### 5.4 Penilaian, daftar
- Filter Semua / Belum selesai / Selesai / Dibatalkan; cari.
- Tabel: tanggal, santri, kegiatan, rentang, nilai, predikat, status, Lanjutkan/Lihat.
- Aksi: Unduh CSV, **Mulai penilaian** (dialog: santri, kegiatan, kriteria, rentang ayat).

### 5.5 Penilaian, lembar (`images/lembar-penilaian.png`) — layar paling penting setelah Hari ini
- Header: "Penilaian · nama", kegiatan · kriteria, status simpan otomatis ("Tersimpan 06.17"), Batalkan, **Selesai dan simpan nilai**.
- Kiri: lembar ayat. Petunjuk, Urungkan, perkecil/perbesar huruf, basmalah, ayat bernomor, "Muat ayat berikutnya". **Ketuk kata** yang salah untuk memunculkan menu jenis kesalahan (dikelompokkan per kriteria; yang sudah ditandai tercentang; ada Hapus). **Ketuk nomor ayat** untuk kesalahan satu ayat. Kata bertanda memakai latar dan tepi oranye.
- Kanan: nilai sementara besar, predikat, batas lulus; nilai per kriteria (kriteria "langsung" berupa input angka); daftar kesalahan yang ditandai dengan potongan poin dan tombol hapus; catatan penilaian.
- Varian: selesai (Nilai akhir, Lulus/Belum lulus, Ubah nilai (revisi), Batalkan nilai), dibatalkan, konflik draf, gagal simpan, keluar sebelum tersimpan.

### 5.6 Al-Qur'an
Kolom navigasi (segmented Surah / Juz / Halaman, cari surah) dan teks mushaf dengan halaman sebelumnya/berikutnya serta ukuran huruf.

### 5.7 Rekap hafalan
Periode (Pekan ini / Bulan ini / Atur tanggal), Unduh Excel, Unduh PDF. Judul tabel berupa pertanyaan "Siapa yang belum mencapai target ziyadah…". Kolom: santri, ziyadah, murajaah, hari setor, perlu diulang, target (Tercapai / Kurang / tanpa target).

### 5.8 Rekap untuk wali (`images/rekap-wali.png`)
Tiga kolom: pengaturan (santri, periode, yang dimuat, **Cetak atau simpan PDF**, Salin teks WhatsApp), pratinjau A4, teks WhatsApp.

### 5.9 Persiapan
- **Kelompok halaqah:** daftar kelompok + anggota terpilih; buat, ganti nama, arsipkan, pulihkan, tambah santri, pindahkan santri.
- **Kurikulum hafalan:** daftar kurikulum + tabel urutan rentang (urutan, rentang, ayat, target selesai) dan peserta; status draf/terbit berversi; ubah urutan, terbitkan, atur peserta.
- **Kriteria nilai:** daftar + tabel kriteria (cara menilai: potongan atau langsung), potongan per kesalahan, predikat, batas lulus; draf/terbit berversi.
- **Kalender libur:** kalender bulan (Sen–Ahd), libur pekanan, daftar libur khusus, tambah dan hapus.

### 5.10 Pengaturan
Empat tab: Umum (nama guru, pondok, awal pekan, kriteria bawaan, zona waktu, penutup rekap, tema, ukuran huruf ayat, pengingat cadangan); Setoran dan kelancaran (daftar berurutan yang bisa diubah); Riwayat perubahan (filter, cari, tabel waktu/perubahan/alasan); Tentang aplikasi (versi, lisensi, sumber teks, pembuat).

### 5.11 Cadangan data
Waktu cadangan terakhir, **Cadangkan sekarang** (kata sandi ≥ 12 karakter, dua kali), riwayat, pengingat (3 hari / 7 hari / Tidak), Pulihkan dari berkas (pilih berkas, kata sandi, tabel perbandingan Sekarang vs Dari berkas, ketik **GANTI DATA**).

### 5.12 Mulai pertama kali
Menyiapkan mushaf, lalu 4 langkah: teks Al-Qur'an siap, nama guru dan lembaga, pengingat cadangan, halaqah dan santri pertama.

## 6. Usulan: tiga kelas ukuran

| Kelas | Lebar | Navigasi | Pola isi |
| --- | --- | --- | --- |
| **Ponsel** | < 600 px, atau ponsel yang dimiringkan (tinggi layar < 600 px dengan layar sentuh) | Bottom bar 5 item: Hari ini, Santri, Penilaian, Al-Qur'an, Lainnya | Satu kolom; tabel menjadi daftar; detail jadi layar penuh |
| **Tablet** | 600–1023 px | Rail ikon berlabel kecil | Daftar + detail berdampingan bila muat, selain itu satu kolom |
| **Lebar** | ≥ 1024 px | Sidebar seperti sekarang | Desktop dipertahankan |

"Lainnya" di ponsel memuat: Rekap hafalan, grup Persiapan, Pengaturan, Cadangan data (dengan status cadangan), bahasa, dan tema.

Aturan sentuh:
- Target ketuk minimal 48×48 px; jarak antar target minimal 8 px.
- Input memakai teks 16 px di ponsel.
- Tidak ada fungsi yang hanya lewat hover atau keyboard.
- Aksi utama menempel di bawah, dalam jangkauan jempol, di atas bottom bar dan safe area.
- Tidak ada scroll horizontal halaman.
- Topbar ponsel: judul atau tombol kembali, lalu paling banyak dua kontrol. Pilih halaqah menjadi chip di bawah judul.
- Dialog menjadi layar penuh (form panjang) atau bottom sheet (pilihan pendek). Keyboard layar tidak boleh menutupi tombol simpan.
- Tombol kembali Android: menutup sheet/dialog dulu, baru pindah layar.

## 7. Usulan per layar

| Layar | Ponsel | Tablet |
| --- | --- | --- |
| Hari ini | Tanggal + chip halaqah, filter segmented, daftar kartu ringkas (nama, hafalan terakhir, status, pita mini). Ketuk santri → form layar penuh. "Simpan & lanjut" menempel di bawah dan pindah ke santri belum setor berikutnya | Daftar + form berdampingan (lanskap); potret seperti ponsel dengan form sebagai sheet besar |
| Santri | Daftar baris; tekan "Pilih" untuk mode centang; tombol Tambah santri di bawah | Tabel tanpa kolom wali |
| Profil | Satu kolom: ringkasan hafalan, target, grafik, riwayat, penilaian. Pita 30 juz selebar layar; label hanya 1, 5, 10, 15, 20, 25, 30. "Catat setoran" menempel; aksi lain di menu ⋯ | Dua kolom bila ≥ 840 px |
| Penilaian (daftar) | Kartu: santri, rentang, tanggal, nilai, status | Tabel ringkas |
| Lembar penilaian | Ayat selebar layar. Bar bawah menempel: nilai + predikat, Urungkan, Selesai. Ketuk bar → sheet berisi rincian kriteria, daftar kesalahan, catatan. Ketuk kata → bottom sheet jenis kesalahan. Bottom bar navigasi disembunyikan | Lanskap: ayat + panel nilai 300 px. Potret: seperti ponsel |
| Al-Qur'an | Daftar surah/juz → layar baca penuh; navigasi halaman di bawah | Daftar 220 px + teks |
| Rekap hafalan | Kartu per santri: nama, status target, lalu ziyadah · murajaah · hari setor · diulang. Unduh di menu ⋯ | Tabel; kolom boleh dipadatkan |
| Rekap wali | Tiga tab: Pengaturan, Pratinjau, Teks WhatsApp. Aksi utama "Bagikan PDF" | Pengaturan + pratinjau; teks di bawah |
| Kelompok, Kurikulum, Kriteria | Daftar → layar detail; tabel menjadi kartu; editor layar penuh | Daftar 220 px + detail |
| Kalender libur | Kalender 7 kolom selebar layar, daftar libur di bawah | Berdampingan |
| Pengaturan | Daftar 4 bagian → layar masing-masing | Tab |
| Cadangan, Mulai pertama | Satu kolom; riwayat sebagai daftar | Satu kolom, lebar isi maksimal 560 px |

"Bagikan PDF" mengganti "Cetak atau simpan PDF" karena cetak lewat WebView Android belum tentu berfungsi. Ini usulan yang masih harus dibuktikan secara teknis.

## 8. Keadaan yang perlu digambar

Memuat (skeleton baris), kosong (sebab + satu tindakan), gagal (pesan + "Coba lagi"), tersimpan otomatis / menyimpan / gagal menyimpan (teks dekat judul, bukan toast), hari libur, dan dialog destruktif.

## 9. Keluaran mockup yang diminta

**Dikerjakan di Figma, semua layar sampai selesai**, tanpa berhenti menunggu persetujuan di tengah jalan. Selesai berarti setiap layar di bagian 5 (termasuk dialognya) punya frame ponsel dan tablet, beserta keadaan di bagian 8, dalam tema terang dan gelap.

**Ukuran frame:** ponsel 390×844 (cek juga 360 px), tablet 800×1280 dan 1280×800, desktop memakai tampilan sekarang.

Urutan pengerjaan:
1. Kerangka navigasi ponsel dan tablet, termasuk "Lainnya".
2. Hari ini: daftar, form setoran, hari libur.
3. Lembar penilaian: membaca, sheet jenis kesalahan, sheet nilai, selesai.
4. Santri dan profil.
5. Daftar penilaian, mulai penilaian, Al-Qur'an.
6. Rekap hafalan dan rekap wali.
7. Persiapan, pengaturan, cadangan, mulai pertama kali.

Nama frame: `ponsel/02-hari-ini-form-terang`.

**Aturan isi**
- **Teks Al-Qur'an jangan diketik dari ingatan atau dibuat contoh.** Salin persis dari `desktop/src-tauri/resources/quran/quran-uthmani.txt`, dengan font Amiri Quran.
- Data contoh fiktif, sama dengan tangkapan layar: Ahmad Fauzan, Bilal Ramadhan, Daffa Alfarizi, Fathan Mubarak; "Halaqah Subuh". Jangan memakai data santri asli.
- Bahasa Indonesia sehari-hari guru: "Penilaian" (bukan sesi), "Kriteria nilai" (bukan rubrik), "Cadangan data" (bukan backup). Versi Melayu lebih panjang di beberapa label, jadi beri ruang.
- Kontras teks minimal 4,5:1.
- Mockup desktop lama di `mockup/` menjadi acuan gaya. Jangan menimpanya.

## 10. Belum diputuskan pemilik

- Data di ponsel berdiri sendiri, atau perlu sama dengan laptop. Mockup menganggap berdiri sendiri.
- Perangkat utama pengusul: ponsel atau tablet. Mockup mendahulukan ponsel.
- Catatan "UI-1" di DESIGN.md (tidak ada tampilan 360 px) akan diganti bila usulan ini disetujui.
