# Sound Sticker Studio

**Bahasa Indonesia** · [English](README.en.md)

<img src="public/studio-icon-192.png" alt="Ikon Sound Sticker Studio" width="96">

Aplikasi lokal untuk Windows dan macOS, dengan APK pratinjau untuk Android. Buat stiker bersuara dari video atau gambar, lalu kirim sebagai satu stiker WhatsApp ke chat **Message Yourself** milikmu.

[Dokumentasi pengembangan](docs/DEVELOPMENT_PROGRESS.md)

## Unduh dan buka

Buka [halaman rilis desktop](https://github.com/TerangStefanus/whatsapp-sound-sticker-studio/releases/latest), lalu unduh ZIP untuk Windows atau Mac dari bagian **Assets**. Untuk menguji perubahan terbaru, buka [hasil build desktop](https://github.com/TerangStefanus/whatsapp-sound-sticker-studio/actions/workflows/launchers.yml?query=branch%3Aandroid-rust-preview), pilih proses yang lulus, lalu unduh ZIP yang sesuai dari bagian **Artifacts** selagi tersedia.

### Android (APK pratinjau)

Jika kamu punya akses ke [draft rilis Android](https://github.com/TerangStefanus/whatsapp-sound-sticker-studio/releases/tag/untagged-27a210e1ad62f6ce44df), unduh APK **ARM64** dari **Assets**, buka file di HP, lalu instal. Setelah itu, buka Studio dari ikon aplikasi. APK memakai pemilih file Android dan memproses video di HP.

Di bagian WhatsApp, nomor Indonesia yang dimulai dengan `08` atau `8` otomatis memakai kode `+62`. Ketuk **Get linking code**, lalu masukkan kodenya di **WhatsApp → Perangkat tertaut → Tautkan perangkat → Tautkan dengan nomor telepon**. APK menyimpan sesi perangkat tertaut di HP dan mencoba menyambung lagi saat dibuka.

Di build pengembangan Smart Share, pilih file di galeri atau pengelola file, ketuk **Share → Sound Sticker Studio**, lalu konfirmasi impor. Kalau kamu membagikan tautan TikTok atau YouTube, Studio menunjukkan cara mendapatkan file lewat fitur sumber yang tersedia. Setelah filenya ada, pilih dari Studio atau bagikan dari galeri. Cek [laporan tes dan status build](docs/TESTING_REPORT.md) sebelum memakai fitur baru.

<details>
<summary>Alternatif Android untuk pengujian dengan Termux</summary>

Studio berjalan di HP Android dan terbuka di browser HP. Penyiapan pertama perlu internet untuk memasang Node.js, FFmpeg, dan dependensi Studio. Penautan dan pemutaran stiker di WhatsApp pada HP masih perlu diuji.

1. Pasang [Termux dari F-Droid](https://f-droid.org/packages/com.termux/), lalu buka Termux. Simpan `Sound-Sticker-Studio-Android-Preview.zip` di folder **Download** HP.
2. Tempel perintah berikut ke Termux. Saat Android meminta izin, izinkan Termux membaca ZIP dari folder **Download**.

   ```sh
   termux-setup-storage
   pkg install unzip
   unzip "$HOME/storage/downloads/Sound-Sticker-Studio-Android-Preview.zip" -d "$HOME/sound-sticker-studio"
   bash "$HOME/sound-sticker-studio/Start Studio Android.sh"
   ```

3. Biarkan Termux tetap berjalan. Setelah browser terbuka, pilih video dari galeri dan klik **Render preview**. Putar suaranya sebelum menautkan akun.
4. Masukkan nomor WhatsApp dengan kode negara di panel **WhatsApp**, lalu ketuk **Get linking code**. Pindah ke WhatsApp → **Perangkat tertaut** → **Tautkan perangkat** → opsi **tautkan dengan nomor telepon**, lalu masukkan kode dari Studio. Gunakan kode itu hanya untuk sesi yang kamu mulai sendiri.
5. Kembali ke Studio. Begitu statusnya **Connected**, pilih **Send to Message Yourself** dan konfirmasi. Buka chat dengan diri sendiri dan ketuk stikernya untuk mengecek suara.

Untuk membuka lagi, jalankan baris `bash` di atas dari Termux. Untuk berhenti, tekan **Ctrl+C** di Termux. Studio membuka alamat lokal dengan kunci akses sementara, jadi buka dari launcher setiap memulai sesi baru. Kamu bisa menghapus sesi Studio dari panel **WhatsApp** dan mencabut perangkat tertaut dari WhatsApp.

Kalau FFmpeg menampilkan `CANNOT LINK EXECUTABLE` atau `cannot locate symbol`, jalankan `pkg upgrade` di Termux. Tunggu sampai selesai, lalu cek `ffmpeg -version`. Kalau nomor versinya muncul, jalankan lagi launcher Studio. [Panduan pustaka Termux](https://github.com/termux/termux-packages/wiki/Termux-execution-environment#dynamic-library-linking-errors)

</details>

### iPhone dan iPhone Simulator

**iPhone fisik.** Unduhan untuk iPhone dan undangan TestFlight belum tersedia. Instalasi memerlukan build yang ditandatangani Apple.

**iPhone Simulator di Mac.** Masuk ke GitHub, buka hasil build yang lulus, lalu pilih **Artifacts → iOS-Simulator-preview**. ZIP ini memuat versi pengembangan dengan pemilih file, pratinjau media, trim MP4, dan Share Extension. Render stiker dan ekspor ke WhatsApp masih dalam pengembangan. [Build Simulator](https://github.com/TerangStefanus/whatsapp-sound-sticker-studio/actions/workflows/ios-preview.yml?query=branch%3Aandroid-rust-preview) · [Panduan iOS](ios/README.md)

### Windows (x64)

1. Unduh [ZIP Windows](https://github.com/TerangStefanus/whatsapp-sound-sticker-studio/releases/latest/download/Sound-Sticker-Studio-Windows-x64.zip).
2. Di **Downloads**, klik kanan ZIP → **Extract All…** → **Extract**. [Panduan ekstrak ZIP dari Microsoft](https://support.microsoft.com/en-us/windows/experience/storage-filemanagement/zip-and-unzip-files)
3. Buka folder hasil ekstrak, lalu klik dua kali ikon **Sound Sticker Studio**. Nama filenya **Sound Sticker Studio.exe**. Simpan file lain di folder yang sama supaya aplikasi bisa dibuka lagi.
4. Kalau mau ikon di Desktop, klik kanan aplikasinya, lalu pilih **Show more options → Send to → Desktop (create shortcut)**.

#### Kalau Studio tidak terbuka di Windows

- **Sudah klik dua kali, tetapi jendelanya belum kelihatan:** tekan **Alt+Tab** dan cari **Sound Sticker Studio**. Kalau jendelanya sedang menyiapkan aplikasi, biarkan terbuka sampai selesai.
- **Muncul “The Studio port is already in use”:** kalau kamu masih membuka Studio versi lama, selesaikan edit yang masih terbuka. Setelah itu, tutup jendela aplikasi atau launcher lama, lalu buka Studio lagi.
- **Muncul “An Application Control policy has blocked this file”:** Windows memblokir EXE dari ZIP rilis. EXE ini belum punya tanda tangan penerbit. Biarkan pengaturan keamanan tetap aktif. Kalau ini PC kantor atau sekolah, minta bantuan pengelola perangkat. [Panduan Microsoft tentang Application Control](https://learn.microsoft.com/en-us/windows/security/application-security/application-control/app-control-for-business/)

**Pilihan lain jika EXE diblokir** adalah memakai Studio **versi browser** jika diizinkan oleh Windows.

1. Unduh [Sound-Sticker-Studio.zip](https://github.com/TerangStefanus/whatsapp-sound-sticker-studio/releases/latest/download/Sound-Sticker-Studio.zip).
2. Klik kanan ZIP → **Extract All…** → **Extract**. Buka folder hasil ekstrak dan klik dua kali **Start Studio.cmd**.
3. Tunggu sampai Studio terbuka di browser. Jika tabnya belum terbuka setelah launcher selesai menyiapkan aplikasi, buka [Studio lokal](http://127.0.0.1:48761/). Biarkan jendela launcher tetap terbuka selama memakai Studio.
4. Jika Windows juga memblokir launcher, catat pesan yang muncul dan tanyakan ke pengelola perangkat.

### Mac (Apple Silicon dan Intel)

1. Buka ** → About This Mac**. Jika tertulis **Chip Apple**, unduh [ZIP Mac Apple Silicon](https://github.com/TerangStefanus/whatsapp-sound-sticker-studio/releases/latest/download/Sound-Sticker-Studio-Mac-Apple-Silicon.zip). Jika tertulis **Processor Intel**, unduh [ZIP Mac Intel](https://github.com/TerangStefanus/whatsapp-sound-sticker-studio/releases/latest/download/Sound-Sticker-Studio-Mac-Intel.zip).
2. Di **Downloads**, klik dua kali ZIP lalu buka folder yang muncul.
3. Klik dua kali ikon **Sound Sticker Studio**. Kalau mau menyimpannya di folder aplikasi, seret **Sound Sticker Studio.app** ke **Applications**. Setelah terbuka, ikon di Dock juga bisa dipertahankan lewat **Options → Keep in Dock**.

<details>
<summary>Kalau Mac menolak membuka aplikasi</summary>

Build ini belum dinotariskan Apple, jadi macOS mungkin meminta persetujuan sekali. Jika kamu yakin ZIP berasal dari halaman rilis repo ini, coba buka aplikasinya dahulu, lalu buka **System Settings → Privacy & Security → Open Anyway** dan pilih **Open**. [Panduan Apple](https://support.apple.com/en-us/102445)

</details>

### Setelah Studio terbuka

Studio terbuka di jendela sendiri. Jika alat video belum ada, Studio mengunduhnya otomatis saat pertama dibuka. Setelah itu, kamu bisa membuat pratinjau tanpa internet. WhatsApp perlu internet untuk menautkan akun dan mengirim stiker.


## Buat dan kirim stiker

1. Seret file ke Studio. Format yang didukung meliputi MP4, MOV, WebM, GIF, PNG, JPEG, WebP diam, dan BMP. Gunakan video atau GIF jika ingin sumber yang bergerak.
2. Studio menyarankan potongan persegi berdasarkan tepi dan gerakan dalam gambar. Seret kotaknya untuk menggeser posisi, atau seret salah satu dari empat titik kecil di sudut untuk mengubah ukuran. Pengaturan posisi dan zoom juga tersedia di bawah gambar. Klik **Auto focus** untuk menghitung ulang potongan.
3. Masukkan waktu mulai dan akhir, lalu klik **Render preview**. Studio memakai suara asli dari potongan video. Untuk gambar atau sumber tanpa suara, tambahkan file WAV, MP3, Ogg/Opus, FLAC, M4A, atau AAC. Audio tambahan diputar dari awal. Jika durasinya lebih pendek, Studio mengisi sisanya dengan bagian hening.
4. Tunggu sampai gambar stiker muncul di panel **Preview**. Cek animasi dan dengarkan suaranya sebelum mengirim. Studio membatasi klip hingga 10 detik dan setiap lampiran hingga 950.000 byte. Studio dapat menurunkan jumlah frame per detik atau kualitas gambar agar muat.
5. Klik **Connect**. Di ponsel, buka **WhatsApp → Perangkat tertaut → Tautkan perangkat**, lalu pindai QR dari Studio. Pilih **Enlarge QR** untuk memperbesar kode. Kalau QR kedaluwarsa, klik **Connect** lagi.
6. Klik **Send to Message Yourself**, lalu konfirmasi dengan **Send sound sticker**. Studio memakai akun yang baru ditautkan untuk menentukan chat tujuan. Buka chat sendiri di WhatsApp dan ketuk stiker untuk memastikan suaranya bisa diputar.

**Disconnect** memutus koneksi dan menyimpan sesi di komputer untuk dipakai kembali. **Delete session** memutus koneksi serta menghapus kredensial dan cadangan sesi lokal. Kalau kamu juga ingin mencabut akses dari sisi akun, hapus Studio dari daftar **Perangkat tertaut** di WhatsApp.

## Dukung Studio

Kami sedang menyiapkan halaman dukungan sukarela di Trakteer. Ide nama unitnya antara lain **Kopi**, **Donat**, **Milk Tea**, atau **Makan Besar**. Tautannya akan dicantumkan setelah halaman kreator siap. Semua fitur Studio tetap bisa dipakai gratis. [Cara kerja unit Trakteer](https://help.trakteer.id/help-center/articles/1/4/apa-itu-unit-trakteer)

## Privasi dan keamanan akun WhatsApp

**Studio tidak mengumpulkan isi chat, daftar kontak, atau riwayat WhatsApp.** Studio menggunakan data minimum untuk menautkan perangkat dan mengirim ke chat sendiri, yaitu pengenal akun sendiri, kredensial perangkat tertaut, dan kunci sesi Signal. Data itu diperlukan supaya WhatsApp mengenali perangkat dan bisa mengenkripsi pesan.

Kredensial dan kunci sesi tersimpan di luar folder proyek. Di Windows lokasinya `%LOCALAPPDATA%\SoundStickerStudio\auth`. Di Mac lokasinya `~/Library/Application Support/SoundStickerStudio/auth`. Keduanya berada di komputer yang menautkan akun dan tidak masuk ke GitHub.

Studio menonaktifkan sinkronisasi riwayat, melewati permintaan data awal Baileys, dan mengabaikan chat lain. WhatsApp masih dapat mengirim lalu lintas protokol yang diperlukan oleh perangkat tertaut. Studio tidak menyimpan isi pesan, kontak, atau riwayat tersebut.

QR, crop, dan konversi diproses di komputer kamu. Studio mengirim stiker dan audionya ke WhatsApp hanya setelah kamu mengonfirmasi pengiriman. Studio tidak memakai layanan konversi eksternal, analitik, telemetri, atau penyimpanan cloud untuk media dan sesi.

**Baileys adalah pustaka pihak ketiga.** Studio tidak bisa menjamin akun bebas dari pembatasan WhatsApp atau koneksinya selalu kompatibel. Kamu bisa mencabut akses kapan saja melalui **Perangkat tertaut** di ponsel. [Proyek Baileys](https://github.com/WhiskeySockets/Baileys)

## Server lokal dan file sementara

Server Studio hanya mendengarkan di `127.0.0.1:48761`. Studio memeriksa asal permintaan, header Host, dan token sesi server untuk permintaan sensitif.

File pemrosesan berada di folder sementara sistem operasi. Studio menghapusnya saat kamu mengosongkan atau mengganti sumber, atau saat server dihentikan secara normal. Jika proses dihentikan paksa, folder sementara dengan nama `sound-sticker-*` bisa tertinggal.

## Referensi dan atribusi

Studio mempelajari format stiker bersuara dari dua repo referensi dan satu diskusi Baileys. Dari `alkhrzmy/wa-sound-sticker`, Studio mengikuti cara mencocokkan audio dengan WebP lewat EXIF. Dari `raditted/whatsapp-sound-sticker`, Studio mengikuti konversi Opus dua tahap. Diskusi Baileys #2932 menjadi rujukan struktur pesan native pada field protobuf `134`. [alkhrzmy/wa-sound-sticker](https://github.com/alkhrzmy/wa-sound-sticker) · [raditted/whatsapp-sound-sticker](https://github.com/raditted/whatsapp-sound-sticker) · [Baileys #2932](https://github.com/WhiskeySockets/Baileys/issues/2932)

Antarmuka, alur konversi lokal, dan pembatasan pengiriman ke chat sendiri ditulis untuk Studio ini. Kedua repo rujukan tidak dipasang sebagai dependensi, dan skrip pemasangannya tidak dijalankan oleh Studio. Studio memakai Baileys dan FFmpeg sebagai dependensi pihak ketiga. Studio adalah proyek independen tanpa afiliasi dengan WhatsApp atau Meta.

## Protokol dan audit dependensi

- Studio menghubungkan WebP dan audio lewat hash SHA-256 pada tag EXIF `0x5741`. Audio dikonversi dalam dua tahap ke Ogg/Opus mono 48 kHz untuk menyiapkan pemutaran di ponsel. [Referensi format WebP dan protobuf](https://github.com/alkhrzmy/wa-sound-sticker) · [Referensi konversi Opus](https://github.com/raditted/whatsapp-sound-sticker)
- Baileys 7.1.1 dan protococktail 2.1057646942.0 sudah bisa menulis field pesan native yang sebelumnya hilang. Studio memeriksa jalur protobuf `134 → 1 → 26 → 26`, termasuk saat pesan dibungkus untuk perangkat milik akun sendiri. Studio memberi Baileys properti tambahan untuk mengenali pesan sebagai stiker. Hasil serialisasi tetap berisi satu pesan stiker bersuara. [Baileys #2932](https://github.com/WhiskeySockets/Baileys/issues/2932)
- Sebelum pemasangan awal, pemeriksaan mencakup sumber unduhan, hash integritas, versi, dan skrip pemasangan dalam lockfile. Pemeriksaan kode difokuskan pada protokol, jalur kirim, penyimpanan sesi, pembuatan QR, dan implementasi rujukan. Pada 8 Desember 2026, `npm audit` melaporkan nol kerentanan yang diketahui. Pemeriksaan ini belum mencakup verifikasi independen build Rust/WASM atau peninjauan setiap baris dependensi turunan.

Jalankan peluncur dengan `--test` atau gunakan `npm test` setelah pemasangan untuk menguji konversi offline, HTTP lokal, dan protobuf. Pengujian rilis v1.0.0 lulus di Windows, Mac Apple Silicon, dan Mac Intel. Pemutaran di WhatsApp perlu diperiksa setelah ponsel ditautkan dan pengiriman dikonfirmasi. [Hasil pengujian rilis](https://github.com/TerangStefanus/whatsapp-sound-sticker-studio/actions/runs/47967918130)

Aplikasi desktop memakai [Electron](https://www.electronjs.org/). Studio memakai [Gyan FFmpeg untuk Windows](https://github.com/GyanD/codexffmpeg/releases/tag/9.1) dan [Martin Riedl FFmpeg untuk macOS](https://ffmpeg.martin-riedl.de/) jika alat video lokal belum tersedia.

<details>
<summary>Pemasangan manual untuk pengembang</summary>

Untuk versi browser, unduh `Sound-Sticker-Studio.zip`, lalu klik **Start Studio.cmd** atau **Start Studio.command**. Launcher ini memeriksa checksum Node.js dan FFmpeg yang diunduh, serta memasang paket sesuai lockfile dengan skrip pemasangan dinonaktifkan.

Untuk menjalankan dari kode sumber, gunakan Node.js 24 atau lebih baru, FFmpeg dengan `libwebp_anim` dan `libopus`, serta FFprobe. Dari folder proyek, jalankan `npm ci --ignore-scripts --no-audit --no-fund`, lalu `npm start`. Atur `STUDIO_FFMPEG_DIR` jika FFmpeg dan FFprobe berada di luar PATH. Di Windows, kamu juga bisa atur `NODE_EXE` jika Node.js berada di luar PATH.

</details>
