const path = require('path');
const express = require('express');
const helmet = require('helmet');
const compression = require('compression');
const cors = require('cors');
const morgan = require('morgan');
const speedtestRoutes = require('./routes/speedtest');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(helmet());
app.use(compression());
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: false }));
app.use(cors({ origin: true, methods: ['GET', 'POST'] }));
app.use(morgan('tiny'));

app.use(express.static(path.join(__dirname, '..', 'public')));
app.use('/api', speedtestRoutes);

app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, '..', 'public', 'index.html'));
});

app.listen(PORT, () => {
  console.log(`NetPulse server running on http://localhost:${PORT}`);
});
