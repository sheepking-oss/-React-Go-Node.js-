package alert

import (
	"log"
	"monitor-backend-go/config"
	"monitor-backend-go/internal/models"
	"sort"
	"sync"
	"time"
)

type AlertState string

const (
	StateNormal    AlertState = "normal"
	StatePending   AlertState = "pending"
	StateFiring    AlertState = "firing"
	StateOngoing   AlertState = "ongoing"
	StateResolving AlertState = "resolving"
)

type AlertKey struct {
	HostID string
	Type   models.AlertType
	Level  models.AlertLevel
}

type AlertContext struct {
	Alert          *models.Alert
	State          AlertState
	FirstHitAt     time.Time
	LastHitAt      time.Time
	LastMissAt     time.Time
	ConsecutiveHits int
	ConsecutiveMisses int
	Suppressed     bool
	SuppressedBy   string
	History        []AlertStateChange
	ValueHistory    []float64
}

type AlertStateChange struct {
	From      AlertState
	To        AlertState
	Timestamp time.Time
	Reason    string
}

type AlertManager struct {
	alerts        map[AlertKey]*AlertContext
	alertRules    map[string]*models.AlertRule
	suppressionRules []*models.SuppressionRule
	alertChan     chan models.AlertEvent
	stopChan      chan struct{}
	wg            sync.WaitGroup
	mu            sync.RWMutex
	hostStatuses  map[string]models.HostStatus
	notificationBuffer map[string][]models.AlertEvent
	lastNotificationTime time.Time
	lastMetricValues     map[AlertKey]float64
}

func NewAlertManager() *AlertManager {
	am := &AlertManager{
		alerts:              make(map[AlertKey]*AlertContext),
		alertRules:          make(map[string]*models.AlertRule),
		suppressionRules:    make([]*models.SuppressionRule, 0),
		alertChan:           make(chan models.AlertEvent, 100),
		stopChan:            make(chan struct{}),
		hostStatuses:        make(map[string]models.HostStatus),
		notificationBuffer:  make(map[string][]models.AlertEvent),
		lastMetricValues:    make(map[AlertKey]float64),
	}
	am.initDefaultRules()
	am.initDefaultSuppressionRules()
	return am
}

func (am *AlertManager) initDefaultRules() {
	defaultRules := []*models.AlertRule{
		{
			ID:           "cpu-high",
			Name:         "CPU使用率过高",
			Type:         models.AlertTypeCPU,
			Level:        models.AlertLevelWarning,
			Threshold:    config.AppConfig.Alerts.CPUThreshold,
			Duration:     30 * time.Second,
			Enabled:      true,
			Expression:   "cpu > threshold",
			Description:  "当CPU使用率持续超过阈值时触发告警",
			SuppressLower: true,
		},
		{
			ID:           "cpu-critical",
			Name:         "CPU使用率严重过高",
			Type:         models.AlertTypeCPU,
			Level:        models.AlertLevelCritical,
			Threshold:    95.0,
			Duration:     10 * time.Second,
			Enabled:      true,
			Expression:   "cpu > threshold",
			Description:  "当CPU使用率严重过高时触发紧急告警",
			SuppressLower: true,
		},
		{
			ID:           "memory-high",
			Name:         "内存使用率过高",
			Type:         models.AlertTypeMemory,
			Level:        models.AlertLevelWarning,
			Threshold:    config.AppConfig.Alerts.MemoryThreshold,
			Duration:     30 * time.Second,
			Enabled:      true,
			Expression:   "memory > threshold",
			Description:  "当内存使用率持续超过阈值时触发告警",
			SuppressLower: true,
		},
		{
			ID:           "memory-critical",
			Name:         "内存使用率严重过高",
			Type:         models.AlertTypeMemory,
			Level:        models.AlertLevelCritical,
			Threshold:    95.0,
			Duration:     10 * time.Second,
			Enabled:      true,
			Expression:   "memory > threshold",
			Description:  "当内存使用率严重过高时触发紧急告警",
			SuppressLower: true,
		},
		{
			ID:           "disk-high",
			Name:         "磁盘使用率过高",
			Type:         models.AlertTypeDisk,
			Level:        models.AlertLevelWarning,
			Threshold:    config.AppConfig.Alerts.DiskThreshold,
			Duration:     60 * time.Second,
			Enabled:      true,
			Expression:   "disk > threshold",
			Description:  "当磁盘使用率持续超过阈值时触发告警",
			SuppressLower: true,
		},
		{
			ID:           "disk-critical",
			Name:         "磁盘使用率严重过高",
			Type:         models.AlertTypeDisk,
			Level:        models.AlertLevelCritical,
			Threshold:    98.0,
			Duration:     30 * time.Second,
			Enabled:      true,
			Expression:   "disk > threshold",
			Description:  "当磁盘使用率严重过高时触发紧急告警",
			SuppressLower: true,
		},
	}

	for _, rule := range defaultRules {
		am.alertRules[rule.ID] = rule
	}
}

