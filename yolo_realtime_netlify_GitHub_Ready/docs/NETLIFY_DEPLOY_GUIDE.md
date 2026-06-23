# Panduan Deploy ke Netlify

Project ini adalah static website, jadi tidak membutuhkan backend atau build command.

## Setting Netlify

Build command:

```text

```

Publish directory:

```text
.
```

## Kenapa perlu Netlify?

Browser mobile biasanya membutuhkan HTTPS untuk mengakses kamera. Netlify menyediakan HTTPS otomatis sehingga demo realtime camera detection bisa dijalankan dari HP.

## File penting

- `index.html`: halaman utama
- `models/best.onnx`: model ONNX
- `labels.txt`: label kelas
- `netlify.toml`: header untuk file ONNX
- `src/style.css`: tampilan website
