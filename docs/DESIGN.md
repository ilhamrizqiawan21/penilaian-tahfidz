# DESIGN.md — Mutaba'ah Tahfidz (desktop)

Versi 1.1 · 19 Desember 2026 · Status: **disetujui pemilik 19 Des 2026**. Mockup: [mockup/mutabaah-tahfidz.figcraft](mockup/mutabaah-tahfidz.figcraft), tinjauan [mockup/mutabaah-tahfidz.html](mockup/mutabaah-tahfidz.html).
Mengikuti [arah desain](../../standard-project/standards/design-direction.md) dan [aturan admin panel](../../standard-project/admin-panel-standards/README.md). Kontrak data: [desktop/API.md](desktop/API.md).

## Arah visual

### Profil

**Kerja** untuk seluruh aplikasi: panel guru untuk mencatat dan menilai. Lembar ayat di sesi penilaian memakai pegangan profil Belajar untuk teks Arab saja (font Naskh, ukuran dan jarak baris teruji), tanpa menaikkan dial.

### Design read

| Pertanyaan | Jawaban |
| --- | --- |
| Untuk siapa | Guru tahfidz di laptop Windows/Linux (layar 1366×768 sampai 1920×1080), menyimak 10–40 santri per halaqah. Sering satu tangan memegang mushaf, sehingga keyboard dan target klik besar penting. Kemahiran komputer menengah. |
| Rasa yang dituju | **Tenang, cermat, cekatan**, seperti buku mutaba'ah yang rapi di tangan guru berpengalaman, bukan dasbor startup. |
| Satu hal yang harus terasa | Siapa yang **belum setor** hari ini dan **sampai ayat mana** setiap santri. |
| Yang dihindari | Deret kartu statistik di beranda, grafik tanpa pertanyaan, latar krem atau kertas, gradien, glow, kaca, ikon dalam kotak di setiap baris, teks motivasi, ornamen islami dekoratif (kubah, pola geometris sebagai hiasan), angka atau aktivitas karangan. |
| Dial | ENERGY 2 · RHYTHM 2 · MOTION 1 · DENSITY 3 |
| Motif identitas | **Pita 30 juz**: strip horizontal 30 ruas tipis yang menunjukkan cakupan hafalan. Muncul di baris santri (mini, 120 px), profil santri (besar, berlabel), dan rekap wali (cetak). Ruas terisi = hafal, setengah = sebagian, kosong = belum. Tetap terbaca tanpa warna karena bentuk isi ruas berbeda. Pendukung: label rentang ayat selalu ditulis dengan format yang sama `Al-Mulk 1–15` dan angka ayat `tabular-nums`. |

Alasan dial: ENERGY 2 karena guru bekerja lama dan fokus pada santri, bukan layar. RHYTHM 2 karena semua layar memakai pola "daftar + panel kerja". MOTION 1 hanya umpan balik interaksi. DENSITY 3 karena satu halaqah harus muat tanpa gulir pada 1366×768.

### Referensi

| Acuan | Mekanisme yang diambil | Batasan |
| --- | --- | --- |
| Buku mutaba'ah kertas guru tahfidz (tugas serupa) | Satu baris per santri per hari; kolom surah/ayat dari–sampai, paraf, catatan; guru melanjutkan dari baris kemarin | Tidak meniru tampilan tabel garis-garis; mekanismenya yang diambil |
| Papan absen/roll-call kelas (medium lain) | Daftar berurutan yang berubah status saat guru bergerak ke bawah; fokus otomatis pindah ke yang berikutnya | — |
| Pembaca Al-Qur'an digital seperti Quran.com (sengaja berbeda) | Tipografi Arab lega dan penanda ayat untuk lembar penilaian | Kelegaannya **tidak** dibawa ke daftar dan formulir; aset dan font mereka tidak dipakai |

## Token dan pilihan

