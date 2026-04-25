const { Server } = require('socket.io');
const config = require('../config');
const logger = require('../utils/logger');
const cache = require('./cache');
const goClient = require('./goClient');

class SocketIOService {
  constructor(server) {
    this.io = new Server(server, {
      cors: {
        origin: '*',
        methods: ['GET', 'POST']
      },
      pingInterval: config.websocket.pingInterval,
      pingTimeout: config.websocket.pingTimeout
    });

    this.connectedClients = new Map();
    this.setupMiddleware();
    this.setupHandlers();
  }

  setupMiddleware() {
    this.io.use((socket, next) => {
      const clientId = socket.handshake.query.clientId || socket.id;
      socket.clientId = clientId;
      logger.debug(`Socket.io middleware: client ${clientId} connecting`);
      next();
    });
  }

  setupHandlers() {
    this.io.on('connection', (socket) => {
      const clientId = socket.clientId;
      this.connectedClients.set(clientId, {
        socket,
        connectedAt: Date.now(),
        subscriptions: new Set()
      });

      logger.info(`Client connected: ${clientId} (Total: ${this.connectedClients.size})`);

      this.sendInitialData(socket);

      socket.on('subscribe', (channel) => {
        this.handleSubscribe(socket, channel);
      });

      socket.on('unsubscribe', (channel) => {
        this.handleUnsubscribe(socket, channel);
      });

      socket.on('get_hosts', async (filters, callback) => {
        try {
          const hosts = await goClient.getHosts(filters);
          if (callback) callback({ success: true, data: hosts });
        } catch (error) {
          if (callback) callback({ success: false, error: error.message });
        }
      });

      socket.on('get_host', async (hostId, callback) => {
        try {
          const host = await goClient.getHost(hostId);
          if (callback) callback({ success: true, data: host });
        } catch (error) {
          if (callback) callback({ success: false, error: error.message });
        }
      });

      socket.on('get_metrics', async (hostId, callback) => {
        try {
          const metrics = await goClient.getHostMetrics(hostId);
          if (callback) callback({ success: true, data: metrics });
        } catch (error) {
          if (callback) callback({ success: false, error: error.message });
        }
      });

      socket.on('get_metric_history', async (query, callback) => {
        try {
          const { hostId, metricType, startTime, endTime } = query;
          const history = await goClient.getMetricHistory(
            hostId,
            metricType,
            startTime ? new Date(startTime) : null,
            endTime ? new Date(endTime) : null
          );
          if (callback) callback({ success: true, data: history });
        } catch (error) {
          if (callback) callback({ success: false, error: error.message });
        }
      });

      socket.on('get_alerts', async (callback) => {
        try {
          const alerts = await goClient.getActiveAlerts();
          if (callback) callback({ success: true, data: alerts });
        } catch (error) {
          if (callback) callback({ success: false, error: error.message });
        }
      });

      socket.on('acknowledge_alert', async (data, callback) => {
        try {
          const { alertId, user } = data;
          const result = await goClient.acknowledgeAlert(alertId, user);
          if (callback) callback({ success: true, data: result });
        } catch (error) {
          if (callback) callback({ success: false, error: error.message });
        }
      });

      socket.on('get_alert_rules', async (callback) => {
        try {
          const rules = await goClient.getAlertRules();
          if (callback) callback({ success: true, data: rules });
        } catch (error) {
          if (callback) callback({ success: false, error: error.message });
        }
      });

      socket.on('create_alert_rule', async (rule, callback) => {
        try {
          const result = await goClient.createAlertRule(rule);
          if (callback) callback({ success: true, data: result });
        } catch (error) {
          if (callback) callback({ success: false, error: error.message });
        }
      });

      socket.on('update_alert_rule', async (data, callback) => {
        try {
          const { ruleId, rule } = data;
          const result = await goClient.updateAlertRule(ruleId, rule);
          if (callback) callback({ success: true, data: result });
        } catch (error) {
          if (callback) callback({ success: false, error: error.message });
        }
      });

      socket.on('delete_alert_rule', async (ruleId, callback) => {
        try {
          const result = await goClient.deleteAlertRule(ruleId);
          if (callback) callback({ success: true, data: result });
        } catch (error) {
          if (callback) callback({ success: false, error: error.message });
        }
      });

      socket.on('get_host_groups', async (callback) => {
        try {
          const groups = await goClient.getHostGroups();
          if (callback) callback({ success: true, data: groups });
        } catch (error) {
          if (callback) callback({ success: false, error: error.message });
        }
      });

      socket.on('get_services', async (callback) => {
        try {
          const services = await goClient.getServices();
          if (callback) callback({ success: true, data: services });
        } catch (error) {
          if (callback) callback({ success: false, error: error.message });
        }
      });

      socket.on('disconnect', (reason) => {
        this.handleDisconnect(socket, reason);
      });

      socket.on('error', (error) => {
        logger.error(`Socket.io error for client ${clientId}: ${error.message}`);
      });
    });
  }

  handleSubscribe(socket, channel) {
    const clientId = socket.clientId;
    const client = this.connectedClients.get(clientId);

    if (client) {
      client.subscriptions.add(channel);
      socket.join(channel);
      logger.debug(`Client ${clientId} subscribed to channel: ${channel}`);
    }
  }

  handleUnsubscribe(socket, channel) {
    const clientId = socket.clientId;
    const client = this.connectedClients.get(clientId);

    if (client) {
      client.subscriptions.delete(channel);
      socket.leave(channel);
      logger.debug(`Client ${clientId} unsubscribed from channel: ${channel}`);
    }
  }

  handleDisconnect(socket, reason) {
    const clientId = socket.clientId;
    this.connectedClients.delete(clientId);

    logger.info(`Client disconnected: ${clientId} (Reason: ${reason}, Total: ${this.connectedClients.size})`);
  }

  sendInitialData(socket) {
    const data = {
      hosts: cache.getAllHosts(),
      hostCounts: cache.getHostStatusCounts(),
      activeAlerts: cache.getActiveAlerts(),
      alertCounts: cache.getAlertLevelCounts(),
      alertRules: cache.getAlertRules(),
      hostGroups: cache.getHostGroups(),
      services: cache.getServices()
    };

    socket.emit('initial_data', data);
    logger.debug(`Sent initial data to client ${socket.clientId}`);
  }

  emit(event, data) {
    this.io.emit(event, data);
    logger.debug(`Broadcast event: ${event}`);
  }

  to(room) {
    return this.io.to(room);
  }

  getConnectedCount() {
    return this.connectedClients.size;
  }

  getConnectedClients() {
    return Array.from(this.connectedClients.keys());
  }
}

module.exports = SocketIOService;
