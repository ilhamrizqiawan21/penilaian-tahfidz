<img src="docs/images/logo.svg" alt="" width="96">

# Mutaba'ah Tahfidz

Aplikasi gratis untuk guru tahfidz. Catat setoran harian santri, nilai hafalannya, dan siapkan rekap untuk wali. Aplikasi berjalan di komputer tanpa internet, dan data santri tersimpan di komputer Anda sendiri.

**[Unduh versi terbaru](https://github.com/ilhamrizqiawan21/penilaian-tahfidz/releases/latest)** untuk Windows 64-bit atau Fedora.

![Layar Hari ini: daftar santri, status setoran, dan formulir setoran](docs/images/hari-ini.png)

## Yang bisa dilakukan

- **Mencatat setoran** ziyadah, murajaah, dan tasmi'. Daftar Hari ini menunjukkan siapa yang belum setor.
- **Menilai hafalan** dengan mengeklik kata yang salah pada teks ayat. Nilai berkurang sesuai kriteria yang Anda atur.
- **Memantau hafalan 30 juz** dan target setiap santri.
- **Membuat rekap untuk wali**: dicetak, disimpan sebagai PDF, atau disalin sebagai teks WhatsApp.
- **Mengunduh rekap halaqah** sebagai Excel atau PDF.
- **Memakai Bahasa Indonesia atau Bahasa Melayu**, dipilih di bagian atas aplikasi.
- **Mencadangkan data** ke berkas yang dikunci dengan kata sandi.

| Lembar penilaian | Profil santri |
|---|---|
| ![Lembar penilaian dengan kata yang ditandai salah](docs/images/lembar-penilaian.png) | ![Profil santri dengan grafik ziyadah tiap pekan](docs/images/profil-santri.png) |

![Rekap untuk wali dengan pratinjau cetak dan teks WhatsApp](docs/images/rekap-wali.png)

Nama dan nilai pada gambar adalah data contoh.

## Memasang

### Windows

1. Unduh berkas berakhiran `x64-setup.exe` dari [halaman unduhan](https://github.com/ilhamrizqiawan21/penilaian-tahfidz/releases/latest), lalu buka.
2. Bila muncul "Windows protected your PC", pilih **More info**, lalu **Run anyway**. Peringatan ini muncul karena installer belum ditandatangani secara digital.

Pemasangan mungkin memerlukan internet untuk mengunduh WebView2 dari Microsoft.

### Fedora

Unduh berkas `.rpm`, lalu jalankan di folder unduhan:

```
sudo dnf install ./Mutabaah.Tahfidz-*.x86_64.rpm
```

## Menjaga data

Data hanya ada di komputer Anda, jadi buat cadangan secara rutin lewat menu **Cadangan data** dan simpan salinannya di flashdisk. Catat kata sandinya, karena cadangan tidak bisa dibuka tanpa kata sandi itu.

Untuk memperbarui, buat cadangan dulu, lalu pasang versi baru.

## Melaporkan masalah

Tulis di [halaman Issues](https://github.com/ilhamrizqiawan21/penilaian-tahfidz/issues). Halaman itu terbuka untuk umum, jadi jangan sertakan nama atau data santri.

## Untuk pengembang

- [desktop/](desktop/README.md): aplikasi desktop (Tauri, Rust, React).
- [docs/WEB.md](docs/WEB.md): versi web (Laravel), tidak termasuk dalam unduhan.
- [docs/PRD.md](docs/PRD.md): cakupan dan perilaku aplikasi.

## Lisensi

Kode aplikasi ini berlisensi [MIT](LICENSE).

Teks Al-Qur'an berasal dari [Tanzil Project](https://tanzil.net/) dengan lisensi CC BY 3.0 dan [ketentuannya sendiri](desktop/src-tauri/resources/quran/LICENSE-TANZIL.txt): boleh disalin, tetapi teksnya tidak boleh diubah dan sumbernya harus disebut. Huruf Plus Jakarta Sans dan Amiri Quran berlisensi OFL 1.1.

## Pembuat

© 2026 Ilham Rizqiawan, S.Pd. Kontak: WhatsApp [0895802329062](https://wa.me/62895802329062) atau [ilham.didzacorp.com](https://ilham.didzacorp.com/).
