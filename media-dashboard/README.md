# Black IntelliSense. Media

Cloudflare Worker pada `media.blackintellisense.cloud`. GitHub BINEWS menyimpan kode dan konfigurasi deployment. MP4 draf berada di Durable Object Cloudflare. Worker memeriksa sesi login sebelum membaca, mengunggah, atau mengunduh MP4.

Workflow memakai `CLOUDFLARE_API_TOKEN` dari environment BINEWS. `CLOUDFLARE_ACCOUNT_ID` opsional dan diverifikasi terhadap akun zona. Untuk mengganti login, isi kedua secret `MEDIA_ADMIN_PASSWORD` dan `MEDIA_SESSION_KEY`, lalu jalankan workflow deployment. Deploy berikutnya tanpa kedua secret mempertahankan secret Worker yang sudah ada.

Endpoint unggah admin menerima `PUT /api/media/intro` dan `PUT /api/media/otc`. Kirim cookie sesi dashboard, Origin domain dashboard, serta body `video/mp4` sampai 1,800,000 byte. Deployment dan upload draf tidak membuat kiriman Instagram.
