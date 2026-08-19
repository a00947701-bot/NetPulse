const API_BASE = '/api';
const serverEndpoint = `${API_BASE}/server-info`;
const networkEndpoint = `${API_BASE}/network-info`;
const pingEndpoint = `${API_BASE}/ping`;
const downloadEndpoint = `${API_BASE}/download`;
const uploadEndpoint = `${API_BASE}/upload`;

const MAX_PING_COUNT = 5;
const DOWNLOAD_BATCHES = 5;
const UPLOAD_BATCHES = 4;
const UPLOAD_SIZE_BYTES = 1.5 * 1024 * 1024;
const DOWNLOAD_TIMEOUT = 20000;
const UPLOAD_TIMEOUT = 20000;

const state = {
  controller: null,
  running: false,
  history: [],
  startTime: 0,
  graphData: { labels: [], download: [], upload: [] },
  stage: 'Idle',
};

function sanitizeString(value) {
  return String(value).replace(/[<>]/g, '');
}

function getServerInfo() {
  return fetch(serverEndpoint, { cache: 'no-store' }).then((res) => res.json());
}

function getNetworkInfo() {
  return fetch(networkEndpoint, { cache: 'no-store' }).then((res) => res.json());
}

async function measurePing() {
  const samples = [];
  for (let i = 0; i < MAX_PING_COUNT; i += 1) {
    const start = performance.now();
    await fetch(pingEndpoint, { signal: state.controller.signal, cache: 'no-store' });
    const duration = performance.now() - start;
    samples.push(duration);
    updateStatus(`Testing ping (${i + 1}/${MAX_PING_COUNT})`);
  }
  const min = Math.round(Math.min(...samples));
  const max = Math.round(Math.max(...samples));
  const avg = Math.round(samples.reduce((sum, item) => sum + item, 0) / samples.length);
  const jitter = Math.round(samples.reduce((sum, item, index, array) => {
    if (index === 0) return sum;
    return sum + Math.abs(item - array[index - 1]);
  }, 0) / (samples.length - 1));
  return { min, avg, max, jitter };
}

function calculateMbps(bytes, seconds) {
  return seconds > 0 ? (bytes * 8) / seconds / 1_000_000 : 0;
}

function generateUploadPayload(size) {
  const array = new Uint8Array(size);
  crypto.getRandomValues(array);
  return array;
}

function updateStatus(message) {
  const status = document.getElementById('status-message');
  if (status) status.textContent = message;
  const stage = document.getElementById('gaugeStage');
  if (stage) stage.textContent = message;
}

async function performDownloadTest(durationSeconds) {
  let totalBytes = 0;
  const speeds = [];
  const startTime = performance.now();
  const endTime = startTime + durationSeconds * 1000;
  let sessionCount = 0;

  while (performance.now() < endTime && state.running) {
    sessionCount += 1;
    updateStatus(`Testing download (${sessionCount})`);
    const batchStart = performance.now();
    const response = await fetch(`${downloadEndpoint}?t=${Date.now()}`, {
      signal: state.controller.signal,
      cache: 'no-store',
    });
    const reader = response.body.getReader();
    let batchBytes = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done || !state.running) break;
      batchBytes += value.byteLength;
      totalBytes += value.byteLength;
      const batchDuration = (performance.now() - batchStart) / 1000;
      const currentSpeed = calculateMbps(batchBytes, batchDuration);
      speeds.push(currentSpeed);
      updateGauge(currentSpeed);
      updateMetric('download', currentSpeed);
      updateGraph('download', currentSpeed);
    }
    reader.releaseLock();
    const elapsed = (performance.now() - startTime) / 1000;
    const averageSpeed = calculateMbps(totalBytes, elapsed);
    updateGauge(averageSpeed);
    updateMetric('download', averageSpeed);
    updateGraph('download', averageSpeed);
  }

  const totalSeconds = (performance.now() - startTime) / 1000;
  const avgSpeed = calculateMbps(totalBytes, totalSeconds);
  return { bytes: totalBytes, seconds: totalSeconds, mbps: avgSpeed };
}

