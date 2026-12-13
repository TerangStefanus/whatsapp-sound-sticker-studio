# Testing report

## Baseline

- CI desktop untuk `b5bcd88` berhasil pada Windows, Mac Intel dan Apple Silicon. Fixture buatan mencakup memuat, crop dan preview secara offline. [Hasil CI](https://github.com/TerangStefanus/whatsapp-sound-sticker-studio/actions/runs/48945439416)
- Pemutaran stiker suaranya pernah dikonfirmasi pada alur Termux/BlueStacks ke Message Yourself. Bukti itu hanya berlaku untuk alur legacy dan build yang saat itu dipakai.

## Milestone Smart Share

Perintah regresi lokal adalah `node --test` dengan FFmpeg dan FFprobe tersedia. Matriks sengaja membedakan pengenalan tautan dari akuisisi media.

| Skenario | Status |
|---|---|
| URL biasa/pendek, teks campuran, host palsu, ID invalid | Lulus unit otomatis. Intent Shorts saat cold start juga lulus di BlueStacks Android 13. |
| Input file dan preview WebP/Opus, akses localhost dan native protobuf | Delapan tes lokal lulus, termasuk regresi server dan validator JS. APK yang dipakai emulator menyertakan validator Rust/WASM. |
| Share MP4 dari aplikasi lain | Lulus warm start di BlueStacks x86_64. Fixture `ContentProvider` memberi grant baca; video tiga detik sampai ke editor dan menghasilkan preview WebP 411,4 KB dan Opus 12,2 KB. Intent tanpa grant menampilkan pesan izin. |
| Build lokal APK | x86_64 85.604.201 byte dan ARM64 82.962.605 byte. Tanda tangan keduanya terverifikasi. Belum ada uji ARM64 untuk commit ini. |
| TikTok/YouTube aktual, ARM64 fisik, process killed, disk penuh, berbagai vendor | Belum teruji pada milestone ini. |
| Pack resmi WhatsApp Android dan iOS | Dokumentasi saja. Belum ada implementasi atau verifikasi playback Studio. |

Chooser majemuk, cold start untuk file, dan pembatalan transfer aktif belum menjadi bukti runtime pada build ini. Pengujian tidak menggunakan akun atau konten YouTube/TikTok.

CI untuk `4151ede` lulus pada [Android Rust](https://github.com/TerangStefanus/whatsapp-sound-sticker-studio/actions/runs/49109970877) serta [Windows, Mac Intel dan Mac Apple Silicon](https://github.com/TerangStefanus/whatsapp-sound-sticker-studio/actions/runs/49109970890). Tes Node lokal diulangi setelah commit iOS dan seluruh delapan tes lulus.

## Preview native iOS

Pada `f62d516`, empat XCTest lulus di iPhone Simulator. Tes mencakup klasifikasi tautan, pemindahan isi kotak masuk tanpa perubahan byte, penolakan sumber kosong, serta ekspor satu detik MP4 dengan satu trek video dan satu trek audio. Workflow memeriksa Share Extension terpasang di bundle, lalu memasang dan menjalankan aplikasi. Arsip Simulator yang diunggah berukuran 5.228.566 byte. [Run dan artefak](https://github.com/TerangStefanus/whatsapp-sound-sticker-studio/actions/runs/49110692895)

Pada `25871f7`, kelima XCTest lulus, termasuk baca dan pindah item dari App Group. Workflow gagal pada perintah smoke check setelah Xcode mematikan simulator. Urutan kemudian diubah agar proses boot dan buka aplikasi berjalan sebelum XCTest. [Log verifikasi App Group](https://github.com/TerangStefanus/whatsapp-sound-sticker-studio/actions/runs/49111336518)

Pada `3caa368`, kompilasi, peluncuran aplikasi, kelima XCTest dan pengunggahan artefak berhasil. Arsip Simulator terbaru berukuran 5.236.280 byte dan tersedia selama tujuh hari. [Run yang lulus](https://github.com/TerangStefanus/whatsapp-sound-sticker-studio/actions/runs/49112221569) · [Unduh artefak Simulator](https://github.com/TerangStefanus/whatsapp-sound-sticker-studio/actions/runs/49112221569/artifacts/16675986375)

Pemilihan Studio dari Share Sheet TikTok, YouTube, Files atau Photos pada iPhone fisik menunggu build yang ditandatangani. Playback pack WhatsApp iOS dan ukuran build distribusi juga belum terverifikasi.
