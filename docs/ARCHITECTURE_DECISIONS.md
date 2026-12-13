# Architecture decisions

## ADR-001 · Pertahankan editor dan pipeline yang bekerja

Gunakan Java Activity untuk kontrak Share Android, editor bersama untuk state, server loopback untuk transfer, dan FFmpeg untuk proses media. Opsi rewrite penuh menambah risiko regresi sambil mencampur perubahan UX dan transport. Biaya pendekatan kini adalah proses terpisah, cache ganda selama handoff file, dan paket yang lebih besar. Ukur biaya sebelum migrasi.

## ADR-002 · Pisahkan file yang dibagikan dan tautan sumber

Gunakan `ACTION_SEND` serta `ACTION_SEND_MULTIPLE`; satu berkas diimpor per pilihan dalam milestone awal. Tautan dideteksi tanpa HTTP keluar. Tidak ada clip URL downloader, autentikasi provider, redirect resolver, atau metadata cloud pada milestone ini. Jika ada mekanisme resmi dan berizin, perkenalkan adapter yang dibatasi provider dan dokumentasikan kontrak sebelum mengaktifkan acquisition.

## ADR-003 · Ekspor pack resmi dan kirim legacy punya kontrak berbeda

Prasyarat store adalah menguji pack resmi. Scope pack resmi adalah menambahkan koleksi ke WhatsApp. Pengiriman langsung ke Message Yourself masih menggunakan Baileys. Standar ukuran, identitas pack, dan persyaratan sound berbeda dari validator legacy. Profil output perlu dipisah secara eksplisit ketika pack resmi diimplementasikan.

## ADR-004 · Perubahan yang perlu pemilik

Tahan publikasi store, pengeluaran, pergantian signing produksi, lisensi proyek, harga dan penghapusan fitur legacy sampai ada persetujuan. Tidak ada SDK analytics, server konversi, atau payment account dalam milestone awal.

## ADR-005 · Jalankan impor iOS dengan API bawaan

Gunakan SwiftUI, Share Extension, App Group, dan AVFoundation untuk file, preview, dan trim. Pendekatan ini memungkinkan adopsi bertahap tanpa membawa runtime Android ke iOS. Konsekuensinya, dukungan codec mengikuti perangkat dan pipeline stiker masih perlu modul tersendiri. Pertahankan fixture format bersama saat pipeline tersebut dibangun.
