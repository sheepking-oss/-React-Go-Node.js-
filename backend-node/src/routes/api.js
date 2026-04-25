const express = require('express');
const router = express.Router();
const logger = require('../utils/logger');
const cache = require('../services/cache');
const goClient = require('../services/goClient');

router.get('/health', (req, res) => {
  res.json({
    status: 'ok',
    timestamp: Date.now(),
    service: 'monitor-backend-node'
  });
});

router.get('/hosts', async (req, res) => {
  try {
    const { group, service, status } = req.query;
    const filters = {};
    if (group) filters.group = group;
    if (service) filters.service = service;
    if (status) filters.status = status;

    const hosts = await goClient.getHosts(filters);
    res.json({
      success: true,
      data: hosts,
      counts: cache.getHostStatusCounts()
    });
  } catch (error) {
    logger.error(`GET /hosts error: ${error.message}`);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

router.get('/hosts/:id', async (req, res) => {
  try {
    const host = await goClient.getHost(req.params.id);
    if (host) {
      res.json({
        success: true,
        data: host
      });
    } else {
      res.status(404).json({
        success: false,
        error: 'Host not found'
      });
    }
  } catch (error) {
    logger.error(`GET /hosts/${req.params.id} error: ${error.message}`);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

router.put('/hosts/:id', async (req, res) => {
  try {
    const host = await goClient.updateHost(req.params.id, req.body);
    res.json({
      success: true,
      data: host
    });
  } catch (error) {
    logger.error(`PUT /hosts/${req.params.id} error: ${error.message}`);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

router.get('/metrics', async (req, res) => {
  try {
    const metrics = await goClient.getMetrics();
    res.json({
      success: true,
      data: metrics
    });
  } catch (error) {
    logger.error(`GET /metrics error: ${error.message}`);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

router.get('/metrics/:hostId', async (req, res) => {
  try {
    const { limit = 10 } = req.query;
    const metrics = await goClient.getHostMetrics(req.params.hostId, parseInt(limit));
    res.json({
      success: true,
      data: metrics
    });
  } catch (error) {
    logger.error(`GET /metrics/${req.params.hostId} error: ${error.message}`);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

router.get('/metrics/:hostId/history', async (req, res) => {
  try {
    const { type, start, end } = req.query;
    const startTime = start ? new Date(start) : null;
    const endTime = end ? new Date(end) : null;

    const history = await goClient.getMetricHistory(
      req.params.hostId,
      type,
      startTime,
      endTime
    );

    res.json({
      success: true,
      data: history
    });
  } catch (error) {
    logger.error(`GET /metrics/${req.params.hostId}/history error: ${error.message}`);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

router.get('/alerts', async (req, res) => {
  try {
    const alerts = await goClient.getAlerts();
    res.json({
      success: true,
      data: alerts,
      counts: cache.getAlertLevelCounts()
    });
  } catch (error) {
    logger.error(`GET /alerts error: ${error.message}`);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

router.get('/alerts/active', async (req, res) => {
  try {
    const alerts = await goClient.getActiveAlerts();
    res.json({
      success: true,
      data: alerts,
      counts: cache.getAlertLevelCounts()
    });
  } catch (error) {
    logger.error(`GET /alerts/active error: ${error.message}`);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

router.post('/alerts/:id/acknowledge', async (req, res) => {
  try {
    const { user = 'anonymous' } = req.body;
    const result = await goClient.acknowledgeAlert(req.params.id, user);
    res.json({
      success: true,
      data: result
    });
  } catch (error) {
    logger.error(`POST /alerts/${req.params.id}/acknowledge error: ${error.message}`);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

router.get('/alert-rules', async (req, res) => {
  try {
    const rules = await goClient.getAlertRules();
    res.json({
      success: true,
      data: rules
    });
  } catch (error) {
    logger.error(`GET /alert-rules error: ${error.message}`);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

router.post('/alert-rules', async (req, res) => {
  try {
    const result = await goClient.createAlertRule(req.body);
    res.json({
      success: true,
      data: result
    });
  } catch (error) {
    logger.error(`POST /alert-rules error: ${error.message}`);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

router.put('/alert-rules/:id', async (req, res) => {
  try {
    const result = await goClient.updateAlertRule(req.params.id, req.body);
    res.json({
      success: true,
      data: result
    });
  } catch (error) {
    logger.error(`PUT /alert-rules/${req.params.id} error: ${error.message}`);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

router.delete('/alert-rules/:id', async (req, res) => {
  try {
    const result = await goClient.deleteAlertRule(req.params.id);
    res.json({
      success: true,
      data: result
    });
  } catch (error) {
    logger.error(`DELETE /alert-rules/${req.params.id} error: ${error.message}`);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

router.get('/host-groups', async (req, res) => {
  try {
    const groups = await goClient.getHostGroups();
    res.json({
      success: true,
      data: groups
    });
  } catch (error) {
    logger.error(`GET /host-groups error: ${error.message}`);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

router.post('/host-groups', async (req, res) => {
  try {
    const result = await goClient.createHostGroup(req.body);
    res.json({
      success: true,
      data: result
    });
  } catch (error) {
    logger.error(`POST /host-groups error: ${error.message}`);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

router.put('/host-groups/:id', async (req, res) => {
  try {
    const result = await goClient.updateHostGroup(req.params.id, req.body);
    res.json({
      success: true,
      data: result
    });
  } catch (error) {
    logger.error(`PUT /host-groups/${req.params.id} error: ${error.message}`);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

router.delete('/host-groups/:id', async (req, res) => {
  try {
    const result = await goClient.deleteHostGroup(req.params.id);
    res.json({
      success: true,
      data: result
    });
  } catch (error) {
    logger.error(`DELETE /host-groups/${req.params.id} error: ${error.message}`);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

router.get('/services', async (req, res) => {
  try {
    const services = await goClient.getServices();
    res.json({
      success: true,
      data: services
    });
  } catch (error) {
    logger.error(`GET /services error: ${error.message}`);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

router.post('/services', async (req, res) => {
  try {
    const result = await goClient.createService(req.body);
    res.json({
      success: true,
      data: result
    });
  } catch (error) {
    logger.error(`POST /services error: ${error.message}`);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

router.put('/services/:id', async (req, res) => {
  try {
    const result = await goClient.updateService(req.params.id, req.body);
    res.json({
      success: true,
      data: result
    });
  } catch (error) {
    logger.error(`PUT /services/${req.params.id} error: ${error.message}`);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

router.delete('/services/:id', async (req, res) => {
  try {
    const result = await goClient.deleteService(req.params.id);
    res.json({
      success: true,
      data: result
    });
  } catch (error) {
    logger.error(`DELETE /services/${req.params.id} error: ${error.message}`);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

module.exports = router;
