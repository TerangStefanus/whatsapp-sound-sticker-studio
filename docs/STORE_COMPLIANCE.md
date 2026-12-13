# Store compliance and platform capabilities

Ditinjau 13 Desember 2026. Dokumen ini merekam dasar keputusan teknis. Persyaratan harus diperiksa ulang sebelum submit.

| Jalur | Kemampuan dan keputusan |
|---|---|
| Android | Share Sheet menerima teks dan stream melalui intent. File diproses dengan grant URI sementara; tidak ada izin penyimpanan menyeluruh. [Android Sharesheet](https://developer.android.com/training/sharing/receive) |
| iOS | Share Extension menerima file atau teks dan menyimpan hasil secara lokal melalui App Group. Kedua target perlu entitlement dan provisioning yang cocok untuk uji iPhone. [Apple Share Extension](https://developer.apple.com/library/archive/documentation/General/Conceptual/ExtensibilityPG/Share.html) · [App Groups](https://developer.apple.com/documentation/xcode/configuring-app-groups) |
| TikTok | Share memberi tautan yang bisa dikenali. Gunakan **Save video** jika tersedia, lalu impor file yang boleh dipakai. API Display dan Embed mendokumentasikan penayangan, bukan kontrak unduh ke editor. [TikTok video downloads](https://support.tiktok.com/en/using-tiktok/exploring-videos/video-downloads//) · [Display API](https://developers.tiktok.com/docs/en/display-api-overview/) |
| YouTube dan Shorts | Studio mengenali URL. YouTube menyediakan unduhan untuk video milik pengunggah melalui YouTube Studio. Unduhan tontonan offline di YouTube berbeda dari file editor. Tidak ada unduhan, audio extraction dari URL, atau pengambilan metadata melalui API. [YouTube Terms](https://www.youtube.com/t/terms) · [YouTube API policies](https://developers.google.com/youtube/terms/developer-policies) · [Unduh unggahan sendiri](https://support.google.com/youtube/answer/56100) |
| WhatsApp resmi | Sample resmi mendokumentasikan `sticker_sound_file_name` di Android dan `sound_data` di iOS. Versi minimum contoh Android `2.26.48.10`, iOS `2.26.48.23`; Ogg/Opus atau M4A sesuai ketentuan, maksimum 1 MB dan 10 detik per suara. Aturan static/animated dari dokumentasi pack harus divalidasi terpisah. Issue publik melaporkan perilaku berbeda antar perangkat dan WhatsApp Business, sehingga batas versi saja tidak membuktikan rollout. [Android sample](https://github.com/WhatsApp/stickers/blob/main/Android/README.md) · [iOS sample](https://github.com/WhatsApp/stickers/blob/main/iOS/README.md) · [Diskusi rollout](https://github.com/WhatsApp/stickers/issues/1163) |

## Gerbang rilis

- Google Play: IP, AAB, target SDK terkini, ABI dan 16 KB nyata, Play App Signing, Data Safety, kebijakan privasi dan closed testing jika diwajibkan tipe akun. [Google Play IP](https://support.google.com/googleplay/android-developer/answer/9888072) · [AAB](https://developer.android.com/guide/app-bundle) · [16 KB](https://developer.android.com/guide/practices/page-sizes)
- Apple: Share Extension, Files/Photos, aturan third-party services dan media 5.2.3, App Privacy, SDK submission, signing dan TestFlight. Ketentuan melarang fitur menyimpan, mengonversi atau mengunduh media pihak ketiga tanpa otorisasi sumber yang sesuai. [App Review Guidelines](https://developer.apple.com/app-store/review/guidelines/)
- Distribusi: periksa kewajiban lisensi aktual Node, FFmpeg, codec, Termux, Baileys, dependency Rust, sample WhatsApp dan aset. Manifest paket dan notice adalah bahan audit, belum bukti kewajiban redistribusi terpenuhi. [FFmpeg legal](https://ffmpeg.org/legal.html)
- Verifikasi jalur resmi tanpa credential WhatsApp untuk varian store; kebijakan legacy dan lisensi proyek perlu keputusan. Jangan klaim publikasi siap atau privasi sudah diaudit sampai bukti tersedia.
