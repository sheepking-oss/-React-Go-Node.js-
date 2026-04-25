const config = require('../config');
const logger = require('../utils/logger');

class DataCache {
  constructor() {
    this.hosts = new Map();
    this.metrics = new Map();
    this.alerts = new Map();
    this.alertRules = [];
    this.hostGroups = new Map();
    this.services = new Map();
    this.metricHistory = new Map();

    this.ttl = config.cache.ttl;
    this.maxSize = config.cache.maxSize;

    this.startCleanup();
  }

  setHost(host) {
    this.hosts.set(host.id, {
      data: host,
      timestamp: Date.now()
    });
    logger.debug(`Cache: Updated host ${host.id}`);
  }

  getHost(hostId) {
    const entry = this.hosts.get(hostId);
    if (!entry) return null;

    if (Date.now() - entry.timestamp > this.ttl) {
      this.hosts.delete(hostId);
      return null;
    }

    return entry.data;
  }

  getAllHosts() {
    const hosts = [];
    const now = Date.now();

    for (const [id, entry] of this.hosts) {
      if (now - entry.timestamp <= this.ttl) {
        hosts.push(entry.data);
      } else {
        this.hosts.delete(id);
      }
    }

    return hosts;
  }

  setMetrics(hostId, metrics) {
    let hostMetrics = this.metrics.get(hostId);
    if (!hostMetrics) {
      hostMetrics = [];
      this.metrics.set(hostId, hostMetrics);
    }

    hostMetrics.push({
      data: metrics,
      timestamp: Date.now()
    });

    if (hostMetrics.length > this.maxSize) {
      hostMetrics.shift();
    }

    logger.debug(`Cache: Updated metrics for host ${hostId}`);
  }

  getLatestMetrics(hostId) {
    const metrics = this.metrics.get(hostId);
    if (!metrics || metrics.length === 0) return null;

    const latest = metrics[metrics.length - 1];
    if (Date.now() - latest.timestamp > this.ttl) {
      return null;
    }

    return latest.data;
  }

  getMetricsHistory(hostId, limit = 100) {
    const metrics = this.metrics.get(hostId);
    if (!metrics) return [];

    const now = Date.now();
    const validMetrics = metrics.filter(m => now - m.timestamp <= this.ttl);

    return validMetrics.slice(-limit).map(m => m.data);
  }

  setAlert(alert) {
    const key = alert.id;
    this.alerts.set(key, {
      data: alert,
      timestamp: Date.now()
    });

    logger.debug(`Cache: Updated alert ${alert.id}`);
  }

  getActiveAlerts() {
    const activeAlerts = [];
    const now = Date.now();

    for (const [id, entry] of this.alerts) {
      if (now - entry.timestamp <= this.ttl) {
        const status = entry.data.status;
        if (status === 'active' || status === 'firing' || status === 'ongoing' || status === 'pending') {
          if (status !== 'suppressed') {
            activeAlerts.push(entry.data);
          }
        }
      } else {
        this.alerts.delete(id);
      }
    }

    activeAlerts.sort((a, b) => {
      const levelPriority = {
        critical: 3,
        warning: 2,
        info: 1,
      };
      if (levelPriority[a.level] !== levelPriority[b.level]) {
        return levelPriority[b.level] - levelPriority[a.level];
      }
      return new Date(b.created_at) - new Date(a.created_at);
    });

    return activeAlerts;
  }

  getAllAlerts() {
    const alerts = [];
    const now = Date.now();

    for (const [id, entry] of this.alerts) {
      if (now - entry.timestamp <= this.ttl) {
        alerts.push(entry.data);
      } else {
        this.alerts.delete(id);
      }
    }

    return alerts;
  }

  setAlertRules(rules) {
    this.alertRules = rules;
    logger.debug(`Cache: Updated alert rules (${rules.length} rules)`);
  }

  getAlertRules() {
    return this.alertRules;
  }

  setHostGroup(group) {
    this.hostGroups.set(group.id, {
      data: group,
      timestamp: Date.now()
    });
    logger.debug(`Cache: Updated host group ${group.id}`);
  }

  getHostGroups() {
    const groups = [];
    const now = Date.now();

    for (const [id, entry] of this.hostGroups) {
      if (now - entry.timestamp <= this.ttl) {
        groups.push(entry.data);
      } else {
        this.hostGroups.delete(id);
      }
    }

    return groups;
  }

  setService(service) {
    this.services.set(service.id, {
      data: service,
      timestamp: Date.now()
    });
    logger.debug(`Cache: Updated service ${service.id}`);
  }

  getServices() {
    const services = [];
    const now = Date.now();

    for (const [id, entry] of this.services) {
      if (now - entry.timestamp <= this.ttl) {
        services.push(entry.data);
      } else {
        this.services.delete(id);
      }
    }

    return services;
  }

  getHostStatusCounts() {
    const counts = {
      healthy: 0,
      warning: 0,
      critical: 0,
      unknown: 0
    };

    for (const host of this.getAllHosts()) {
      counts[host.status] = (counts[host.status] || 0) + 1;
    }

    return counts;
  }

  getAlertLevelCounts() {
    const counts = {
      info: 0,
      warning: 0,
      critical: 0
    };

    for (const alert of this.getActiveAlerts()) {
      counts[alert.level] = (counts[alert.level] || 0) + 1;
    }

    return counts;
  }

  clear() {
    this.hosts.clear();
    this.metrics.clear();
    this.alerts.clear();
    this.alertRules = [];
    this.hostGroups.clear();
    this.services.clear();
    this.metricHistory.clear();
    logger.info('Cache cleared');
  }

  startCleanup() {
    setInterval(() => {
      const now = Date.now();
      let cleaned = 0;

      for (const [id, entry] of this.hosts) {
        if (now - entry.timestamp > this.ttl) {
          this.hosts.delete(id);
          cleaned++;
        }
      }

      if (cleaned > 0) {
        logger.debug(`Cleaned ${cleaned} expired entries from cache`);
      }
    }, this.ttl);
  }
}

module.exports = new DataCache();