async function performUploadTest(durationSeconds) {
  const payload = generateUploadPayload(UPLOAD_SIZE_BYTES);
  const startTime = performance.now();
  let totalBytes = 0;
  const speeds = [];
  let cycles = 0;

  while (performance.now() - startTime < durationSeconds * 1000 && state.running) {
    cycles += 1;
    const batchStart = performance.now();
    updateStatus(`Testing upload (${cycles})`);
    await fetch(`${uploadEndpoint}?t=${Date.now()}`, {
      method: 'POST',
      body: payload,
      signal: state.controller.signal,
      headers: { 'Content-Type': 'application/octet-stream' },
    });
    const batchDuration = (performance.now() - batchStart) / 1000;
    totalBytes += payload.byteLength;
    const currentSpeed = calculateMbps(payload.byteLength, batchDuration);
    speeds.push(currentSpeed);
    updateGauge(currentSpeed);
    updateMetric('upload', currentSpeed);
    updateGraph('upload', currentSpeed);
  }

  const totalSeconds = (performance.now() - startTime) / 1000;
  const avgSpeed = calculateMbps(totalBytes, totalSeconds);
  return { bytes: totalBytes, seconds: totalSeconds, mbps: avgSpeed };
}

function updateMetric(type, value) {
  const el = document.getElementById(`${type}-value`);
  if (el) el.textContent = value.toFixed(2);
}

let graphCanvas;
let graphContext;
let graphWidth;
let graphHeight;

function initGraph() {
  graphCanvas = document.getElementById('live-graph');
  graphContext = graphCanvas.getContext('2d');
  graphWidth = graphCanvas.width;
  graphHeight = graphCanvas.height;
  resetGraph();
}

function resetGraph() {
  state.graphData.labels = [];
  state.graphData.download = [];
  state.graphData.upload = [];
  drawGraph();
}

function updateGraph(kind, value) {
  const sampleCount = state.graphData.labels.length;
  state.graphData.labels.push(sampleCount + 1);
  state.graphData.download.push(kind === 'download' ? value : (state.graphData.download[sampleCount - 1] || 0));
  state.graphData.upload.push(kind === 'upload' ? value : (state.graphData.upload[sampleCount - 1] || 0));
  drawGraph();
}

