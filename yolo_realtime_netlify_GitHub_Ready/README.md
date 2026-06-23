# YOLO Realtime Netlify Demo - Cheating Detection

Repository ini berisi demo web realtime untuk deteksi kecurangan ujian berbasis YOLO/ONNX. Project ini dapat dijalankan melalui browser dengan kamera HP atau laptop, dan cocok di-deploy ke Netlify karena kamera membutuhkan akses HTTPS.

## Isi Project

```text
yolo-realtime-netlify-demo/
├── index.html
├── labels.txt
├── netlify.toml
├── models/
│   └── best.onnx
├── src/
│   ├── app.js
│   └── style.css
├── colab_export_from_drive.py
├── README.md
└── .gitignore
```

## File Model dan Dataset

| Komponen | File / Data | Keterangan |
|---|---|---|
| Model web | `models/best.onnx` | Model ONNX yang dipakai untuk inference realtime di browser menggunakan ONNX Runtime Web. |
| Label kelas | `labels.txt` | Berisi dua kelas: `cheating` dan `normal`. |
| Dataset sumber | Dataset YOLOv8n-seg dua kelas: `cheating` dan `normal` | Dataset digunakan pada tahap training model sebelum diexport menjadi ONNX. Dataset tidak disertakan di repository ini karena repo ini khusus untuk demo web/deployment. |
| Halaman utama | `index.html` | Tampilan utama demo realtime camera detection. |
| Style | `src/style.css` | File CSS untuk tampilan mobile-friendly. |
| Konfigurasi Netlify | `netlify.toml` | Header deployment agar file ONNX dapat dimuat dengan benar. |

Label kelas:

```text
0 cheating
1 normal
```

## Cara Menjalankan Lokal

Jangan buka `index.html` langsung dengan double click, karena browser biasanya memblokir kamera dan fetch model. Jalankan dari server lokal:

```bash
python -m http.server 8000
```

Lalu buka:

```text
http://localhost:8000
```

## Cara Upload ke GitHub

1. Buat repository baru di GitHub.
2. Extract ZIP project ini.
3. Upload semua isi folder ke repository, bukan ZIP-nya.
4. Commit dengan pesan:

```text
Initial commit: YOLO realtime Netlify demo
```

## Cara Deploy ke Netlify

1. Upload repository ini ke GitHub.
2. Masuk ke Netlify.
3. Pilih **Add new site** → **Import an existing project**.
4. Pilih repository GitHub project ini.
5. Build command dikosongkan.
6. Publish directory isi dengan:

```text
.
```

7. Deploy site.
8. Buka link HTTPS dari Netlify di HP/laptop.

## Catatan Penting

- Kamera di HP lebih stabil jika website dibuka melalui HTTPS seperti Netlify.
- File model yang digunakan di web adalah `models/best.onnx`.
- Jangan hanya upload file `.onnx`; upload semua file project agar tampilan dan script ikut terbaca.
- Jika ingin mengganti model, export ulang model YOLO ke ONNX lalu ganti file `models/best.onnx`.
