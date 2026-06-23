const MODEL_PATH = './models/best.onnx';
const LABEL_PATH = './labels.txt';
const INPUT_SIZE = 320;

const loadBtn = document.getElementById('loadBtn');
const startBtn = document.getElementById('startBtn');
const switchBtn = document.getElementById('switchBtn');
const stopBtn = document.getElementById('stopBtn');
const cameraSelect = document.getElementById('cameraSelect');
const statusEl = document.getElementById('status');
const video = document.getElementById('video');
const overlay = document.getElementById('overlay');
const inputCanvas = document.getElementById('inputCanvas');
const confRange = document.getElementById('confRange');
const confValue = document.getElementById('confValue');
const delayRange = document.getElementById('delayRange');
const delayValue = document.getElementById('delayValue');

let session = null;
let labels = ['cheating', 'normal'];
let stream = null;
let running = false;
let lastInference = 0;
let inputName = null;
let cameraDevices = [];
let currentDeviceId = '';
let preferredFacingMode = 'environment'; // default kamera belakang

confRange.addEventListener('input', () => confValue.textContent = confRange.value);
delayRange.addEventListener('input', () => delayValue.textContent = delayRange.value);

setStatus('JavaScript siap. Klik Load Model. Default kamera: belakang.');

function isFileProtocol() {
  return window.location.protocol === 'file:';
}

function setStatus(text) {
  statusEl.textContent = `Status: ${text}`;
}

function hasMediaDevices() {
  return !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
}

async function loadLabels() {
  try {
    const res = await fetch(LABEL_PATH);
    if (!res.ok) throw new Error('labels.txt tidak ditemukan');
    const txt = await res.text();
    labels = txt.split(/?
/).map(x => x.trim()).filter(Boolean);
  } catch (err) {
    console.warn(err);
  }
}

async function loadModel() {
  if (isFileProtocol()) {
    throw new Error('Jangan buka index.html langsung. Jalankan lewat localhost atau deploy ke Netlify.');
  }

  if (typeof ort === 'undefined') {
    throw new Error('ONNX Runtime Web belum termuat. Pastikan internet aktif dan CDN tidak diblokir.');
  }

  setStatus('loading model ONNX...');

  ort.env.wasm.wasmPaths = 'https://cdn.jsdelivr.net/npm/onnxruntime-web/dist/';
  session = await ort.InferenceSession.create(MODEL_PATH, {
    executionProviders: ['wasm'],
    graphOptimizationLevel: 'all'
  });

  inputName = session.inputNames[0];
  await loadLabels();

  setStatus(`model siap. input=${inputName}, labels=${labels.join(', ')}`);
  startBtn.disabled = false;
}

function stopStreamOnly() {
  if (stream) {
    stream.getTracks().forEach(t => t.stop());
    stream = null;
  }
  video.pause();
  video.srcObject = null;
}

function buildCameraConstraints() {
  const width = { ideal: 1280 };
  const height = { ideal: 720 };

  if (currentDeviceId && currentDeviceId !== 'environment' && currentDeviceId !== 'user') {
    return {
      video: {
        deviceId: { exact: currentDeviceId },
        width,
        height
      },
      audio: false
    };
  }

  return {
    video: {
      facingMode: { ideal: preferredFacingMode },
      width,
      height
    },
    audio: false
  };
}

async function openCameraWithFallback() {
  if (!hasMediaDevices()) {
    throw new Error('Browser tidak mendukung kamera. Gunakan Chrome Android atau Safari iOS, buka lewat HTTPS/Netlify.');
  }

  const attempts = [];

  // Prioritas: kamera belakang.
  attempts.push(buildCameraConstraints());
  attempts.push({
    video: {
      facingMode: { exact: 'environment' },
      width: { ideal: 1280 },
      height: { ideal: 720 }
    },
    audio: false
  });
  attempts.push({
    video: {
      facingMode: 'environment',
      width: { ideal: 1280 },
      height: { ideal: 720 }
    },
    audio: false
  });
  attempts.push({
    video: {
      facingMode: 'user',
      width: { ideal: 1280 },
      height: { ideal: 720 }
    },
    audio: false
  });
  attempts.push({ video: true, audio: false });

  let lastError = null;
  for (const constraints of attempts) {
    try {
      return await navigator.mediaDevices.getUserMedia(constraints);
    } catch (err) {
      lastError = err;
      console.warn('Gagal constraints:', constraints, err);
    }
  }

  throw lastError || new Error('Gagal membuka kamera.');
}

