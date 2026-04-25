const axios = require('axios');
const config = require('../config');
const logger = require('../utils/logger');
const cache = require('./cache');

class GoBackendClient {
  constructor() {
    this.baseURL = config.goBackend.url;
    this.timeout = config.goBackend.timeout;
    this.client = axios.create({
      baseURL: this.baseURL,
      timeout: this.timeout,
      headers: {
        'Content-Type': 'application/json'
      }
    });

    this.setupInterceptors();
  }

  setupInterceptors() {
    this.client.interceptors.response.use(
      response => response,
      error => {
        logger.error(`Go backend request failed: ${error.message}`);
        if (error.code === 'ECONNREFUSED') {
          logger.error('Go backend is not available');
        }
        return Promise.reject(error);
      }
    );
  }

  async healthCheck() {
    try {
      const response = await this.client.get('/api/v1/health');
      return response.data;
    } catch (error) {
      logger.error(`Health check failed: ${error.message}`);
      return null;
    }
  }

  async getHosts(filters = {}) {
    try {
      const params = {};
      if (filters.group) params.group = filters.group;
      if (filters.service) params.service = filters.service;
      if (filters.status) params.status = filters.status;

      const response = await this.client.get('/api/v1/hosts', { params });
      const hosts = response.data.data;

      for (const host of hosts) {
        cache.setHost(host);
      }

      return hosts;
    } catch (error) {
      logger.error(`Get hosts failed: ${error.message}`);
      return cache.getAllHosts();
    }
  }

  async getHost(hostId) {
    try {
      const response = await this.client.get(`/api/v1/hosts/${hostId}`);
      const host = response.data.data;
      cache.setHost(host);
      return host;
    } catch (error) {
      logger.error(`Get host ${hostId} failed: ${error.message}`);
      return cache.getHost(hostId);
    }
  }

  async updateHost(hostId, data) {
    try {
      const response = await this.client.put(`/api/v1/hosts/${hostId}`, data);
      const host = response.data.data;
      cache.setHost(host);
      return host;
    } catch (error) {
      logger.error(`Update host ${hostId} failed: ${error.message}`);
      throw error;
    }
  }

  async getMetrics() {
    try {
      const response = await this.client.get('/api/v1/metrics');
      const metricsMap = response.data.data;

      for (const [hostId, metrics] of Object.entries(metricsMap)) {
        cache.setMetrics(hostId, metrics);
      }

      return metricsMap;
    } catch (error) {
      logger.error(`Get metrics failed: ${error.message}`);
      return null;
    }
  }

  async getHostMetrics(hostId, limit = 10) {
    try {
      const response = await this.client.get(`/api/v1/metrics/${hostId}`, {
        params: { limit }
      });
      const metrics = response.data.data;

      for (const m of metrics) {
        cache.setMetrics(hostId, m);
      }

      return metrics;
    } catch (error) {
      logger.error(`Get host metrics ${hostId} failed: ${error.message}`);
      return cache.getMetricsHistory(hostId, limit);
    }
  }

  async getMetricHistory(hostId, metricType, startTime, endTime) {
    try {
      const params = { type: metricType };
      if (startTime) params.start = startTime.toISOString();
      if (endTime) params.end = endTime.toISOString();

      const response = await this.client.get(`/api/v1/metrics/${hostId}/history`, { params });
      return response.data.data;
    } catch (error) {
      logger.error(`Get metric history failed: ${error.message}`);
      return null;
    }
  }

  async getAlerts() {
    try {
      const response = await this.client.get('/api/v1/alerts');
      const alerts = response.data.data;

      for (const alert of alerts) {
        cache.setAlert(alert);
      }

      return alerts;
    } catch (error) {
      logger.error(`Get alerts failed: ${error.message}`);
      return cache.getAllAlerts();
    }
  }

  async getActiveAlerts() {
    try {
      const response = await this.client.get('/api/v1/alerts/active');
      const alerts = response.data.data;

      for (const alert of alerts) {
        cache.setAlert(alert);
      }

      return alerts;
    } catch (error) {
      logger.error(`Get active alerts failed: ${error.message}`);
      return cache.getActiveAlerts();
    }
  }

