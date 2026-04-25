package alert

import (
	"log"
	"monitor-backend-go/config"
	"monitor-backend-go/internal/models"
	"sync"
	"time"
)

type AlertManager struct {
	alerts        map[string]*models.Alert
	alertRules    map[string]*models.AlertRule
	alertChan     chan models.Alert
	stopChan      chan struct{}
	wg            sync.WaitGroup
	mu            sync.RWMutex
	hostStatuses  map[string]models.HostStatus
}

func NewAlertManager() *AlertManager {
	am := &AlertManager{
		alerts:       make(map[string]*models.Alert),
		alertRules:   make(map[string]*models.AlertRule),
		alertChan:    make(chan models.Alert, 100),
		stopChan:     make(chan struct{}),
		hostStatuses: make(map[string]models.HostStatus),
	}
	am.initDefaultRules()
	return am
}

func (am *AlertManager) initDefaultRules() {
	defaultRules := []*models.AlertRule{
		{
			ID:         "cpu-high",
			Name:       "CPU使用率过高",
			Type:       models.AlertTypeCPU,
			Level:      models.AlertLevelWarning,
			Threshold:  config.AppConfig.Alerts.CPUThreshold,
			Duration:   30 * time.Second,
			Enabled:    true,
			Expression: "cpu > threshold",
			Description: "当CPU使用率持续超过阈值时触发告警",
		},
		{
			ID:         "cpu-critical",
			Name:       "CPU使用率严重过高",
			Type:       models.AlertTypeCPU,
			Level:      models.AlertLevelCritical,
			Threshold:  95.0,
			Duration:   10 * time.Second,
			Enabled:    true,
			Expression: "cpu > threshold",
			Description: "当CPU使用率严重过高时触发紧急告警",
		},
		{
			ID:         "memory-high",
			Name:       "内存使用率过高",
			Type:       models.AlertTypeMemory,
			Level:      models.AlertLevelWarning,
			Threshold:  config.AppConfig.Alerts.MemoryThreshold,
			Duration:   30 * time.Second,
			Enabled:    true,
			Expression: "memory > threshold",
			Description: "当内存使用率持续超过阈值时触发告警",
		},
		{
			ID:         "memory-critical",
			Name:       "内存使用率严重过高",
			Type:       models.AlertTypeMemory,
			Level:      models.AlertLevelCritical,
			Threshold:  95.0,
			Duration:   10 * time.Second,
			Enabled:    true,
			Expression: "memory > threshold",
			Description: "当内存使用率严重过高时触发紧急告警",
		},
		{
			ID:         "disk-high",
			Name:       "磁盘使用率过高",
			Type:       models.AlertTypeDisk,
			Level:      models.AlertLevelWarning,
			Threshold:  config.AppConfig.Alerts.DiskThreshold,
			Duration:   60 * time.Second,
			Enabled:    true,
			Expression: "disk > threshold",
			Description: "当磁盘使用率持续超过阈值时触发告警",
		},
		{
			ID:         "disk-critical",
			Name:       "磁盘使用率严重过高",
			Type:       models.AlertTypeDisk,
			Level:      models.AlertLevelCritical,
			Threshold:  98.0,
			Duration:   30 * time.Second,
			Enabled:    true,
			Expression: "disk > threshold",
			Description: "当磁盘使用率严重过高时触发紧急告警",
		},
	}

	for _, rule := range defaultRules {
		am.alertRules[rule.ID] = rule
	}
}

func (am *AlertManager) Start() {
	am.wg.Add(1)
	go am.checkLoop()
	log.Println("Alert manager started")
}

func (am *AlertManager) Stop() {
	close(am.stopChan)
	am.wg.Wait()
	log.Println("Alert manager stopped")
}

func (am *AlertManager) checkLoop() {
	defer am.wg.Done()

	interval := time.Duration(config.AppConfig.Alerts.CheckInterval) * time.Second
	ticker := time.NewTicker(interval)
	defer ticker.Stop()

	for {
		select {
		case <-ticker.C:
			am.checkResolvedAlerts()
		case <-am.stopChan:
			return
		}
	}
}