async function refreshCameraList() {
  try {
    const devices = await navigator.mediaDevices.enumerateDevices();
    cameraDevices = devices.filter(d => d.kind === 'videoinput');

    cameraSelect.innerHTML = '';

    if (cameraDevices.length === 0) {
      cameraSelect.innerHTML = `
        <option value="environment">Kamera belakang</option>
        <option value="user">Kamera depan</option>
      `;
      return;
    }

    cameraDevices.forEach((device, index) => {
      const opt = document.createElement('option');
      opt.value = device.deviceId;
      const label = device.label || `Kamera ${index + 1}`;
      opt.textContent = label;
      cameraSelect.appendChild(opt);
    });

    // Pilih kamera belakang jika label mengandung back/rear/environment/belakang.
    const rear = cameraDevices.find(d => /back|rear|environment|belakang|kamera 2/i.test(d.label));
    const target = rear || cameraDevices[cameraDevices.length - 1] || cameraDevices[0];
    if (target) {
      currentDeviceId = target.deviceId;
      cameraSelect.value = target.deviceId;
    }
  } catch (err) {
    console.warn('Tidak bisa enumerate camera:', err);
  }
}

async function startCamera() {
  if (!session) return;

  setStatus('membuka kamera belakang...');
  stopStreamOnly();

  stream = await openCameraWithFallback();
  video.srcObject = stream;
  video.setAttribute('playsinline', 'true');
  video.setAttribute('webkit-playsinline', 'true');
  video.muted = true;

  await video.play();
  await refreshCameraList();

  resizeOverlay();
  running = true;
  startBtn.disabled = true;
  switchBtn.disabled = false;
  stopBtn.disabled = false;
  cameraSelect.disabled = false;
  setStatus('kamera aktif, inference berjalan...');
  requestAnimationFrame(loop);
}

function stopCamera() {
  running = false;
  stopStreamOnly();
  clearCanvas();
  startBtn.disabled = false;
  switchBtn.disabled = true;
  stopBtn.disabled = true;
  setStatus('kamera berhenti.');
}

async function restartCamera() {
  const wasRunning = running;
  running = false;
  stopStreamOnly();
  clearCanvas();

  if (wasRunning) {
    await startCamera();
  }
}

async function switchCamera() {
  if (cameraDevices.length > 1 && currentDeviceId) {
    const idx = cameraDevices.findIndex(d => d.deviceId === currentDeviceId);
    const next = cameraDevices[(idx + 1) % cameraDevices.length];
    currentDeviceId = next.deviceId;
    cameraSelect.value = currentDeviceId;
  } else {
    preferredFacingMode = preferredFacingMode === 'environment' ? 'user' : 'environment';
    currentDeviceId = preferredFacingMode;
    cameraSelect.value = preferredFacingMode;
  }

  setStatus('mengganti kamera...');
  await restartCamera();
}

function resizeOverlay() {
  const rect = video.getBoundingClientRect();
  overlay.width = Math.max(1, Math.round(rect.width * window.devicePixelRatio));
  overlay.height = Math.max(1, Math.round(rect.height * window.devicePixelRatio));
}

function clearCanvas() {
  const ctx = overlay.getContext('2d');
  ctx.clearRect(0, 0, overlay.width, overlay.height);
}

function preprocess() {
  const ctx = inputCanvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(video, 0, 0, INPUT_SIZE, INPUT_SIZE);

  const imageData = ctx.getImageData(0, 0, INPUT_SIZE, INPUT_SIZE).data;
  const floatData = new Float32Array(1 * 3 * INPUT_SIZE * INPUT_SIZE);

  let rIndex = 0;
  let gIndex = INPUT_SIZE * INPUT_SIZE;
  let bIndex = 2 * INPUT_SIZE * INPUT_SIZE;

  for (let i = 0; i < imageData.length; i += 4) {
    floatData[rIndex++] = imageData[i] / 255.0;
    floatData[gIndex++] = imageData[i + 1] / 255.0;
    floatData[bIndex++] = imageData[i + 2] / 255.0;
  }

  return new ort.Tensor('float32', floatData, [1, 3, INPUT_SIZE, INPUT_SIZE]);
}

