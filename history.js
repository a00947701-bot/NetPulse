const HISTORY_KEY = 'netpulseHistory';

function loadHistory() {
  try {
    const stored = localStorage.getItem(HISTORY_KEY);
    return stored ? JSON.parse(stored) : [];
  } catch (error) {
    return [];
  }
}

function saveHistory(records) {
  localStorage.setItem(HISTORY_KEY, JSON.stringify(records));
}

function addHistoryEntry(entry) {
  const records = loadHistory();
  records.unshift(entry);
  saveHistory(records);
}

function removeHistoryEntry(index) {
  const records = loadHistory();
  if (index >= 0 && index < records.length) {
    records.splice(index, 1);
    saveHistory(records);
  }
}

function clearHistory() {
  localStorage.removeItem(HISTORY_KEY);
}

function renderHistory(sortOrder = 'newest') {
  const historyList = document.getElementById('history-list');
  const records = loadHistory();
  if (sortOrder === 'oldest') {
    records.reverse();
  }
  historyList.innerHTML = '';
  if (!records.length) {
    historyList.innerHTML = '<div class="history-item"><p>No saved tests yet. Run a speed test to store results locally.</p></div>';
    return;
  }
  records.forEach((record, index) => {
    const row = document.createElement('article');
    row.className = 'history-item';
    row.innerHTML = `
      <div class="history-row">
        <div>
          <strong>${record.timestamp}</strong>
          <p>${record.server}</p>
        </div>
        <div>
          <span>${record.download.toFixed(2)} ↓</span>
          <span>${record.upload.toFixed(2)} ↑</span>
        </div>
      </div>
      <div class="history-row">
        <span>Ping ${record.ping} ms</span>
        <span>Jitter ${record.jitter} ms</span>
        <span>${record.rating}</span>
      </div>
      <button type="button" class="secondary-button" data-remove="${index}">Delete</button>
    `;
    historyList.appendChild(row);
  });
}