func (am *AlertManager) ProcessMetrics(metrics models.MetricData, hostInfo *models.HostInfo) {
	am.mu.Lock()
	defer am.mu.Unlock()

	hostID := metrics.HostID
	hostname := hostInfo.Hostname

	hasCritical := false
	hasWarning := false

	for _, rule := range am.alertRules {
		if !rule.Enabled {
			continue
		}

		var currentValue float64
		var shouldAlert bool
		var message string

		switch rule.Type {
		case models.AlertTypeCPU:
			currentValue = metrics.CPU.TotalPercent
			shouldAlert = currentValue > rule.Threshold
			message = "CPU使用率过高"
		case models.AlertTypeMemory:
			currentValue = metrics.Memory.UsedPercent
			shouldAlert = currentValue > rule.Threshold
			message = "内存使用率过高"
		case models.AlertTypeDisk:
			for _, d := range metrics.Disk {
				currentValue = d.UsedPercent
				if currentValue > rule.Threshold {
					shouldAlert = true
					message = "磁盘使用率过高: " + d.MountPoint
					break
				}
			}
		}

		alertKey := hostID + "-" + string(rule.Type) + "-" + rule.ID

		if shouldAlert {
			if rule.Level == models.AlertLevelCritical {
				hasCritical = true
			} else if rule.Level == models.AlertLevelWarning {
				hasWarning = true
			}

			if existing, exists := am.alerts[alertKey]; exists {
				if existing.Status == models.AlertStatusActive {
					continue
				}
			}

			alert := &models.Alert{
				ID:          generateAlertID(),
				HostID:      hostID,
				Hostname:    hostname,
				Type:        rule.Type,
				Level:       rule.Level,
				Status:      models.AlertStatusActive,
				Message:     message,
				Value:       currentValue,
				Threshold:   rule.Threshold,
				CreatedAt:   time.Now(),
				Acknowledged: false,
				Tags:        make(map[string]string),
			}
			alert.Tags["rule_id"] = rule.ID
			alert.Tags["rule_name"] = rule.Name

			am.alerts[alertKey] = alert
			log.Printf("New alert: %s - %s (value: %.2f, threshold: %.2f)",
				alert.Type, alert.Message, alert.Value, alert.Threshold)

			select {
			case am.alertChan <- *alert:
			default:
				log.Println("Alert channel full, dropping alert")
			}
		}
	}

	if hasCritical {
		am.hostStatuses[hostID] = models.HostStatusCritical
	} else if hasWarning {
		am.hostStatuses[hostID] = models.HostStatusWarning
	} else {
		am.hostStatuses[hostID] = models.HostStatusHealthy
	}
}

func (am *AlertManager) checkResolvedAlerts() {
	am.mu.Lock()
	defer am.mu.Unlock()

	for key, alert := range am.alerts {
		if alert.Status != models.AlertStatusActive {
			continue
		}

		if alert.Acknowledged {
			continue
		}

		delete(am.alerts, key)
		resolvedAt := time.Now()
		alert.Status = models.AlertStatusResolved
		alert.ResolvedAt = &resolvedAt
		alert.Duration = resolvedAt.Sub(alert.CreatedAt)

		log.Printf("Alert resolved: %s - %s (duration: %v)",
			alert.Type, alert.Message, alert.Duration)

		select {
		case am.alertChan <- *alert:
		default:
			log.Println("Alert channel full, dropping resolve alert")
		}
	}
}

func generateAlertID() string {
	return "alert-" + time.Now().Format("20060102150405")
}

func (am *AlertManager) GetAlertChan() <-chan models.Alert {
	return am.alertChan
}

func (am *AlertManager) GetActiveAlerts() []models.Alert {
	am.mu.RLock()
	defer am.mu.RUnlock()

	alerts := make([]models.Alert, 0)
	for _, alert := range am.alerts {
		if alert.Status == models.AlertStatusActive {
			alerts = append(alerts, *alert)
		}
	}
	return alerts
}

func (am *AlertManager) GetAllAlerts() []models.Alert {
	am.mu.RLock()
	defer am.mu.RUnlock()

	alerts := make([]models.Alert, 0, len(am.alerts))
	for _, alert := range am.alerts {
		alerts = append(alerts, *alert)
	}
	return alerts
}

func (am *AlertManager) AcknowledgeAlert(alertID, user string) bool {
	am.mu.Lock()
	defer am.mu.Unlock()

	for _, alert := range am.alerts {
		if alert.ID == alertID && alert.Status == models.AlertStatusActive {
			alert.Acknowledged = true
			alert.AcknowledgedBy = user
			return true
		}
	}
	return false
}

func (am *AlertManager) GetHostStatus(hostID string) models.HostStatus {
	am.mu.RLock()
	defer am.mu.RUnlock()

	if status, exists := am.hostStatuses[hostID]; exists {
		return status
	}
	return models.HostStatusUnknown
}

func (am *AlertManager) AddRule(rule *models.AlertRule) {
	am.mu.Lock()
	defer am.mu.Unlock()
	am.alertRules[rule.ID] = rule
}

func (am *AlertManager) UpdateRule(ruleID string, rule *models.AlertRule) bool {
	am.mu.Lock()
	defer am.mu.Unlock()

	if _, exists := am.alertRules[ruleID]; exists {
		am.alertRules[ruleID] = rule
		return true
	}
	return false
}

func (am *AlertManager) DeleteRule(ruleID string) bool {
	am.mu.Lock()
	defer am.mu.Unlock()

	if _, exists := am.alertRules[ruleID]; exists {
		delete(am.alertRules, ruleID)
		return true
	}
	return false
}

func (am *AlertManager) GetRules() []models.AlertRule {
	am.mu.RLock()
	defer am.mu.RUnlock()

	rules := make([]models.AlertRule, 0, len(am.alertRules))
	for _, rule := range am.alertRules {
		rules = append(rules, *rule)
	}
	return rules
}

func (am *AlertManager) GetRule(ruleID string) *models.AlertRule {
	am.mu.RLock()
	defer am.mu.RUnlock()

	if rule, exists := am.alertRules[ruleID]; exists {
		return rule
	}
	return nil
}
