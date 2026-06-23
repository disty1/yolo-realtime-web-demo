# Jalankan di Google Colab
!pip install -q ultralytics onnx onnxruntime onnxsim

from google.colab import drive, files
from pathlib import Path
import shutil, zipfile, os
from ultralytics import YOLO

# 1. Mount Google Drive
drive.mount('/content/drive')

# 2. Pakai folder model kamu
MODEL_FOLDER = Path('/content/drive/MyDrive/YOLO_CHEATING_DETECTION/hasil_yolov8_seg_final')
print('Folder ada?', MODEL_FOLDER.exists())
print('Isi folder:')
for p in MODEL_FOLDER.rglob('*'):
    if p.is_file():
        print('-', p)

# 3. Cari best.pt atau last.pt
pt_files = list(MODEL_FOLDER.rglob('*.pt'))
if not pt_files:
    raise FileNotFoundError('Tidak ditemukan file .pt. Pastikan ada best.pt atau last.pt di folder Drive.')

best_candidates = [p for p in pt_files if p.name.lower() == 'best.pt']
if best_candidates:
    PT_MODEL = best_candidates[0]
else:
    PT_MODEL = max(pt_files, key=lambda p: p.stat().st_size)

print('Model dipakai:', PT_MODEL)

# 4. Load YOLO
model = YOLO(str(PT_MODEL))
print('Task:', model.task)
print('Names:', model.names)

# 5. Export ke ONNX untuk web realtime
# Untuk HP, imgsz=320 lebih ringan daripada 640.
exported = model.export(
    format='onnx',
    imgsz=320,
    opset=12,
    simplify=False,
    dynamic=False,
    nms=False
)
print('Exported:', exported)

# 6. Siapkan folder web siap Netlify
WEB_DIR = Path('/content/yolo_realtime_web')
MODEL_DIR = WEB_DIR / 'models'
SRC_DIR = WEB_DIR / 'src'
MODEL_DIR.mkdir(parents=True, exist_ok=True)
SRC_DIR.mkdir(parents=True, exist_ok=True)

# 7. Copy ONNX ke web/models/best.onnx
onnx_path = Path(exported)
shutil.copy2(onnx_path, MODEL_DIR / 'best.onnx')

# 8. Buat labels.txt
names = model.names
if isinstance(names, dict):
    names_list = [names[i] for i in sorted(names.keys())]
else:
    names_list = list(names)

with open(WEB_DIR / 'labels.txt', 'w') as f:
    for name in names_list:
        f.write(str(name) + '\n')

print('labels:', names_list)
print('Sekarang copy file template index.html, src/app.js, src/style.css ke WEB_DIR atau upload best.onnx ke template.')
