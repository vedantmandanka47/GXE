const http = require('http');
const fs = require('fs');
const path = require('path');

const DEFAULT_PORTS = [5173, 8080, 3001, 8000];
const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ttf': 'font/ttf'
};

const server = http.createServer((req, res) => {
  let decodedUrl = '';
  try {
    decodedUrl = decodeURIComponent(req.url.split('?')[0]);
  } catch (e) {
    decodedUrl = req.url.split('?')[0];
  }
  let safePath = path.normalize(decodedUrl).replace(/^(\.\.[\/\\])+/, '');
  const lowerPath = safePath.toLowerCase().replace(/\\/g, '/');
  const spaRoutes = ['/', '/dashboard', '/register', '/login', '/signup', '/admin', '/superadmin', '/team', '/reset-password', '/organizing-team'];
  if (spaRoutes.includes(lowerPath)) {
    safePath = '/index.html';
  }

  let filePath = path.join(__dirname, safePath);
  if (!fs.existsSync(filePath) && fs.existsSync(path.join(__dirname, 'frontend', 'dist', safePath))) {
    filePath = path.join(__dirname, 'frontend', 'dist', safePath);
  } else if (!fs.existsSync(filePath) && fs.existsSync(path.join(__dirname, 'frontend', safePath))) {
    filePath = path.join(__dirname, 'frontend', safePath);
  }
  let ext = path.extname(filePath).toLowerCase();

  // Route clean URLs or fallback to SPA index.html (e.g. /dashboard)
  if (!ext && !fs.existsSync(filePath)) {
    if (fs.existsSync(filePath + '.html')) {
      filePath = filePath + '.html';
      ext = '.html';
    } else if (fs.existsSync(path.join(__dirname, 'frontend', 'dist', safePath + '.html'))) {
      filePath = path.join(__dirname, 'frontend', 'dist', safePath + '.html');
      ext = '.html';
    } else if (fs.existsSync(path.join(__dirname, 'frontend', safePath + '.html'))) {
      filePath = path.join(__dirname, 'frontend', safePath + '.html');
      ext = '.html';
    } else if (fs.existsSync(path.join(__dirname, 'frontend', 'dist', 'index.html'))) {
      filePath = path.join(__dirname, 'frontend', 'dist', 'index.html');
      ext = '.html';
    } else if (fs.existsSync(path.join(__dirname, 'frontend', 'index.html'))) {
      filePath = path.join(__dirname, 'frontend', 'index.html');
      ext = '.html';
    }
  }

  fs.stat(filePath, (err, stats) => {
    if (err || !stats.isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/plain' });
      res.end('404 Not Found');
      return;
    }

    const contentType = MIME_TYPES[ext] || 'application/octet-stream';
    res.writeHead(200, {
      'Content-Type': contentType,
      'Cache-Control': 'no-cache',
      'Access-Control-Allow-Origin': '*'
    });

    const stream = fs.createReadStream(filePath);
    stream.pipe(res);
  });
});

function tryListen(portIndex) {
  if (portIndex >= DEFAULT_PORTS.length) {
    console.error('Could not find an available port.');
    process.exit(1);
  }

  const port = DEFAULT_PORTS[portIndex];
  server.removeAllListeners('error');
  server.on('error', (err) => {
    if (err.code === 'EADDRINUSE') {
      tryListen(portIndex + 1);
    } else {
      console.error(err);
    }
  });

  server.listen(port, () => {
    console.log(`GCET X Exxat Hackathon website is live at: http://localhost:${port}`);
  });
}

tryListen(0);
