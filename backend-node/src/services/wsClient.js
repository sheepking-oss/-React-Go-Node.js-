const WebSocket = require('ws');
const config = require('../config');
const logger = require('../utils/logger');
const cache = require('./cache');
const goClient = require('./goClient');

class WebSocketClient {
  constructor(socketIOServer) {
    this.socketIO = socketIOServer;
    this.ws = null;
    this.isConnected = false;
    this.reconnectAttempts = 0;
    this.maxReconnectAttempts = config.websocket.maxReconnectAttempts;
    this.reconnectDelay = config.websocket.reconnectDelay;
    this.pingInterval = config.websocket.pingInterval;
    this.pingTimer = null;
    this.url = this.buildWebSocketUrl();
  }

  buildWebSocketUrl() {
    const baseUrl = config.goBackend.url;
    const urlObj = new URL(baseUrl);
    const protocol = urlObj.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${protocol}//${urlObj.host}/ws`;
  }

  connect() {
    logger.info(`Connecting to Go backend WebSocket: ${this.url}`);

    try {
      this.ws = new WebSocket(this.url);

      this.ws.on('open', () => {
        this.isConnected = true;
        this.reconnectAttempts = 0;
        logger.info('WebSocket connection established with Go backend');
        this.startHeartbeat();
        this.syncInitialData();
      });

      this.ws.on('message', (data) => {
        try {
          const message = JSON.parse(data);
          this.handleMessage(message);
        } catch (error) {
          logger.error(`Failed to parse WebSocket message: ${error.message}`);
        }
      });

      this.ws.on('close', (code, reason) => {
        this.isConnected = false;
        this.stopHeartbeat();
        logger.warn(`WebSocket connection closed: ${code} - ${reason}`);
        this.scheduleReconnect();
      });

      this.ws.on('error', (error) => {
        logger.error(`WebSocket error: ${error.message}`);
      });

      this.ws.on('pong', () => {
        logger.debug('Received pong from Go backend');
      });

    } catch (error) {
      logger.error(`Failed to create WebSocket connection: ${error.message}`);
      this.scheduleReconnect();
    }
  }

  handleMessage(message) {
    const { type, payload } = message;

    logger.debug(`Received WebSocket message: ${type}`);

    switch (type) {
      case 'metric_update':
        this.handleMetricUpdate(payload);
        break;

      case 'alert':
        this.handleAlert(payload);
        break;

      case 'alert_resolve':
        this.handleAlertResolve(payload);
        break;

      case 'host_status':
        this.handleHostStatus(payload);
        break;

      case 'pong':
        logger.debug('Received pong response');
        break;

      default:
        logger.debug(`Unhandled WebSocket message type: ${type}`);
    }
  }

  handleMetricUpdate(metrics) {
    cache.setMetrics(metrics.host_id, metrics);

    if (this.socketIO) {
      this.socketIO.emit('metric_update', metrics);
      this.socketIO.to(`host:${metrics.host_id}`).emit('host_metric_update', metrics);
    }
  }

  handleAlert(alert) {
    cache.setAlert(alert);
    logger.warn(`New alert: ${alert.level} - ${alert.message} (Host: ${alert.hostname})`);

    if (this.socketIO) {
      this.socketIO.emit('alert', alert);
      this.socketIO.emit('alerts_update', {
        active: cache.getActiveAlerts(),
        counts: cache.getAlertLevelCounts()
      });
    }
  }

  handleAlertResolve(alert) {
    cache.setAlert(alert);
    logger.info(`Alert resolved: ${alert.message} (Duration: ${alert.duration})`);

    if (this.socketIO) {
      this.socketIO.emit('alert_resolve', alert);
      this.socketIO.emit('alerts_update', {
        active: cache.getActiveAlerts(),
        counts: cache.getAlertLevelCounts()
      });
    }
  }

  handleHostStatus(statusData) {
    const host = cache.getHost(statusData.host_id);
    if (host) {
      host.status = statusData.status;
      cache.setHost(host);
    }

    if (this.socketIO) {
      this.socketIO.emit('host_status_update', statusData);
      this.socketIO.emit('hosts_update', {
        hosts: cache.getAllHosts(),
        counts: cache.getHostStatusCounts()
      });
    }
  }

  startHeartbeat() {
    this.pingTimer = setInterval(() => {
      if (this.ws && this.isConnected) {
        try {
          this.ws.send(JSON.stringify({
            type: 'ping',
            payload: null
          }));
          logger.debug('Sent ping to Go backend');
        } catch (error) {
          logger.error(`Failed to send ping: ${error.message}`);
        }
      }
    }, this.pingInterval);
  }

  stopHeartbeat() {
    if (this.pingTimer) {
      clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
  }

  scheduleReconnect() {
    if (this.reconnectAttempts >= this.maxReconnectAttempts) {
      logger.error('Max reconnect attempts reached, giving up');
      return;
    }

    const delay = this.reconnectDelay * Math.pow(2, this.reconnectAttempts);
    this.reconnectAttempts++;

    logger.info(`Scheduling reconnect attempt ${this.reconnectAttempts} in ${delay}ms`);

    setTimeout(() => {
      if (!this.isConnected) {
        logger.info(`Attempting to reconnect (attempt ${this.reconnectAttempts})`);
        this.connect();
      }
    }, delay);
  }

  async syncInitialData() {
    logger.info('Syncing initial data from Go backend...');

    try {
      await Promise.all([
        goClient.getHosts(),
        goClient.getActiveAlerts(),
        goClient.getAlertRules(),
        goClient.getHostGroups(),
        goClient.getServices(),
        goClient.getMetrics()
      ]);

      logger.info('Initial data sync completed');

      if (this.socketIO) {
        this.socketIO.emit('initial_data', {
          hosts: cache.getAllHosts(),
          hostCounts: cache.getHostStatusCounts(),
          activeAlerts: cache.getActiveAlerts(),
          alertCounts: cache.getAlertLevelCounts(),
          alertRules: cache.getAlertRules(),
          hostGroups: cache.getHostGroups(),
          services: cache.getServices()
        });
      }

    } catch (error) {
      logger.error(`Initial data sync failed: ${error.message}`);
    }
  }

  send(message) {
    if (this.ws && this.isConnected) {
      this.ws.send(JSON.stringify(message));
    }
  }

  subscribe(channel) {
    this.send({
      type: 'subscribe',
      payload: channel
    });
  }

  unsubscribe(channel) {
    this.send({
      type: 'unsubscribe',
      payload: channel
    });
  }

  disconnect() {
    this.stopHeartbeat();
    if (this.ws) {
      this.ws.close();
    }
  }
}

module.exports = WebSocketClient;