| Butir | Pilihan | Alasan |
| --- | --- | --- |
| Primary | Hijau cerah `oklch(0.52 0.15 150)` | Segar dan jelas untuk aksi; hue 150 berbeda dari hijau madrasah-terpadu (165). Hijau zaitun/army ditolak pemilik 19 Des 2026 karena terasa kusam dan generik |
| Aksen | Oranye tanah `oklch(0.52 0.15 45)` | Satu-satunya penanda "perlu tindakan": belum setor, perlu diulang, kesalahan pada ayat |
| Font UI | Plus Jakarta Sans Variable (self-hosted `@fontsource-variable/plus-jakarta-sans`) | Angka tegas untuk ayat dan nilai, karakter humanis; sudah teruji di proyek lain |
| Font Arab | Amiri Quran (OFL, `@fontsource/amiri-quran`) sampai lisensi KFGQPC Uthmanic HAFS diverifikasi | Pustaka pilihan standar (Amiri/Naskh); lisensi jelas untuk dibundel offline |
| Radius dan bayangan | Rapat: kontrol 6 px, panel 8 px; border sebagai pemisah; bayangan hanya dialog/popover | Profil Kerja |
| Ikon | Lucide stroke 1,75; 16 px di tombol/tabel/menu, 20 px header modul | Standar foundation |
| Tema | Terang dan gelap, mengikuti sistem dengan pilihan manual | Halaqah ba'da Subuh dan Maghrib sering di ruang redup |

### Token warna

Kontras dihitung 19 Desember 2026 (sRGB, WCAG 2.1). Teks ≥ 4,5:1 terhadap `--card`, `--background`, dan tint; `--input` ≥ 3:1.

| Token | Terang | Gelap | Dipakai untuk |
| --- | --- | --- | --- |
| `--background` | `oklch(0.977 0.006 150)` #F5F9F5 | `oklch(0.185 0.012 150)` #0F1410 | latar aplikasi |
| `--card` | `oklch(1 0 0)` #FFFFFF | `oklch(0.225 0.013 150)` #181E19 | daftar, formulir, lembar ayat, sidebar terang |
| `--foreground` | `oklch(0.23 0.02 150)` #162018 (16,8:1) | `oklch(0.95 0.008 150)` #EBF0EC (14,8:1) | teks utama |
| `--muted-foreground` | `oklch(0.47 0.014 150)` #565D57 (6,8:1) | `oklch(0.75 0.012 150)` #A9B0AA (7,7:1) | label, meta |
| `--border` | `oklch(0.905 0.008 150)` #DCE1DD | `oklch(0.33 0.014 150)` #303732 | pemisah dekoratif |
| `--input` | `oklch(0.60 0.014 150)` #7B837C (3,9:1) | `oklch(0.52 0.014 150)` #636B65 (3,1:1) | tepi input, checkbox, segmen |
| `--primary` / `--primary-foreground` | `oklch(0.52 0.15 150)` #007F35 / putih (5,1:1) | `oklch(0.80 0.17 150)` #5EDB81 / `oklch(0.22 0.04 150)` #0B2010 (9,8:1) | aksi utama, menu aktif, fokus, ruas pita juz |
| `--tint-primary` | `oklch(0.96 0.035 150)` #E2F9E6 (primary di atasnya 4,6:1) | `oklch(0.31 0.05 150)` #1C3723 (7,4:1) | baris terpilih, status selesai |
| `--accent-attention` | `oklch(0.52 0.15 45)` #AB4400 (5,9:1) | `oklch(0.76 0.13 50)` #F39762 (7,5:1) | belum setor, perlu diulang, penanda kesalahan |
| `--tint-attention` | `oklch(0.95 0.03 45)` | `oklch(0.30 0.04 45)` | latar penanda kesalahan pada ayat/kata |
| `--success` | `oklch(0.50 0.12 155)` | `oklch(0.75 0.13 155)` | lulus, tersimpan |
| `--warning` | `oklch(0.52 0.11 70)` | `oklch(0.80 0.12 75)` | target belum tercapai, belum sinkron |
| `--destructive` | `oklch(0.53 0.19 27)` | `oklch(0.70 0.16 27)` | hapus, batalkan hasil, gagal |
| `--ring` | = `--primary` | = `--primary` | fokus 2 px, offset 2 px |
| `--hover` | `oklch(0.955 0.01 150)` #ECF2ED | `oklch(0.26 0.015 150)` #1F2620 | baris dan item menu saat hover |

### Peta kategori (`--chart-1..6`)

Makna tetap di seluruh aplikasi; tidak pernah dipakai untuk status.