func (am *AlertManager) initDefaultSuppressionRules() {
	am.suppressionRules = []*models.SuppressionRule{
		{
			ID:          "cpu-critical-suppress-warning",
			Name:        "CPU紧急告警抑制警告",
			SourceType:  models.AlertTypeCPU,
			SourceLevel: models.AlertLevelCritical,
			TargetType:  models.AlertTypeCPU,
			TargetLevel: models.AlertLevelWarning,
			SameMetric:  true,
			SameHost:    true,
			Enabled:     true,
			Description: "当CPU紧急告警触发时，抑制同一主机的CPU警告告警",
		},
		{
			ID:          "memory-critical-suppress-warning",
			Name:        "内存紧急告警抑制警告",
			SourceType:  models.AlertTypeMemory,
			SourceLevel: models.AlertLevelCritical,
			TargetType:  models.AlertTypeMemory,
			TargetLevel: models.AlertLevelWarning,
			SameMetric:  true,
			SameHost:    true,
			Enabled:     true,
			Description: "当内存紧急告警触发时，抑制同一主机的内存警告告警",
		},
		{
			ID:          "disk-critical-suppress-warning",
			Name:        "磁盘紧急告警抑制警告",
			SourceType:  models.AlertTypeDisk,
			SourceLevel: models.AlertLevelCritical,
			TargetType:  models.AlertTypeDisk,
			TargetLevel: models.AlertLevelWarning,
			SameMetric:  true,
			SameHost:    true,
			Enabled:     true,
			Description: "当磁盘紧急告警触发时，抑制同一主机的磁盘警告告警",
		},
	}
}

func (am *AlertManager) Start() {
	am.wg.Add(1)
	go am.checkLoop()
	log.Println("Alert manager started with enhanced state machine")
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
			am.checkAlerts()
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

		alertKey := AlertKey{
			HostID: hostID,
			Type:   rule.Type,
			Level:  rule.Level,
		}

		am.lastMetricValues[alertKey] = currentValue

		ctx := am.alerts[alertKey]
		if ctx == nil {
			ctx = am.createAlertContext(alertKey, rule, hostID, hostname, message)
			am.alerts[alertKey] = ctx
		}

		ctx.Alert.Value = currentValue
		ctx.Alert.LastUpdateAt = time.Now()

		if shouldAlert {
			ctx.LastHitAt = time.Now()
			ctx.ConsecutiveHits++
			ctx.ConsecutiveMisses = 0

			if ctx.ValueHistory == nil {
				ctx.ValueHistory = make([]float64, 0)
			}
			ctx.ValueHistory = append(ctx.ValueHistory, currentValue)
			if len(ctx.ValueHistory) > 100 {
				ctx.ValueHistory = ctx.ValueHistory[len(ctx.ValueHistory)-100:]
			}

			if currentValue > ctx.Alert.PeakValue {
				ctx.Alert.PeakValue = currentValue
			}

			ctx.Alert.AvgValue = calculateAverage(ctx.ValueHistory)
			ctx.Alert.Count++
			ctx.Alert.ConsecutiveHits = ctx.ConsecutiveHits

			am.processAlertState(ctx, rule, shouldAlert)
		} else {
			ctx.LastMissAt = time.Now()
			ctx.ConsecutiveMisses++
			ctx.ConsecutiveHits = 0

			am.processAlertState(ctx, rule, shouldAlert)
		}

		if ctx.Alert.Status == models.AlertStatusFiring ||
		   ctx.Alert.Status == models.AlertStatusOngoing {
			if !ctx.Suppressed {
				if rule.Level == models.AlertLevelCritical {
					hasCritical = true
				} else if rule.Level == models.AlertLevelWarning {
					hasWarning = true
				}
			}
		}
	}

	am.applySuppressionRules(hostID)

	if hasCritical {
		am.hostStatuses[hostID] = models.HostStatusCritical
	} else if hasWarning {
		am.hostStatuses[hostID] = models.HostStatusWarning
	} else {
		am.hostStatuses[hostID] = models.HostStatusHealthy
	}
}

