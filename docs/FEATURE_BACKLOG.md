# Feature backlog

| Prioritas | Fitur | Status dan kriteria |
|---|---|---|
| P0 | Smart Share Android | Irisan awal mencakup file `content://`, teks/URL, dan pilihan satu file dari share majemuk. Kriteria perangkat fisik mencakup cold/warm start, izin URI, rotasi, file rusak dan file besar. |
| P0 | Smart Share TikTok, YouTube, Shorts | Klasifikasi lokal untuk URL pendek dan biasa. Ketersediaan media ditentukan oleh fitur resmi sumber. Akuisisi otomatis masih tertahan oleh izin sumber. |
| P0 | Funnel impor | Pilih file lokal, pesan gagal, cache sementara dan batas ukuran sudah ada. Lanjutkan pembatalan aktif, progres terukur, disk penuh, proses mati, dan retry yang bisa diuji. |
| P0 | Validasi WhatsApp pack bersuara resmi | Dokumentasi resmi terverifikasi. Buat spike pack 3 stiker pada Android dan iOS, ukur playback pada WhatsApp reguler dan Business, lalu putuskan varian store. |
| P0 | Store readiness | AAB, penguncian sumber runtime, audit redistribusi, signing, privasi, native page-size runtime dan perangkat fisik. |
| P1 | Ekspor lokal dan library | Belum ada library permanen. Mulai dari simpan WebP/Opus dan draf versi pertama dengan atomic write, metadata sumber dan penghapusan. |
| P1 | Editor dasar | Crop, zoom, fokus heuristik, trim angka dan audio pengganti tersedia. Tambah timeline thumbnail, waveform, sinkronisasi preview dan volume. |
| P1 | Pack dan editor meme | Pack lokal, stiker statis tanpa suara, teks, layer dasar, undo dan aset berlisensi. |
| P0 | Smart Share iOS | Pemilih file, kotak masuk Share Extension, preview dan trim MP4 tersedia pada preview awal. Lanjutkan uji Share Sheet App Group di iPhone yang ditandatangani, lalu render stiker dan ekspor pack. |
| P2 | Desktop | Pertahankan smoke test Windows/macOS dan lanjutkan jalur impor desktop setelah kontrak impor stabil. |
| P2 | Soundboard, batch dan AI lokal | Koleksi suara pribadi, batch, tracking atau caption berdasarkan hasil benchmark dan lisensi. |
| P3 | Komunitas dan monetisasi | Tertunda sampai kualitas editor dan biaya operasional tervalidasi. |
