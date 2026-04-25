const path = require('path');

const config = {
  server: {
    port: process.env.NODE_PORT || 3001,
    host: process.env.NODE_HOST || '0.0.0.0'
  },

  goBackend: {
    url: process.env.GO_BACKEND_URL || 'http://localhost:8080',
    timeout: process.env.GO_TIMEOUT || 5000,
    reconnectInterval: process.env.GO_RECONNECT_INTERVAL || 3000
  },

  websocket: {
    pingInterval: process.env.WS_PING_INTERVAL || 25000,
    pingTimeout: process.env.WS_PING_TIMEOUT || 60000,
    maxReconnectAttempts: process.env.WS_MAX_RECONNECT_ATTEMPTS || 10,
    reconnectDelay: process.env.WS_RECONNECT_DELAY || 1000
  },

  cache: {
    ttl: process.env.CACHE_TTL || 30000,
    maxSize: process.env.CACHE_MAX_SIZE || 1000
  },

  alert: {
    notificationBuffer: process.env.ALERT_NOTIFICATION_BUFFER || 5000,
    deduplicationWindow: process.env.ALERT_DEDUPLICATION_WINDOW || 60000
  },

  log: {
    level: process.env.LOG_LEVEL || 'info',
    format: process.env.LOG_FORMAT || 'combined'
  }
};

module.exports = config;