func (am *AlertManager) createAlertContext(
	alertKey AlertKey,
	rule *models.AlertRule,
	hostID, hostname, message string,
) *AlertContext {
	now := time.Now()
	alert := &models.Alert{
		ID:              generateAlertID(),
		HostID:          hostID,
		Hostname:        hostname,
		Type:            rule.Type,
		Level:           rule.Level,
		Status:          models.AlertStatusPending,
		Message:         message,
		Value:           0,
		PeakValue:       0,
		AvgValue:        0,
		Threshold:       rule.Threshold,
		RuleID:          rule.ID,
		CreatedAt:       now,
		LastUpdateAt:    now,
		Count:           0,
		ConsecutiveHits: 0,
		Acknowledged:    false,
		Tags:            make(map[string]string),
		History:         make([]models.AlertSnapshot, 0),
	}
	alert.Tags["rule_id"] = rule.ID
	alert.Tags["rule_name"] = rule.Name

	return &AlertContext{
		Alert:          alert,
		State:          StateNormal,
		FirstHitAt:     time.Time{},
		LastHitAt:      time.Time{},
		LastMissAt:     time.Time{},
		ConsecutiveHits: 0,
		ConsecutiveMisses: 0,
		Suppressed:     false,
		History:        make([]AlertStateChange, 0),
		ValueHistory:   make([]float64, 0),
	}
}

func (am *AlertManager) processAlertState(
	ctx *AlertContext,
	rule *models.AlertRule,
	shouldAlert bool,
) {
	now := time.Now()

	switch ctx.State {
	case StateNormal:
		if shouldAlert {
			ctx.State = StatePending
			ctx.FirstHitAt = now
			ctx.Alert.Status = models.AlertStatusPending
			am.addStateChange(ctx, StateNormal, StatePending, "First threshold breach detected")
			log.Printf("Alert PENDING: %s - %s (value: %.2f, threshold: %.2f)",
				ctx.Alert.Type, ctx.Alert.Message, ctx.Alert.Value, ctx.Alert.Threshold)
		}

	case StatePending:
		if shouldAlert {
			durationSinceFirstHit := now.Sub(ctx.FirstHitAt)
			if durationSinceFirstHit >= rule.Duration {
				ctx.State = StateFiring
				ctx.Alert.Status = models.AlertStatusFiring
				firedAt := now
				ctx.Alert.FiredAt = &firedAt
				am.addStateChange(ctx, StatePending, StateFiring, "Duration threshold reached")
				am.emitAlertEvent(ctx, models.AlertEventFire)
				log.Printf("Alert FIRING: %s - %s (value: %.2f, threshold: %.2f)",
					ctx.Alert.Type, ctx.Alert.Message, ctx.Alert.Value, ctx.Alert.Threshold)
			}
		} else {
			ctx.State = StateNormal
			ctx.Alert.Status = models.AlertStatusResolved
			am.addStateChange(ctx, StatePending, StateNormal, "Threshold returned to normal during pending phase")
		}

	case StateFiring:
		if shouldAlert {
			ctx.State = StateOngoing
			ctx.Alert.Status = models.AlertStatusOngoing
			ongoingAt := now
			ctx.Alert.OngoingAt = &ongoingAt
			am.addStateChange(ctx, StateFiring, StateOngoing, "Alert continues, moving to ongoing state")
			am.emitAlertEvent(ctx, models.AlertEventOngoing)
		} else {
			ctx.State = StateResolving
			am.addStateChange(ctx, StateFiring, StateResolving, "Threshold returned to normal, waiting for recovery confirmation")
		}

	case StateOngoing:
		if shouldAlert {
			am.updateAlertSnapshot(ctx)
			ctx.Alert.Duration = now.Sub(ctx.Alert.CreatedAt)
			if ctx.Alert.Count%10 == 0 {
				am.emitAlertEvent(ctx, models.AlertEventUpdate)
			}
		} else {
			ctx.State = StateResolving
			am.addStateChange(ctx, StateOngoing, StateResolving, "Threshold returned to normal, waiting for recovery confirmation")
		}

	case StateResolving:
		if shouldAlert {
			ctx.State = StateOngoing
			ctx.Alert.Status = models.AlertStatusOngoing
			am.addStateChange(ctx, StateResolving, StateOngoing, "Threshold breached again during resolution phase")
			am.emitAlertEvent(ctx, models.AlertEventFire)
		} else {
			recoveryDuration := now.Sub(ctx.LastMissAt)
			if recoveryDuration >= rule.Duration {
				ctx.State = StateNormal
				ctx.Alert.Status = models.AlertStatusResolved
				resolvedAt := now
				ctx.Alert.ResolvedAt = &resolvedAt
				ctx.Alert.Duration = resolvedAt.Sub(ctx.Alert.CreatedAt)
				am.addStateChange(ctx, StateResolving, StateNormal, "Recovery confirmed after sustained normal values")
				am.emitAlertEvent(ctx, models.AlertEventResolve)
				log.Printf("Alert RESOLVED: %s - %s (duration: %v)",
					ctx.Alert.Type, ctx.Alert.Message, ctx.Alert.Duration)
			}
		}
	}
}

