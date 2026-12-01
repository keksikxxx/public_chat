const http = require('http');
const httpProxy = require('http-proxy');

const proxy = httpProxy.createProxyServer({
  proxyTimeout: 60000,
  timeout: 60000
});

const routes = {
  '/api/auth': 'http://auth-service:3001',
  '/api/users': 'http://user-service:3002',
  '/api/messages': 'http://chat-service:3003',
  '/api/chats': 'http://chat-service:3003',
  '/api/internal': 'http://chat-service:3003',
};

const server = http.createServer((req, res) => {
  // CORS headers
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  // Health check
  if (req.url === '/health') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ status: 'ok', service: 'gateway' }));
    return;
  }

  // Find matching route
  let target = null;
  for (const [path, url] of Object.entries(routes)) {
    if (req.url.startsWith(path)) {
      target = url;
      break;
    }
  }

  if (target) {
    console.log(`[PROXY] ${req.method} ${req.url} -> ${target}`);
    proxy.web(req, res, { target }, (err) => {
      console.error(`[PROXY ERROR] ${err.message}`);
      res.writeHead(502);
      res.end('Bad Gateway');
    });
  } else {
    console.log(`[404] ${req.method} ${req.url}`);
    res.writeHead(404);
    res.end('Not Found');
  }
});

// WebSocket support
server.on('upgrade', (req, socket, head) => {
  if (req.url.startsWith('/socket.io')) {
    console.log(`[WS PROXY] ${req.url} -> http://chat-service:3003`);
    proxy.ws(req, socket, head, { target: 'http://chat-service:3003' });
  }
});

server.listen(3000, () => {
  console.log('Gateway running on port 3000');
});
