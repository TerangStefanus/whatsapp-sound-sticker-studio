# Sound Sticker Studio

**Bahasa Indonesia** · [English](README.en.md)

Aplikasi lokal untuk Windows dan macOS. Buat stiker bersuara dari video atau gambar, lalu kirim sebagai satu stiker WhatsApp ke chat **Message Yourself** milikmu.

## Unduh dan buka

1. Unduh [Sound-Sticker-Studio.zip](https://github.com/TerangStefanus/whatsapp-sound-sticker-studio/releases/latest) dari halaman rilis, lalu ekstrak seluruh isi ZIP.
2. Klik dua kali **Start Studio.cmd** di Windows x64 atau **Start Studio.command** di Mac Apple Silicon maupun Intel. Kalau file di Mac kehilangan izin eksekusi setelah diekstrak, buka Terminal di folder hasil ekstrak, jalankan `chmod +x 'Start Studio.command'`, lalu buka lagi. Skrip peluncur tidak ditandatangani penerbit.
3. Pembukaan pertama perlu internet jika ada dependensi yang belum terpasang. Peluncur memakai Node.js dan FFmpeg yang cocok, atau mengunduh versi yang sudah ditetapkan dan memeriksa checksum SHA-256. Paket npm dipasang sesuai lockfile dengan skrip pemasangan dinonaktifkan. File tersebut dipakai lagi saat Studio dibuka kembali.
4. Peluncur akan membuka [Studio lokal](http://127.0.0.1:48761/). Biarkan jendela peluncur tetap terbuka selama memakai Studio. Tekan **Ctrl+C** di jendela itu untuk menghentikan server.

### Pasang shortcut aplikasi

Di Chrome atau Edge, pilih **Install Studio** jika tombolnya muncul, atau gunakan opsi pemasangan aplikasi di menu browser. Di Safari pada macOS Sonoma atau lebih baru, pilih **File → Add to Dock**. Shortcut ini memberi Studio ikon dan jendela sendiri. Setelah komputer dinyalakan ulang, jalankan peluncur untuk menghidupkan server lokal sebelum membuka shortcut.

### Jalankan secara manual

Gunakan Node.js 24 atau lebih baru, FFmpeg dengan `libwebp_anim` dan `libopus`, serta FFprobe. Jalankan `npm ci --ignore-scripts --no-audit --no-fund`, lalu `npm start`. Atur `STUDIO_FFMPEG_DIR` jika FFmpeg dan FFprobe berada di luar PATH. Di Windows, kamu juga bisa atur `NODE_EXE` jika Node.js berada di luar PATH.

## Buat dan kirim stiker

1. Seret file ke Studio. Format yang didukung meliputi MP4, MOV, WebM, GIF, PNG, JPEG, WebP diam, dan BMP. Gunakan video atau GIF jika ingin sumber yang bergerak.
2. Studio menyarankan potongan persegi berdasarkan tepi dan gerakan dalam gambar. Geser posisi potongan langsung di pratinjau atau lewat pengaturan posisi dan zoom. Klik **Auto focus** untuk menghitung ulang potongan dari rentang video yang dipilih.
3. Masukkan waktu mulai dan akhir, lalu klik **Render preview**. Studio memakai suara asli dari potongan video. Untuk gambar atau sumber tanpa suara, tambahkan file WAV, MP3, Ogg/Opus, FLAC, M4A, atau AAC. Audio tambahan diputar dari awal. Jika durasinya lebih pendek, Studio mengisi sisanya dengan bagian hening.
4. Cek animasi dan dengarkan pratinjaunya. Studio membatasi klip hingga 10 detik dan setiap lampiran hingga 950.000 byte. Studio dapat menurunkan jumlah frame per detik atau kualitas gambar agar muat.
5. Klik **Connect**. Di ponsel, buka **WhatsApp → Perangkat tertaut → Tautkan perangkat**, lalu pindai QR dari Studio. Pilih **Enlarge QR** untuk memperbesar kode. Kalau QR kedaluwarsa, klik **Connect** lagi.
6. Klik **Send to Message Yourself**, lalu konfirmasi dengan **Send sound sticker**. Studio memakai akun yang baru ditautkan untuk menentukan chat tujuan. Buka chat sendiri di WhatsApp dan ketuk stiker untuk memastikan suaranya bisa diputar.

**Disconnect** memutus koneksi dan menyimpan sesi di komputer untuk dipakai kembali. **Delete session** memutus koneksi serta menghapus kredensial dan cadangan sesi lokal. Kalau kamu juga ingin mencabut akses dari sisi akun, hapus Studio dari daftar **Perangkat tertaut** di WhatsApp.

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

Sumber unduhan dependensi peluncur tersedia di [Node.js](https://nodejs.org/download), [Gyan FFmpeg untuk Windows](https://github.com/GyanD/codexffmpeg/releases/tag/9.1), [Martin Riedl FFmpeg untuk macOS](https://ffmpeg.martin-riedl.de/), dan [registri npm](https://registry.npmjs.org/).