func (am *AlertManager) applySuppressionRules(hostID string) {
	for hostKey, ctx := range am.alerts {
		if hostKey.HostID != hostID {
			continue
		}

		if ctx.State != StateFiring && ctx.State != StateOngoing {
			continue
		}

		for _, rule := range am.suppressionRules {
			if !rule.Enabled {
				continue
			}

			if rule.SameHost && hostKey.HostID != hostID {
				continue
			}
			if rule.SameMetric && hostKey.Type != rule.TargetType {
				continue
			}

			if hostKey.Level == rule.SourceLevel {
				targetKey := AlertKey{
					HostID: hostID,
					Type:   rule.TargetType,
					Level:  rule.TargetLevel,
				}

				if targetCtx, exists := am.alerts[targetKey]; exists {
					if targetCtx.State == StateFiring || targetCtx.State == StateOngoing {
						targetCtx.Suppressed = true
						targetCtx.SuppressedBy = hostKey.Level + "-" + string(hostKey.Type)
						targetCtx.Alert.Status = models.AlertStatusSuppressed
						targetCtx.Alert.SuppressedBy = ctx.Alert.ID
						am.emitSuppressEvent(targetCtx, ctx.Alert)
						log.Printf("Alert SUPPRESSED: %s (level:%s) suppressed by %s (level:%s)",
							targetKey.Type, targetKey.Level, hostKey.Type, hostKey.Level)
					}
				}
			}
		}

		if ctx.Suppressed {
			isStillSuppressed := false
			for _, rule := range am.suppressionRules {
				if !rule.Enabled {
					continue
				}
				if rule.SourceType == hostKey.Type && rule.SourceLevel == hostKey.Level {
					continue
				}

				sourceKey := AlertKey{
					HostID: hostID,
					Type:   rule.SourceType,
					Level:  rule.SourceLevel,
				}

				if sourceCtx, exists := am.alerts[sourceKey]; exists {
					if sourceCtx.State == StateFiring || sourceCtx.State == StateOngoing {
						isStillSuppressed = true
						break
					}
				}
			}

			if !isStillSuppressed {
				ctx.Suppressed = false
				ctx.SuppressedBy = ""
				ctx.Alert.Status = models.AlertStatusOngoing
				ctx.Alert.SuppressedBy = ""
				log.Printf("Alert UNSUPPRESSED: %s (level:%s)", hostKey.Type, hostKey.Level)
			}
		}
	}
}

func (am *AlertManager) checkAlerts() {
	am.mu.Lock()
	defer am.mu.Unlock()

	now := time.Now()

	for _, ctx := range am.alerts {
		if ctx.State == StateNormal ||
		   ctx.Alert.Status == models.AlertStatusResolved {
			continue
		}

		if ctx.Alert.Acknowledged {
			continue
		}

		if ctx.ValueHistory != nil && len(ctx.ValueHistory) > 0 {
			ctx.Alert.AvgValue = calculateAverage(ctx.ValueHistory)
		}

		ctx.Alert.Duration = now.Sub(ctx.Alert.CreatedAt)
		ctx.Alert.LastUpdateAt = now
	}
}

func (am *AlertManager) emitAlertEvent(ctx *AlertContext, eventType models.AlertEventType) {
	event := models.AlertEvent{
		AlertID:   ctx.Alert.ID,
		HostID:    ctx.Alert.HostID,
		Type:      ctx.Alert.Type,
		Level:     ctx.Alert.Level,
		EventType: eventType,
		Timestamp: time.Now(),
		Alert:     ctx.Alert,
	}

	select {
	case am.alertChan <- event:
	default:
		log.Println("Alert event channel full, dropping event")
	}
}