| Token | Kategori | Ikon Lucide | Terang | Gelap |
| --- | --- | --- | --- | --- |
| `--chart-1` | Ziyadah (hafalan baru) | `book-open` | `oklch(0.50 0.09 195)` | `oklch(0.74 0.10 195)` |
| `--chart-2` | Murajaah | `repeat` | `oklch(0.50 0.13 255)` | `oklch(0.72 0.11 255)` |
| `--chart-3` | Tasmi' | `mic` | `oklch(0.50 0.14 305)` | `oklch(0.72 0.12 305)` |
| `--chart-4` | Penilaian | `clipboard-check` | `oklch(0.52 0.11 80)` | `oklch(0.78 0.11 80)` |
| `--chart-5` | Target | `target` | `oklch(0.52 0.16 350)` | `oklch(0.74 0.13 350)` |
| `--chart-6` | Libur | `calendar-off` | `oklch(0.52 0.03 250)` | `oklch(0.72 0.03 250)` |

### Tipografi

Skala default foundation (`text-xs` 12 … `text-3xl` 30), dasar panel `text-sm` 14 px. Teks Arab: `--quran-size` default 28 px (dapat diatur 22–40 px), `line-height` 2,3, `lang="ar" dir="rtl"`; harakat tidak boleh terpotong. Format data mengikuti [aturan 07](../../standard-project/admin-panel-standards/rules/07-content-and-guidance.md): `19 Des 2026`, `06.52`, `87,5`, `—` untuk kosong; halaman perkiraan `≈ 1,5 hlm`.

## Tata letak dan navigasi

