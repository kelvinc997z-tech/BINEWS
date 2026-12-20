# Black IntelliSense. Media

Cloudflare Worker pada `media.blackintellisense.cloud`. GitHub BINEWS menyimpan kode dan konfigurasi deployment. MP4 draf berada di Durable Object Cloudflare. Worker memeriksa sesi login sebelum membaca, mengunggah, atau mengunduh MP4.

Workflow memakai `CLOUDFLARE_API_TOKEN` dari environment BINEWS. `CLOUDFLARE_ACCOUNT_ID` opsional dan diverifikasi terhadap akun zona. Untuk mengganti login, isi kedua secret `MEDIA_ADMIN_PASSWORD` dan `MEDIA_SESSION_KEY`, lalu jalankan workflow deployment. Deploy berikutnya tanpa kedua secret mempertahankan secret Worker yang sudah ada.

Endpoint unggah admin menerima `PUT /api/media/intro` dan `PUT /api/media/otc`. Kirim cookie sesi dashboard, Origin domain dashboard, serta body `video/mp4` sampai 1,800,000 byte. Deployment dan upload draf tidak membuat kiriman Instagram.

## Kalender dan produksi Reel

Gunakan kembali outro lima detik dari draf **Stablecoins: What Keeps Them Stable?** versi Inggris Daniel tanggal 19 Desember 2026. Ambil klip gambar dan audio penutup dari aset draf yang tersimpan agar logo, CTA, dan tempo tetap sama pada Reel baru.

Gunakan kalender WIB untuk meninjau jadwal. Buat permintaan dari naskah atau pilih MP4 yang sudah berada di pustaka. Render 3D memakai Remotion dan narasi Liam. Setelah draf tersedia, tinjau dan setujui publikasi secara eksplisit. Mengubah jadwal yang sudah disetujui mengembalikannya ke tinjauan.

GitHub Actions memeriksa antrean sekitar lima menit sekali. Waktu mulai bisa terlambat karena penjadwalan runner dan pemrosesan Instagram. Job yang sudah jatuh tempo diproses satu per satu. Jika hasil publikasi tidak pasti, job masuk pemeriksaan manual agar Reel tidak dikirim ganda. Token OIDC mengikat akses runner pada workflow produksi dari branch utama BINEWS. Tautan impor video ke Meta hanya aktif selama job publikasi yang disetujui.

Insights mengambil snapshot terbaru maksimal sekali per jam. Tayangan menampilkan jumlah Reel terbaru yang tersedia, bukan tayangan harian. Data yang tidak dilaporkan Meta ditandai tidak tersedia.


## Identitas dashboard dan tab Asisten

Gunakan ikon Black IntelliSense di `public/blackintellisense.png`. File ini adalah salinan aset resmi `renderer/public/brand60/brand.png` agar dashboard dan produksi memakai logo yang sama.

Chat AI memakai Cloudflare Workers AI dan snapshot terakhir akun Instagram, antrean, dan kuota narasi. Chat menjawab pertanyaan dan memberi saran. Bagian Permintaan menyimpan usulan, balasan, dan status di penyimpanan privat dashboard. Permintaan dicatat untuk ditangani dan tidak langsung menjalankan perubahan, persetujuan, atau publikasi. Semua isi percakapan dan permintaan memerlukan sesi admin dashboard.