function sigmoid(x) {
  return 1 / (1 + Math.exp(-x));
}

function iou(a, b) {
  const x1 = Math.max(a.x1, b.x1);
  const y1 = Math.max(a.y1, b.y1);
  const x2 = Math.min(a.x2, b.x2);
  const y2 = Math.min(a.y2, b.y2);
  const inter = Math.max(0, x2 - x1) * Math.max(0, y2 - y1);
  const areaA = Math.max(0, a.x2 - a.x1) * Math.max(0, a.y2 - a.y1);
  const areaB = Math.max(0, b.x2 - b.x1) * Math.max(0, b.y2 - b.y1);
  return inter / (areaA + areaB - inter + 1e-6);
}

function nms(boxes, iouThreshold = 0.45, maxDet = 30) {
  boxes.sort((a, b) => b.score - a.score);
  const selected = [];

  for (const box of boxes) {
    let keep = true;
    for (const chosen of selected) {
      if (box.classId === chosen.classId && iou(box, chosen) > iouThreshold) {
        keep = false;
        break;
      }
    }
    if (keep) selected.push(box);
    if (selected.length >= maxDet) break;
  }

  return selected;
}

function getOutputTensor(outputs) {
  const keys = Object.keys(outputs);
  if (outputs.output0) return outputs.output0;
  return outputs[keys[0]];
}

function normalizeBox(b) {
  // Beberapa export memberi koordinat 0..1, beberapa 0..320.
  if (Math.max(b.x1, b.y1, b.x2, b.y2) <= 2) {
    return {
      ...b,
      x1: b.x1 * INPUT_SIZE,
      y1: b.y1 * INPUT_SIZE,
      x2: b.x2 * INPUT_SIZE,
      y2: b.y2 * INPUT_SIZE
    };
  }
  return b;
}

function postprocess(outputs) {
  const confThres = Number(confRange.value);
  const pred = getOutputTensor(outputs);
  const data = pred.data;
  const dims = pred.dims;
  const boxes = [];
  const nc = labels.length;

  if (dims.length === 3 && dims[2] === 6) {
    const N = dims[1];
    for (let i = 0; i < N; i++) {
      const off = i * 6;
      const score = data[off + 4];
      if (score < confThres) continue;
      boxes.push(normalizeBox({
        x1: data[off], y1: data[off + 1],
        x2: data[off + 2], y2: data[off + 3],
        score,
        classId: Math.round(data[off + 5])
      }));
    }
    return boxes;
  }

  if (dims.length === 3 && dims[1] >= 4 + nc) {
    const C = dims[1];
    const N = dims[2];

    for (let i = 0; i < N; i++) {
      const cx = data[0 * N + i];
      const cy = data[1 * N + i];
      const w = data[2 * N + i];
      const h = data[3 * N + i];

      let bestScore = -Infinity;
      let classId = 0;
      for (let c = 0; c < nc; c++) {
        const s = data[(4 + c) * N + i];
        if (s > bestScore) {
          bestScore = s;
          classId = c;
        }
      }

      const score = bestScore > 1 || bestScore < 0 ? sigmoid(bestScore) : bestScore;
      if (score < confThres) continue;

      boxes.push(normalizeBox({
        x1: cx - w / 2,
        y1: cy - h / 2,
        x2: cx + w / 2,
        y2: cy + h / 2,
        score,
        classId
      }));
    }
    return nms(boxes);
  }

  if (dims.length === 3 && dims[2] >= 4 + nc) {
    const N = dims[1];
    const C = dims[2];

    for (let i = 0; i < N; i++) {
      const off = i * C;
      const cx = data[off];
      const cy = data[off + 1];
      const w = data[off + 2];
      const h = data[off + 3];

      let bestScore = -Infinity;
      let classId = 0;
      for (let c = 0; c < nc; c++) {
        const s = data[off + 4 + c];
        if (s > bestScore) {
          bestScore = s;
          classId = c;
        }
      }

      const score = bestScore > 1 || bestScore < 0 ? sigmoid(bestScore) : bestScore;
      if (score < confThres) continue;

      boxes.push(normalizeBox({
        x1: cx - w / 2,
        y1: cy - h / 2,
        x2: cx + w / 2,
        y2: cy + h / 2,
        score,
        classId
      }));
    }
    return nms(boxes);
  }

  console.warn('Output shape belum dikenali:', dims);
  setStatus(`output model belum dikenali: ${JSON.stringify(dims)}`);
  return [];
}

