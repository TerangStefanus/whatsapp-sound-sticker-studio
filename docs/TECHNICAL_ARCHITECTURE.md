# Technical architecture and repository audit

Baseline terverifikasi 13 Desember 2026. Branch `android-rust-preview` dan remote menunjuk ke `b5bcd88`. `main` masih `023bdea`. Audit meliputi entry point, jalur data, manifest, paket, workflow dan tes. Ini merupakan tinjauan source dan artefak yang tersedia, belum audit menyeluruh seluruh transitif.

| Komponen | Kondisi baseline | Utang teknis |
|---|---|---|
| Editor bersama | `public/` dengan JavaScript dan CSS. Desktop membungkusnya dengan Electron dan APK memakai Android WebView. | State editor di memori, satu proyek, tanpa pemulihan draf. Layar kecil perlu diuji terpisah. |
| Server | `server.mjs` mengikat loopback, memeriksa host/origin/token dan mengunci mutasi. | Batas request cukup kasar, render serial, cleanup saat proses mati belum pasti. Sumber lama dibaca ke buffer besar sebelum ditulis. |
| Media | `media.mjs` menjalankan FFmpeg/FFprobe dengan format terpilih. `webp.mjs` menulis EXIF dan validator Rust/WASM dipakai pada build Android. | Batas lama berbeda dari batas resmi pack. Progres/pembatalan dan benchmark perangkat fisik belum ada. |
| WhatsApp | Baileys 7.1.1 dan `qrcode` 1.5.4 dikunci. Sesi dan material Signal lokal, sinkronisasi riwayat mati, penerima dibatasi ke akun sendiri dan pengiriman butuh konfirmasi. | Jalur protokol legacy, klaim privasi perlu diverifikasi lewat traffic capture dan penggunaan akun. WhatsApp bisa mengirim lalu lintas protokol. |
| Desktop | Launcher Windows/macOS, Electron 45.6.1 dan FFmpeg terverifikasi unduhannya. Tes build Windows dan kedua jenis Mac lulus pada baseline. | Paket preview berbeda dari rilis publik. Signing produksi belum siap. |
| Android | Java Activity, WebView, Node/FFmpeg dari Termux, native per ABI; min 29 / target 36. APK ARM64 preview sebelumnya 82.95 MB. | Build PowerShell, repo paket Termux rolling, apk key preview, belum ada AAB atau pengujian 16 KB di perangkat. Audit statis 108 ELF per ABI tidak menemukan `PT_LOAD` di bawah 16 KiB. |
| Lisensi dan CI | Lockfile tersedia; Git tracked files tidak memiliki `LICENSE` proyek. CI desktop dan Rust media sudah ada. | Verifikasi lisensi paket transitif, sumber sesuai versi build, toolchain dan FFmpeg flags sebelum redistribusi produksi. |

Endpoint advisori resmi npm tidak mengembalikan advisory untuk 89 nama paket produksi dan versi dalam lockfile saat diperiksa. Pemeriksaan ini tidak mencakup library native Termux, runtime Electron, FFmpeg, atau audit kode seluruh dependensi. [npm audit dan Bulk Advisory Endpoint](https://docs.npmjs.com/cli/v11/commands/npm-audit#bulk-advisory-endpoint)

## Jalur Smart Share pertama

Android mengirim intent ke Activity. `SharedMedia` hanya mengambil `content://` dengan grant Android dan menerima teks terbatas. Pengguna memilih satu file dan secara sadar memulai impor. File disalin dengan batas ukuran ke cache aplikasi, lalu dipost ke endpoint loopback yang sudah dipakai pemilih file. Native mengirim peristiwa JSON ke WebView tepercaya tanpa interface JavaScript yang bisa dipanggil oleh halaman. Endpoint tetap memeriksa token, origin, MIME yang disimpulkan lalu diverifikasi FFprobe, dan validasi media. Server menulis kiriman sebagai stream ke file sementara. Sumber sebelumnya diganti setelah sumber baru lolos inspeksi dan analisis.

URL hanya diklasifikasikan oleh `public/share.mjs`. Host di-allowlist, HTTPS divalidasi, identitas video diparse secara lokal. Studio tidak membuka URL untuk mengikuti redirect atau mengambil metadata. Copy halaman menampilkan kemampuan yang benar. Ini mempertahankan loopback dan menghindari jalur permintaan server ke alamat yang dikendalikan pengguna.

## Jalur iOS

SwiftUI menyediakan editor awal dan AVFoundation melakukan playback serta trim MP4 memakai codec yang tersedia di perangkat. Share Extension menyalin satu berkas dari `NSItemProvider` saat akses masih berlaku dan menyimpan metadata setelah salin berhasil. Aplikasi utama mengambil item dari App Group ke penyimpanan lokal. Direktori impor dikecualikan dari backup Apple. Tidak ada server, proses Node atau runtime FFmpeg yang dikemas dalam preview iOS.

## Batas dan langkah arsitektur selanjutnya

Pindahkan kontrak impor ke format proyek berversi sebelum membangun library penuh. Benchmark startup, render, memori dan ukuran sebelum memigrasikan bagian media lain ke Rust. Mesin konversi yang lebih kecil dan ekspor resmi perlu diterapkan dengan test format yang sama. Jalur App Group memerlukan uji perangkat setelah signing tersedia.