function drawGraph() {
  if (!graphContext) return;
  const ctx = graphContext;
  ctx.clearRect(0, 0, graphWidth, graphHeight);
  ctx.fillStyle = 'rgba(255,255,255,0.04)';
  ctx.fillRect(0, 0, graphWidth, graphHeight);
  const maxValue = Math.max(...state.graphData.download, ...state.graphData.upload, 10);
  const padding = 48;
  const plotWidth = graphWidth - padding * 2;
  const plotHeight = graphHeight - padding * 2;
  const count = Math.max(state.graphData.labels.length, 1);

  ctx.strokeStyle = 'rgba(255,255,255,0.12)';
  ctx.lineWidth = 1;
  for (let i = 0; i <= 4; i += 1) {
    const y = padding + (plotHeight / 4) * i;
    ctx.beginPath();
    ctx.moveTo(padding, y);
    ctx.lineTo(graphWidth - padding, y);
    ctx.stroke();
  }

  if (state.graphData.labels.length > 0) {
    const pointGap = plotWidth / (count - 1 || 1);
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(74,214,239,0.9)';
    ctx.beginPath();
    state.graphData.download.forEach((value, index) => {
      const x = padding + pointGap * index;
      const y = graphHeight - padding - (value / maxValue) * plotHeight;
      if (index === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();

    ctx.strokeStyle = 'rgba(147,116,255,0.9)';
    ctx.beginPath();
    state.graphData.upload.forEach((value, index) => {
      const x = padding + pointGap * index;
      const y = graphHeight - padding - (value / maxValue) * plotHeight;
      if (index === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();
  }

  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.font = '500 12px Inter, sans-serif';
  ctx.fillText('Mbps', padding, padding - 12);
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  ctx.fillText('Time', graphWidth - padding - 28, graphHeight - padding + 24);
}

function updateServerPanel(server) {
  document.getElementById('server-name').textContent = sanitizeString(server.name);
  document.getElementById('server-location').textContent = sanitizeString(server.location);
  document.getElementById('server-endpoint').textContent = sanitizeString(server.endpoint);
  document.getElementById('server-status').textContent = 'Ready';
}

function updateNetworkPanel(network) {
  document.getElementById('network-ip').textContent = sanitizeString(network.ip || '-');
  document.getElementById('network-browser').textContent = navigator.userAgent.split(')')[0] + ')';
  document.getElementById('network-os').textContent = navigator.platform || 'Unknown';
  const connectionType = navigator.connection?.effectiveType || 'Unknown';
  document.getElementById('network-type').textContent = connectionType;
}

function setActionButtons(running) {
  const startButton = document.getElementById('start-test');
  const cancelButton = document.getElementById('cancel-test');
  if (running) {
    startButton.classList.add('hidden');
    cancelButton.classList.remove('hidden');
  } else {
    startButton.classList.remove('hidden');
    cancelButton.classList.add('hidden');
  }
}

function ratingFromResults(download, upload, ping) {
  if (download >= 50 && upload >= 20 && ping <= 40) {
    return { label: 'Excellent', reason: 'Low latency and strong throughput.' };
  }
  if (download >= 25 && upload >= 10 && ping <= 70) {
    return { label: 'Very Good', reason: 'Stable speed and moderate responsiveness.' };
  }
  if (download >= 12 && upload >= 5 && ping <= 90) {
    return { label: 'Good', reason: 'Acceptable performance for everyday browsing.' };
  }
  if (download >= 5 && upload >= 2) {
    return { label: 'Fair', reason: 'Basic browsing works but video may stutter.' };
  }
  return { label: 'Poor', reason: 'Connection is weak or unstable.' };
}

function displayResults({ download, upload, ping, jitter, server, duration, rating }) {
  document.getElementById('result-download').textContent = `${download.toFixed(2)} Mbps`;
  document.getElementById('result-upload').textContent = `${upload.toFixed(2)} Mbps`;
  document.getElementById('result-ping').textContent = `${ping} ms`;
  document.getElementById('result-jitter').textContent = `${jitter} ms`;
  document.getElementById('result-server').textContent = server.name;
  document.getElementById('result-location').textContent = server.location;
  document.getElementById('result-duration').textContent = `${duration.toFixed(1)}s`;
  document.getElementById('quality-badge').textContent = rating.label;
  const resultsCard = document.getElementById('results-card');
  resultsCard.classList.remove('hidden');
}

function hideResults() {
  document.getElementById('results-card').classList.add('hidden');
}

function formatResultText({ download, upload, ping, jitter, server, rating }) {
  return `NetPulse Speed Test\nDownload: ${download.toFixed(2)} Mbps\nUpload: ${upload.toFixed(2)} Mbps\nPing: ${ping} ms\nJitter: ${jitter} ms\nServer: ${server.name} (${server.location})\nQuality: ${rating.label}`;
}

function showToast(message) {
  updateStatus(message);
}

async function runSpeedTest() {
  if (state.running) return;
  state.running = true;
  hideResults();
  setActionButtons(true);
  resetGraph();
  state.controller = new AbortController();
  state.startTime = performance.now();
  state.stage = 'Connecting';
  setGaugeStage('Connecting...');
  updateStatus('Connecting...');

  try {
    if (!navigator.onLine) {
      throw new Error('No internet connection detected.');
    }
    const server = await getServerInfo();
    updateServerPanel(server.server);
    updateStatus('Finding server...');
    await new Promise((resolve) => setTimeout(resolve, 400));
    setGaugeStage('Testing ping');
    const pingStats = await measurePing();
    updateMetric('ping', pingStats.avg);
    updateMetric('jitter', pingStats.jitter);

    setGaugeStage('Testing download');
    const downloadResult = await performDownloadTest(parseInt(localStorage.getItem('netpulseDuration') || '18', 10));
    setGaugeStage('Testing upload');
    const uploadResult = await performUploadTest(parseInt(localStorage.getItem('netpulseDuration') || '18', 10));
    const duration = (performance.now() - state.startTime) / 1000;
    const rating = ratingFromResults(downloadResult.mbps, uploadResult.mbps, pingStats.avg);
    const result = {
      download: downloadResult.mbps,
      upload: uploadResult.mbps,
      ping: pingStats.avg,
      jitter: pingStats.jitter,
      server: server.server,
      duration,
      rating,
    };
    displayResults(result);

    addHistoryEntry({
      timestamp: new Date().toLocaleString(),
      download: result.download,
      upload: result.upload,
      ping: result.ping,
      jitter: result.jitter,
      server: result.server.name,
      rating: result.rating.label,
    });
    renderHistory(document.getElementById('history-sort').value);
    setGaugeStage('Complete');
    updateStatus(`Test complete — ${rating.label}`);
  } catch (error) {
    if (error.name === 'AbortError') {
      showToast('Test cancelled.');
    } else {
      showToast(error.message || 'Unable to complete the test.');
    }
  } finally {
    state.running = false;
    setActionButtons(false);
    state.controller = null;
  }
}

function cancelSpeedTest() {
  if (state.running && state.controller) {
    state.controller.abort();
    state.running = false;
    setActionButtons(false);
  }
}

function setupShareAndCopy() {
  document.getElementById('copy-results').addEventListener('click', () => {
    const result = {
      download: Number(document.getElementById('result-download').textContent.replace(' Mbps', '')),
      upload: Number(document.getElementById('result-upload').textContent.replace(' Mbps', '')),
      ping: Number(document.getElementById('result-ping').textContent.replace(' ms', '')),
      jitter: Number(document.getElementById('result-jitter').textContent.replace(' ms', '')),
      server: document.getElementById('result-server').textContent,
      rating: document.getElementById('quality-badge').textContent,
    };
    const text = formatResultText({
      download: result.download,
      upload: result.upload,
      ping: result.ping,
      jitter: result.jitter,
      server: { name: result.server, location: document.getElementById('result-location').textContent },
      rating: { label: result.rating },
    });
    navigator.clipboard.writeText(text).then(() => {
      showToast('Results copied to clipboard.');
    }).catch(() => {
      showToast('Unable to copy results.');
    });
  });

  document.getElementById('share-results').addEventListener('click', async () => {
    const result = {
      download: Number(document.getElementById('result-download').textContent.replace(' Mbps', '')),
      upload: Number(document.getElementById('result-upload').textContent.replace(' Mbps', '')),
      ping: Number(document.getElementById('result-ping').textContent.replace(' ms', '')),
      jitter: Number(document.getElementById('result-jitter').textContent.replace(' ms', '')),
      server: document.getElementById('result-server').textContent,
      rating: document.getElementById('quality-badge').textContent,
    };
    const text = formatResultText({
      download: result.download,
      upload: result.upload,
      ping: result.ping,
      jitter: result.jitter,
      server: { name: result.server, location: document.getElementById('result-location').textContent },
      rating: { label: result.rating },
    });
    if (navigator.share) {
      try {
        await navigator.share({ title: 'NetPulse Results', text });
      } catch (_) {
        showToast('Sharing cancelled.');
      }
    } else {
      navigator.clipboard.writeText(text).then(() => {
        showToast('Share text copied to clipboard.');
      }).catch(() => {
        showToast('Unable to share results.');
      });
    }
  });
}

function setupNavigation() {
  const navButtons = Array.from(document.querySelectorAll('.nav-link'));
  const mobileButtons = Array.from(document.querySelectorAll('.mobile-nav-link'));
  const panels = ['dashboard', 'history', 'about', 'settings'];

  const switchToPanel = (panelId) => {
    panels.forEach((panel) => {
      const el = document.getElementById(panel);
      if (el) el.classList.toggle('panel-hidden', panel !== panelId);
    });
    navButtons.forEach((button) => {
      button.classList.toggle('active', button.dataset.panel === panelId);
    });
    mobileButtons.forEach((button) => {
      button.classList.toggle('active', button.dataset.panel === panelId);
    });
    const activePanel = document.getElementById(panelId);
    activePanel?.focus();
  };

  navButtons.forEach((button) => {
    button.addEventListener('click', () => switchToPanel(button.dataset.panel));
  });

  mobileButtons.forEach((button) => {
    button.addEventListener('click', () => {
      switchToPanel(button.dataset.panel);
      mobileMenu.classList.remove('open');
    });
  });

  const mobileMenu = document.querySelector('.mobile-menu');
  document.getElementById('mobile-menu-toggle').addEventListener('click', () => {
    mobileMenu.classList.toggle('open');
  });
  document.querySelector('.mobile-menu-close').addEventListener('click', () => {
    mobileMenu.classList.remove('open');
  });
}

function setupSettings() {
  const themeSelect = document.getElementById('theme-select');
  const durationSelect = document.getElementById('duration-select');
  const motionToggle = document.getElementById('motion-toggle');
  const themeToggle = document.getElementById('theme-toggle');

  const applyTheme = (theme) => {
    document.querySelector('.app-shell').dataset.theme = theme;
    themeSelect.value = theme;
    localStorage.setItem('netpulseTheme', theme);
    themeToggle.textContent = theme === 'dark' ? '🌙' : '☀️';
  };

  themeSelect.addEventListener('change', (event) => applyTheme(event.target.value));
  themeToggle.addEventListener('click', () => applyTheme(themeSelect.value === 'dark' ? 'light' : 'dark'));

  durationSelect.addEventListener('change', (event) => {
    localStorage.setItem('netpulseDuration', event.target.value);
  });

  motionToggle.addEventListener('change', (event) => {
    localStorage.setItem('netpulseReducedMotion', event.target.checked ? 'true' : 'false');
    if (event.target.checked) {
      document.documentElement.style.setProperty('transition', 'none');
    } else {
      document.documentElement.style.removeProperty('transition');
    }
  });

  const savedTheme = localStorage.getItem('netpulseTheme') || 'dark';
  const savedDuration = localStorage.getItem('netpulseDuration') || '18';
  const savedMotion = localStorage.getItem('netpulseReducedMotion') === 'true';
  applyTheme(savedTheme);
  durationSelect.value = savedDuration;
  motionToggle.checked = savedMotion;
}

function setupHistoryControls() {
  document.getElementById('clear-history').addEventListener('click', () => {
    clearHistory();
    renderHistory(document.getElementById('history-sort').value);
  });
  document.getElementById('history-sort').addEventListener('change', (event) => {
    renderHistory(event.target.value);
  });
  document.getElementById('history-list').addEventListener('click', (event) => {
    const target = event.target;
    if (target.dataset.remove) {
      removeHistoryEntry(Number(target.dataset.remove));
      renderHistory(document.getElementById('history-sort').value);
    }
  });
}

function setupControls() {
  document.getElementById('start-test').addEventListener('click', runSpeedTest);
  document.getElementById('cancel-test').addEventListener('click', cancelSpeedTest);
  document.getElementById('test-again').addEventListener('click', runSpeedTest);
}

window.addEventListener('load', async () => {
  initGraph();
  setupNavigation();
  setupSettings();
  setupHistoryControls();
  setupControls();
  setupShareAndCopy();
  renderHistory('newest');

  try {
    const server = await getServerInfo();
    updateServerPanel(server.server);
  } catch (error) {
    showToast('Server info unavailable.');
  }

  try {
    const network = await getNetworkInfo();
    updateNetworkPanel(network);
  } catch (error) {
    showToast('Network info unavailable.');
  }
});