function drawBoxes(boxes) {
  resizeOverlay();
  const ctx = overlay.getContext('2d');
  ctx.clearRect(0, 0, overlay.width, overlay.height);

  const sx = overlay.width / INPUT_SIZE;
  const sy = overlay.height / INPUT_SIZE;

  ctx.lineWidth = 3 * window.devicePixelRatio;
  ctx.font = `${14 * window.devicePixelRatio}px Arial`;

  for (const b of boxes) {
    const x1 = Math.max(0, Math.min(INPUT_SIZE, b.x1)) * sx;
    const y1 = Math.max(0, Math.min(INPUT_SIZE, b.y1)) * sy;
    const x2 = Math.max(0, Math.min(INPUT_SIZE, b.x2)) * sx;
    const y2 = Math.max(0, Math.min(INPUT_SIZE, b.y2)) * sy;
    const w = x2 - x1;
    const h = y2 - y1;
    if (w <= 1 || h <= 1) continue;

    const label = `${labels[b.classId] ?? b.classId} ${(b.score * 100).toFixed(1)}%`;

    ctx.strokeStyle = b.classId === 0 ? '#ef4444' : '#22c55e';
    ctx.fillStyle = b.classId === 0 ? '#ef4444' : '#22c55e';
    ctx.strokeRect(x1, y1, w, h);

    const tw = ctx.measureText(label).width + 10;
    const th = 22 * window.devicePixelRatio;
    ctx.fillRect(x1, Math.max(0, y1 - th), tw, th);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(label, x1 + 5, Math.max(16 * window.devicePixelRatio, y1 - 6));
  }
}

async function runInference() {
  const input = preprocess();
  const feeds = { [inputName]: input };
  const outputs = await session.run(feeds);
  const boxes = postprocess(outputs);
  drawBoxes(boxes);
}

async function loop(timestamp) {
  if (!running) return;

  const delay = Number(delayRange.value);
  if (timestamp - lastInference >= delay) {
    lastInference = timestamp;
    try {
      await runInference();
    } catch (err) {
      console.error(err);
      setStatus(`error inference: ${err.message}`);
    }
  }

  requestAnimationFrame(loop);
}

loadBtn.addEventListener('click', async () => {
  setStatus('tombol Load Model sudah diklik. Mulai memuat...');
  loadBtn.disabled = true;
  try {
    await loadModel();
  } catch (err) {
    console.error(err);
    setStatus(`gagal load model: ${err.message}`);
    loadBtn.disabled = false;
  }
});

startBtn.addEventListener('click', async () => {
  try {
    await startCamera();
  } catch (err) {
    console.error(err);
    setStatus(`gagal membuka kamera: ${err.message}`);
  }
});

stopBtn.addEventListener('click', stopCamera);
switchBtn.addEventListener('click', async () => {
  try {
    await switchCamera();
  } catch (err) {
    console.error(err);
    setStatus(`gagal switch kamera: ${err.message}`);
  }
});

cameraSelect.addEventListener('change', async () => {
  currentDeviceId = cameraSelect.value;
  if (currentDeviceId === 'environment' || currentDeviceId === 'user') {
    preferredFacingMode = currentDeviceId;
  }
  try {
    await restartCamera();
  } catch (err) {
    console.error(err);
    setStatus(`gagal mengganti kamera: ${err.message}`);
  }
});

window.addEventListener('resize', resizeOverlay);
window.addEventListener('orientationchange', () => setTimeout(resizeOverlay, 350));
