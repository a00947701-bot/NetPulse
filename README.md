# NetPulse Speed Test

NetPulse is a browser-based internet speed testing web application built with vanilla HTML, CSS, JavaScript, Node.js, and Express. It measures download speed, upload speed, latency, jitter, and displays a modern responsive dashboard with live graphs, history, and connection ratings.

## Features

- Download speed test
- Upload speed test
- Ping and jitter measurement
- Live speed gauge and real-time graph
- Server information and status
- Connection quality rating
- Local history stored in `localStorage`
- Dark/light mode with theme persistence
- Responsive design for desktop, tablet, and mobile
- Accessible UI with keyboard support and ARIA labels
- Rate-limited and secure backend endpoints

## Requirements

- Node.js 18+ (recommended)
- npm

## Installation

```bash
npm install
```

## Run

```bash
npm start
```

Open `http://localhost:3000` in your browser.

## Development

```bash
npm run dev
```

## API Endpoints

- `GET /api/server-info` — returns server metadata and location
- `GET /api/ping` — measures one ping response
- `GET /api/download` — streams a binary payload for download testing
- `POST /api/upload` — accepts upload data and returns a small acknowledgement
- `GET /api/network-info` — returns public IP and server info

## How Speed Measurement Works

- **Ping** uses multiple lightweight requests and measures round-trip time.
- **Download** uses repeated fetch requests to `/api/download` and measures bytes received per second from actual transfers.
- **Upload** generates binary data in the browser and posts it to `/api/upload`, measuring bytes sent per second.
- **Jitter** is calculated from the variability between ping samples.

## Limitations

- Browser upload speed may be influenced by CPU and JS overhead.
- Network results can vary due to local ISP, network conditions, and browser throttling.
- Public IP detection depends on the server's ability to inspect request headers.

## Security Notes

- Upload size is limited and validated on the server.
- The backend does not store uploaded payloads or arbitrary files.
- CORS is restricted to the served origin.
- Security headers are enabled via `helmet`.

## Project Structure

```
speed-test/
├── server/
│   ├── server.js
│   ├── package.json
│   └── routes/
│       └── speedtest.js
├── public/
│   ├── index.html
│   ├── css/style.css
│   └── js/
│       ├── app.js
│       ├── speedtest.js
│       ├── gauge.js
│       └── history.js
├── README.md
└── .gitignore
```

## Notes

- The app keeps history locally and does not require a database.
- Browser features like Web Share are used when available with fallbacks.
