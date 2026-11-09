import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;

// Economic Calendar in-memory Cache
let calendarCache: {
  timestamp: number;
  data: any;
} | null = null;
const CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes

const CALENDAR_API_URL =
  'https://showmytrades.com/api/public/calendar/v1?currency=USD%2CEUR%2CGBP%2CJPY%2CAUD%2CCAD%2CCHF%2CNZD%2CCNY&impact=high%2Cmedium%2Clow&days=7';

app.get('/api/calendar', async (req, res) => {
  try {
    const forceRefresh = req.query.refresh === 'true';
    const now = Date.now();

    if (!forceRefresh && calendarCache && now - calendarCache.timestamp < CACHE_TTL_MS) {
      res.setHeader('X-Cache', 'HIT');
      return res.json(calendarCache.data);
    }

    const response = await fetch(CALENDAR_API_URL, {
      headers: {
        'Accept': 'application/json',
        'User-Agent': 'TradeJournal-Calendar-Proxy/1.0',
      },
      signal: AbortSignal.timeout(10000),
    });

    if (!response.ok) {
      throw new Error(`External calendar API responded with status ${response.status}`);
    }

    const data = await response.json();
    calendarCache = {
      timestamp: now,
      data,
    };

    res.setHeader('X-Cache', 'MISS');
    return res.json(data);
  } catch (err: any) {
    console.error('Error fetching economic calendar from server proxy:', err);
    if (calendarCache?.data) {
      res.setHeader('X-Cache', 'STALE');
      return res.json(calendarCache.data);
    }
    return res.status(502).json({
      success: false,
      error: err?.message || 'Failed to fetch economic calendar data',
    });
  }
});

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`TradeJournal server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
