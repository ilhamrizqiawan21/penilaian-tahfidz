# APK Mutaba'ah Tahfidz

Proyek Android berada di `desktop/src-tauri/gen/android`. Aplikasi memakai React, perintah Tauri, dan core Rust yang sama dengan desktop. Data SQLite tersimpan di direktori privat aplikasi pada masing-masing perangkat. Tidak ada sinkronisasi otomatis.

## Build lokal

Gunakan JDK 17, Android SDK Platform 36, Build Tools 36.0.0, NDK 28.2.13676358, Node.js sesuai `.node-version` dan Rust stabil melalui rustup. Atur `JAVA_HOME`, `ANDROID_HOME` dan `NDK_HOME` sesuai lokasi instalasi. Sertakan direktori bin JDK dan platform-tools dalam PATH.

Dari direktori utama repo, jalankan perintah berikut.

```sh
rustup target add aarch64-linux-android
cd desktop
npm ci
npm run apk:debug
```

Gradle menaruh APK di bawah `src-tauri/gen/android/app/build/outputs/apk/`. Gunakan ponsel ARM64 dengan Android 7 atau lebih baru dan WebView terkini. APK debug hanya untuk pengujian dengan data fiktif. Jangan menjalankan ulang `android init` pada proyek yang sudah dibuat karena konfigurasi Android telah disesuaikan.

## APK rilis

Jalankan `npm run apk:release` dari `desktop/`. Hasilnya `Mutabaah-Tahfidz-<versi>.apk` di `src-tauri/gen/android/app/build/outputs/apk/`.

Gradle membaca kunci dari `~/.config/mutabaah-tahfidz/keystore.properties`, atau dari berkas yang ditunjuk `MUTABAAH_KEYSTORE_PROPERTIES`. Isinya `storeFile`, `keyAlias`, dan `password`. Tanpa berkas itu APK tidak ditandatangani dan tidak bisa dipasang. Jangan menaruh kunci atau kata sandinya di repo. Simpan salinan keduanya di tempat lain, karena pembaruan hanya bisa dipasang bila ditandatangani dengan kunci yang sama.

APK debug dan rilis memakai kunci berbeda. Untuk berpindah, cadangkan data, hapus aplikasi lama, pasang yang baru, lalu pulihkan.

## Pemeriksaan di perangkat

1. Gunakan perangkat uji tanpa data guru. Pasang APK, aktifkan mode pesawat, lalu buka aplikasi.
2. Tunggu impor selesai dan selesaikan pengaturan awal. Buka halaman mushaf 1 dan 604.
3. Tambahkan santri fiktif dan satu setoran. Tutup aplikasi sepenuhnya, buka kembali dan periksa setoran serta mushaf.
4. Periksa navigasi kembali, keyboard, orientasi layar dan area sistem. Catat perangkat, versi Android dan versi WebView.

Pada Android, Rust menyertakan teks dan metadata mushaf ketika kompilasi. Saat pertama dibuka, aplikasi memeriksa integritas kedua aset melalui fungsi impor yang sama dengan desktop. Pemberitahuan Tanzil tetap disertakan. Cadangan otomatis Android dinonaktifkan di manifest.