- Jendela minimum 1024×640, sasaran utama 1366×768. **Penyimpangan UI-1**: aplikasi desktop tidak punya tampilan 360 px; diuji pada 1024, 1366, dan 1920 px. Dicatat di sini sebagai override.
- Sidebar putih 240 px (ciut 64 px) dengan grup berikon: **Halaqah** (Hari ini, Santri, Penilaian, Al-Qur'an), **Laporan** (Rekap hafalan), **Persiapan** (Kelompok halaqah, Kurikulum hafalan, Kriteria nilai, Kalender libur), **Lainnya** (Pengaturan, Cadangan data). Pengaturan punya tab Umum, Setoran dan kelancaran, Riwayat perubahan, Tentang aplikasi. Item aktif: latar `--tint-primary`, teks `--primary` 600, garis 3 px kiri; tetap terlihat saat diciutkan.
- Topbar tipis: breadcrumb, pilih kelompok halaqah, tanggal aktif, switch tema. Judul halaman di area kerja (`text-2xl`).
- Pintasan keyboard di dalam aplikasi (kebutuhan produk, aturan 07 terpenuhi): `↑/↓` santri, `Z/M/T` jenis setoran, `1–3` kelancaran, `+/−` jumlah salah, `Enter` simpan, `Shift+Enter` simpan lalu santri berikutnya, `Ctrl+Z` undo anotasi.

## Fokus per layar

Mockup: [mockup/mutabaah-tahfidz.figcraft](mockup/mutabaah-tahfidz.figcraft) (nama frame sama dengan nomor di bawah, akhiran `-terang` / `-gelap`).

| Frame | Layar | Satu titik fokus |
| --- | --- | --- |
| 01 | Hari ini | Daftar halaqah dengan status setor dan formulir setoran santri terpilih, berdampingan |
| 02 | Santri | Tabel santri dengan hafalan terakhir dan hari setor terakhir |
| 03 | Profil santri | Hafalan 30 juz besar; grafik menjawab "berapa ayat ziyadah tiap pekan, 12 pekan terakhir" |
| 04 | Penilaian (lembar) | Lembar ayat (kiri) dan nilai sementara (kanan) |
| 05 | Kriteria nilai | Tabel kriteria dengan jumlah bobot = 100 |
| 06 | Rekap untuk wali | Pratinjau cetak A4 dan teks WhatsApp |
| 07 | Cadangan data | Tombol "Cadangkan sekarang" dan waktu pencadangan terakhir |
| 08 | Penilaian (daftar) | Penilaian yang belum selesai dan tombol Mulai penilaian |
| 09 | Al-Qur'an | Teks mushaf per surah/juz/halaman dengan atribusi Tanzil |
| 10 | Rekap hafalan | "Siapa yang belum mencapai target ziyadah pekan ini?" |
| 11 | Kelompok halaqah | Anggota halaqah terpilih dan pindah halaqah |
| 12 | Kurikulum hafalan | Urutan rentang hafalan, target bulan, dan jumlah santri yang sudah hafal |
| 13 | Kalender libur | Kalender bulan dengan libur pekanan dan libur khusus |
| 14–17 | Pengaturan | Tab Umum, Setoran dan kelancaran, Riwayat perubahan, Tentang aplikasi |
| 18 | Mulai pertama kali | Empat langkah persiapan, satu langkah per layar |
| 19 | Dialog | Tambah santri, pulihkan data (ketik GANTI DATA), batalkan nilai dengan alasan |
| 20 | Hari ini saat libur | Keadaan libur + menu samping versi ikon (64 px) |
| 00 | Komponen tampilan | Token, huruf, kontrol, status, kondisi layar |

## Keadaan

Setiap layar data punya keadaan memuat (skeleton baris), kosong (sebab + satu tindakan), gagal (`ApiError.message` + Coba lagi), dan konflik khusus sesi penilaian. Status simpan otomatis ditulis di dekat judul sesi ("Menyimpan…", "Tersimpan 10.42", "Gagal menyimpan · Coba lagi"), bukan toast. Aksi destruktif (batalkan hasil, restore) memakai dialog konfirmasi di tengah. Akses ditolak tidak berlaku: aplikasi satu pengguna tanpa peran.

## Gerbang anti-generik (diisi saat implementasi)

Diverifikasi 19 Desember 2026 melalui `vite preview` + Playwright (tangkapan layar terang dan gelap pada 1024×640 dan 1366×768) dengan mock IPC sementara di konteks QA (tidak masuk repository).

| Pemeriksaan | Hasil |
| --- | --- |
| Token warna terang dan gelap sesuai tabel | Lulus (`tokens.css` memakai nilai `oklch` persis tabel di atas) |
| Tanpa deret kartu statistik, gradien, glow, kaca, atau latar krem | Lulus (tidak ada glassmorphism, gradient, glow, atau stat card row) |
| Oranye (`--accent-attention`) hanya untuk "perlu tindakan" | Lulus (belum setor, perlu diulang, target belum tercapai, penanda kesalahan) |
| Warna `--chart-1..6` hanya untuk kategori kegiatan | Lulus (Ziyadah, Murajaah, Tasmi', Penilaian, Target, Libur) |
| Status selalu ikon + kata | Lulus (`StatusBadge` selalu merender ikon Lucide 16 px + label teks) |
| Pita 30 juz terbaca tanpa warna | Lulus (tinggi ruas berbeda: penuh 100%, setengah 50%, dasar 2–3 px) |
| Font self-hosted offline tanpa CDN | Lulus (`@fontsource-variable/plus-jakarta-sans` dan `@fontsource/amiri-quran`) |
| Fokus keyboard terlihat (`outline: 2px`, offset 2 px) | Lulus (`:focus-visible` di `tokens.css`) |
| Bahasa di layar sesuai tabel | Lulus (tidak ada istilah "Sesi penilaian", "Rubrik", "Backup", "Ciutkan") |
| Responsif 1024×640 dan 1366×768 | Lulus setelah perbaikan overflow 1024 px (`col-pita` tersembunyi di `<= 1180px`, `.sidebar-nav` scroll vertikal, tombol aksi formulir muat tanpa gulir pada 1366×768) |
| Tanpa data karangan di kode aplikasi | Lulus (seluruh layar membaca data dari `desktop/src/api/client.ts`) |
| Pemeriksaan Tauri native langsung | Belum dijalankan di sesi ini (memerlukan kompilasi/jendela native `tauri dev` di lingkungan pemilik) |

## Bahasa di layar

Kata sehari-hari guru tahfidz, bukan istilah perangkat lunak. Disisir dengan antislop-ui, 19 Desember 2026.

| Dipakai | Bukan |
| --- | --- |
| Penilaian, Kriteria nilai, Kurikulum hafalan | Sesi penilaian, Rubrik, Program hafalan |
| Rekap hafalan | Progres dan laporan, Dashboard |
| Cadangan data, Cadangkan sekarang | Backup |
| Hafalan terakhir, Hafalan 30 juz | Posisi terakhir, Pita 30 juz |
| Sembunyikan menu | Ciutkan |
| Catatan untuk wali santri (boleh kosong) | opsional |
| Salah isi, Terkunci | Galat, Nonaktif |
| Data sedang dibuka di jendela lain | Database terkunci oleh proses lain |

"Pita 30 juz" tetap nama motif di dokumen desain; di layar ditulis "Hafalan 30 juz". Nama command dan tabel backend tidak berubah.