  async acknowledgeAlert(alertId, user = 'anonymous') {
    try {
      const response = await this.client.post(`/api/v1/alerts/${alertId}/acknowledge`, {
        user
      });
      return response.data;
    } catch (error) {
      logger.error(`Acknowledge alert ${alertId} failed: ${error.message}`);
      throw error;
    }
  }

  async getAlertRules() {
    try {
      const response = await this.client.get('/api/v1/alert-rules');
      const rules = response.data.data;
      cache.setAlertRules(rules);
      return rules;
    } catch (error) {
      logger.error(`Get alert rules failed: ${error.message}`);
      return cache.getAlertRules();
    }
  }

  async createAlertRule(rule) {
    try {
      const response = await this.client.post('/api/v1/alert-rules', rule);
      await this.getAlertRules();
      return response.data;
    } catch (error) {
      logger.error(`Create alert rule failed: ${error.message}`);
      throw error;
    }
  }

  async updateAlertRule(ruleId, rule) {
    try {
      const response = await this.client.put(`/api/v1/alert-rules/${ruleId}`, rule);
      await this.getAlertRules();
      return response.data;
    } catch (error) {
      logger.error(`Update alert rule ${ruleId} failed: ${error.message}`);
      throw error;
    }
  }

  async deleteAlertRule(ruleId) {
    try {
      const response = await this.client.delete(`/api/v1/alert-rules/${ruleId}`);
      await this.getAlertRules();
      return response.data;
    } catch (error) {
      logger.error(`Delete alert rule ${ruleId} failed: ${error.message}`);
      throw error;
    }
  }

  async getHostGroups() {
    try {
      const response = await this.client.get('/api/v1/host-groups');
      const groups = response.data.data;

      for (const group of groups) {
        cache.setHostGroup(group);
      }

      return groups;
    } catch (error) {
      logger.error(`Get host groups failed: ${error.message}`);
      return cache.getHostGroups();
    }
  }

  async createHostGroup(group) {
    try {
      const response = await this.client.post('/api/v1/host-groups', group);
      await this.getHostGroups();
      return response.data;
    } catch (error) {
      logger.error(`Create host group failed: ${error.message}`);
      throw error;
    }
  }

  async updateHostGroup(groupId, group) {
    try {
      const response = await this.client.put(`/api/v1/host-groups/${groupId}`, group);
      await this.getHostGroups();
      return response.data;
    } catch (error) {
      logger.error(`Update host group ${groupId} failed: ${error.message}`);
      throw error;
    }
  }

  async deleteHostGroup(groupId) {
    try {
      const response = await this.client.delete(`/api/v1/host-groups/${groupId}`);
      await this.getHostGroups();
      return response.data;
    } catch (error) {
      logger.error(`Delete host group ${groupId} failed: ${error.message}`);
      throw error;
    }
  }

  async getServices() {
    try {
      const response = await this.client.get('/api/v1/services');
      const services = response.data.data;

      for (const service of services) {
        cache.setService(service);
      }

      return services;
    } catch (error) {
      logger.error(`Get services failed: ${error.message}`);
      return cache.getServices();
    }
  }

  async createService(service) {
    try {
      const response = await this.client.post('/api/v1/services', service);
      await this.getServices();
      return response.data;
    } catch (error) {
      logger.error(`Create service failed: ${error.message}`);
      throw error;
    }
  }

  async updateService(serviceId, service) {
    try {
      const response = await this.client.put(`/api/v1/services/${serviceId}`, service);
      await this.getServices();
      return response.data;
    } catch (error) {
      logger.error(`Update service ${serviceId} failed: ${error.message}`);
      throw error;
    }
  }

  async deleteService(serviceId) {
    try {
      const response = await this.client.delete(`/api/v1/services/${serviceId}`);
      await this.getServices();
      return response.data;
    } catch (error) {
      logger.error(`Delete service ${serviceId} failed: ${error.message}`);
      throw error;
    }
  }
}

module.exports = new GoBackendClient();
