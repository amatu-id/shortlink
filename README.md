# Shortlink

Tempel link apa pun, dapatkan beberapa pilihan link super pendek. Klik link hasil untuk langsung menyalinnya. Ada generator QR Code dan Barcode (Code 128).

Situs: https://amatu-id.github.io/shortlink/

- Layanan: spoo.me, v.gd, is.gd, da.gd, clck.ru, tinyurl.com, dan link sendiri `amatu-id.github.io/<kode>`.
- `index.html` + `js/qrcode.js` (qrcode-generator, MIT, Kazuhiko Arase). Tidak ada proses build.
- `supabase/functions/amatu-short`: meneruskan permintaan ke layanan yang memblokir browser.
- `shortlink.sql`: tabel `sl_links`, RPC `sl_create` dan `sl_get`. Link sendiri dibuka oleh `404.html` di repo portal.