func (am *AlertManager) emitSuppressEvent(targetCtx *AlertContext, sourceAlert *models.Alert) {
	event := models.AlertEvent{
		AlertID:   targetCtx.Alert.ID,
		HostID:    targetCtx.Alert.HostID,
		Type:      targetCtx.Alert.Type,
		Level:     targetCtx.Alert.Level,
		EventType: models.AlertEventSuppress,
		Timestamp: time.Now(),
		Alert:     targetCtx.Alert,
	}

	select {
	case am.alertChan <- event:
	default:
		log.Println("Alert event channel full, dropping suppress event")
	}
}

func (am *AlertManager) addStateChange(ctx *AlertContext, from, to AlertState, reason string) {
	change := AlertStateChange{
		From:      from,
		To:        to,
		Timestamp: time.Now(),
		Reason:    reason,
	}
	ctx.History = append(ctx.History, change)

	if ctx.Alert.History == nil {
		ctx.Alert.History = make([]models.AlertSnapshot, 0)
	}
	ctx.Alert.History = append(ctx.Alert.History, models.AlertSnapshot{
		Timestamp: time.Now(),
		Value:     ctx.Alert.Value,
		Status:    ctx.Alert.Status,
	})

	if len(ctx.Alert.History) > 50 {
		ctx.Alert.History = ctx.Alert.History[len(ctx.Alert.History)-50:]
	}
}

func (am *AlertManager) updateAlertSnapshot(ctx *AlertContext) {
	if ctx.Alert.History == nil {
		ctx.Alert.History = make([]models.AlertSnapshot, 0)
	}

	ctx.Alert.History = append(ctx.Alert.History, models.AlertSnapshot{
		Timestamp: time.Now(),
		Value:     ctx.Alert.Value,
		Status:    ctx.Alert.Status,
	})

	if len(ctx.Alert.History) > 50 {
		ctx.Alert.History = ctx.Alert.History[len(ctx.Alert.History)-50:]
	}
}

func calculateAverage(values []float64) float64 {
	if len(values) == 0 {
		return 0
	}

	sum := 0.0
	for _, v := range values {
		sum += v
	}
	return sum / float64(len(values))
}

func generateAlertID() string {
	return "alert-" + time.Now().Format("20060102150405.000000000")
}

func (am *AlertManager) GetAlertChan() <-chan models.AlertEvent {
	return am.alertChan
}

func (am *AlertManager) GetActiveAlerts() []models.Alert {
	am.mu.RLock()
	defer am.mu.RUnlock()

	alerts := make([]models.Alert, 0)
	for _, ctx := range am.alerts {
		if ctx.Alert.Status == models.AlertStatusFiring ||
		   ctx.Alert.Status == models.AlertStatusOngoing {
			alerts = append(alerts, *ctx.Alert)
		}
	}

	sort.Slice(alerts, func(i, j int) bool {
		levelPriority := map[models.AlertLevel]int{
			models.AlertLevelCritical: 3,
			models.AlertLevelWarning:  2,
			models.AlertLevelInfo:     1,
		}
		if levelPriority[alerts[i].Level] != levelPriority[alerts[j].Level] {
			return levelPriority[alerts[i].Level] > levelPriority[alerts[j].Level]
		}
		return alerts[i].CreatedAt.After(alerts[j].CreatedAt)
	})

	return alerts
}

func (am *AlertManager) GetAllAlerts() []models.Alert {
	am.mu.RLock()
	defer am.mu.RUnlock()

	alerts := make([]models.Alert, 0, len(am.alerts))
	for _, ctx := range am.alerts {
		alerts = append(alerts, *ctx.Alert)
	}

	return alerts
}

func (am *AlertManager) AcknowledgeAlert(alertID, user string) bool {
	am.mu.Lock()
	defer am.mu.Unlock()

	for _, ctx := range am.alerts {
		if ctx.Alert.ID == alertID {
			ctx.Alert.Acknowledged = true
			ctx.Alert.AcknowledgedBy = user
			now := time.Now()
			ctx.Alert.AcknowledgedAt = &now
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

func (am *AlertManager) AddSuppressionRule(rule *models.SuppressionRule) {
	am.mu.Lock()
	defer am.mu.Unlock()
	am.suppressionRules = append(am.suppressionRules, rule)
}

func (am *AlertManager) GetSuppressionRules() []*models.SuppressionRule {
	am.mu.RLock()
	defer am.mu.RUnlock()
	return am.suppressionRules
}
