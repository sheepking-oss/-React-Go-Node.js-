package server

import (
	"context"
	"fmt"
	"log"
	"monitor-backend-go/config"
	"monitor-backend-go/internal/alert"
	"monitor-backend-go/internal/collector"
	"monitor-backend-go/internal/models"
	"monitor-backend-go/internal/websocket"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
)

type Server struct {
	router         *gin.Engine
	httpServer     *http.Server
	collector      *collector.MetricsCollector
	alertManager   *alert.AlertManager
	wsManager      *websocket.Manager
	hostGroups     map[string]*models.HostGroup
	services       map[string]*models.ServiceInfo
}

func NewServer(metricsCollector *collector.MetricsCollector) *Server {
	if config.AppConfig.Server.Mode == "release" {
		gin.SetMode(gin.ReleaseMode)
	}

	router := gin.New()
	router.Use(gin.Logger())
	router.Use(gin.Recovery())

	s := &Server{
		router:       router,
		collector:    metricsCollector,
		alertManager: alert.NewAlertManager(),
		wsManager:    websocket.NewManager(),
		hostGroups:   make(map[string]*models.HostGroup),
		services:     make(map[string]*models.ServiceInfo),
	}

	s.initDefaultGroups()
	s.setupRoutes()
	s.alertManager.Start()
	s.wsManager.Start()

	return s
}

func (s *Server) initDefaultGroups() {
	defaultGroup := &models.HostGroup{
		ID:          "default",
		Name:        "默认分组",
		Description: "默认主机分组",
		HostIDs:     []string{},
		Tags:        make(map[string]string),
		CreatedAt:   time.Now(),
		UpdatedAt:   time.Now(),
	}
	s.hostGroups["default"] = defaultGroup
}

func (s *Server) setupRoutes() {
	api := s.router.Group("/api/v1")
	{
		api.GET("/health", s.healthCheck)
		api.GET("/hosts", s.getHosts)
		api.GET("/hosts/:id", s.getHost)
		api.PUT("/hosts/:id", s.updateHost)

		api.GET("/metrics", s.getMetrics)
		api.GET("/metrics/:host_id", s.getHostMetrics)
		api.GET("/metrics/:host_id/history", s.getMetricHistory)

		api.GET("/alerts", s.getAlerts)
		api.GET("/alerts/active", s.getActiveAlerts)
		api.POST("/alerts/:id/acknowledge", s.acknowledgeAlert)

		api.GET("/alert-rules", s.getAlertRules)
		api.POST("/alert-rules", s.createAlertRule)
		api.PUT("/alert-rules/:id", s.updateAlertRule)
		api.DELETE("/alert-rules/:id", s.deleteAlertRule)

		api.GET("/host-groups", s.getHostGroups)
		api.POST("/host-groups", s.createHostGroup)
		api.GET("/host-groups/:id", s.getHostGroup)
		api.PUT("/host-groups/:id", s.updateHostGroup)
		api.DELETE("/host-groups/:id", s.deleteHostGroup)

		api.GET("/services", s.getServices)
		api.POST("/services", s.createService)
		api.GET("/services/:id", s.getService)
		api.PUT("/services/:id", s.updateService)
		api.DELETE("/services/:id", s.deleteService)
	}

	s.router.GET("/ws", func(c *gin.Context) {
		s.wsManager.ServeHTTP(c.Writer, c.Request)
	})

	s.router.Static("/static", "./static")
}

func (s *Server) Run() error {
	go s.processMetrics()

	port := config.AppConfig.Server.Port
	addr := fmt.Sprintf(":%d", port)

	s.httpServer = &http.Server{
		Addr:    addr,
		Handler: s.router,
	}

	log.Printf("Server starting on %s", addr)
	return s.httpServer.ListenAndServe()
}

func (s *Server) Shutdown() {
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	if s.httpServer != nil {
		s.httpServer.Shutdown(ctx)
	}
	s.alertManager.Stop()
}

func (s *Server) processMetrics() {
	for {
		select {
		case metrics := <-s.collector.GetMetricsChan():
			hostInfo := s.collector.GetHostInfo()

			s.alertManager.ProcessMetrics(metrics, hostInfo)

			status := s.alertManager.GetHostStatus(metrics.HostID)
			s.collector.UpdateHostStatus(status)

			metricMsg := models.WebSocketMessage{
				Type:    models.MessageTypeMetricUpdate,
				Payload: metrics,
			}
			s.wsManager.Broadcast(metricMsg)

			if hostInfo.Status != status {
				statusMsg := models.WebSocketMessage{
					Type:    models.MessageTypeHostStatus,
					Payload: map[string]interface{}{
						"host_id": metrics.HostID,
						"status":  status,
					},
				}
				s.wsManager.Broadcast(statusMsg)
			}

		case event := <-s.alertManager.GetAlertChan():
			s.handleAlertEvent(event)
		}
	}
}

func (s *Server) handleAlertEvent(event models.AlertEvent) {
	log.Printf("Alert Event: %s - %s/%s (Type: %s)",
		event.EventType, event.Type, event.Level, event.AlertID)

	switch event.EventType {
	case models.AlertEventFire, models.AlertEventOngoing:
		alertMsg := models.WebSocketMessage{
			Type:    models.MessageTypeAlert,
			Payload: event.Alert,
		}
		s.wsManager.Broadcast(alertMsg)

	case models.AlertEventResolve:
		alertMsg := models.WebSocketMessage{
			Type:    models.MessageTypeAlertResolve,
			Payload: event.Alert,
		}
		s.wsManager.Broadcast(alertMsg)

	case models.AlertEventUpdate:
		alertMsg := models.WebSocketMessage{
			Type:    models.MessageTypeAlert,
			Payload: event.Alert,
		}
		s.wsManager.Broadcast(alertMsg)

	case models.AlertEventSuppress:
		log.Printf("Alert suppressed: %s by %s", event.AlertID, event.Alert.SuppressedBy)

	case models.AlertEventCreate:
		log.Printf("Alert created: %s", event.AlertID)
	}
}

func (s *Server) healthCheck(c *gin.Context) {
	c.JSON(http.StatusOK, gin.H{
		"status":    "ok",
		"timestamp": time.Now().Unix(),
		"clients":   s.wsManager.GetClientCount(),
	})
}

func (s *Server) getHosts(c *gin.Context) {
	group := c.Query("group")
	service := c.Query("service")
	status := c.Query("status")

	hosts := s.collector.GetAllHosts()

	filtered := make([]models.HostInfo, 0)
	for _, h := range hosts {
		if group != "" && h.Group != group {
			continue
		}
		if service != "" {
			hasService := false
			for _, svc := range h.Services {
				if svc == service {
					hasService = true
					break
				}
			}
			if !hasService {
				continue
			}
		}
		if status != "" && string(h.Status) != status {
			continue
		}
		filtered = append(filtered, h)
	}

	c.JSON(http.StatusOK, gin.H{
		"data": filtered,
	})
}

func (s *Server) getHost(c *gin.Context) {
	id := c.Param("id")
	hosts := s.collector.GetAllHosts()

	for _, h := range hosts {
		if h.ID == id {
			c.JSON(http.StatusOK, gin.H{
				"data": h,
			})
			return
		}
	}

	c.JSON(http.StatusNotFound, gin.H{
		"error": "Host not found",
	})
}

func (s *Server) updateHost(c *gin.Context) {
	id := c.Param("id")
	var req models.HostInfo

	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{
			"error": err.Error(),
		})
		return
	}

	req.ID = id
	s.collector.UpdateHostInfo(&req)

	c.JSON(http.StatusOK, gin.H{
		"message": "Host updated",
		"data":    req,
	})
}

func (s *Server) getMetrics(c *gin.Context) {
	hosts := s.collector.GetAllHosts()
	metricsMap := make(map[string]models.MetricData)

	for _, h := range hosts {
		history := s.collector.GetMetricHistory(h.ID, 1)
		if len(history) > 0 {
			metricsMap[h.ID] = history[len(history)-1]
		}
	}

	c.JSON(http.StatusOK, gin.H{
		"data": metricsMap,
	})
}

func (s *Server) getHostMetrics(c *gin.Context) {
	hostID := c.Param("host_id")
	limitStr := c.DefaultQuery("limit", "10")
	limit, _ := strconv.Atoi(limitStr)

	history := s.collector.GetMetricHistory(hostID, limit)

	c.JSON(http.StatusOK, gin.H{
		"data": history,
	})
}

func (s *Server) getMetricHistory(c *gin.Context) {
	hostID := c.Param("host_id")
	metricType := c.Query("type")
	startStr := c.Query("start")
	endStr := c.Query("end")

	var startTime, endTime time.Time
	var err error

	if startStr != "" {
		startTime, err = time.Parse(time.RFC3339, startStr)
		if err != nil {
			startTime = time.Now().Add(-24 * time.Hour)
		}
	} else {
		startTime = time.Now().Add(-24 * time.Hour)
	}

	if endStr != "" {
		endTime, err = time.Parse(time.RFC3339, endStr)
		if err != nil {
			endTime = time.Now()
		}
	} else {
		endTime = time.Now()
	}

	metrics := s.collector.GetMetricHistoryByTime(hostID, startTime, endTime)

	dataPoints := make([]models.DataPoint, 0)
	for _, m := range metrics {
		var value float64
		switch metricType {
		case "cpu":
			value = m.CPU.TotalPercent
		case "memory":
			value = m.Memory.UsedPercent
		case "disk":
			if len(m.Disk) > 0 {
				value = m.Disk[0].UsedPercent
			}
		}
		dataPoints = append(dataPoints, models.DataPoint{
			Timestamp: m.Timestamp,
			Value:     value,
		})
	}

	result := models.MetricHistoryResult{
		HostID:     hostID,
		MetricType: metricType,
		DataPoints: dataPoints,
	}

	c.JSON(http.StatusOK, gin.H{
		"data": result,
	})
}

func (s *Server) getAlerts(c *gin.Context) {
	alerts := s.alertManager.GetAllAlerts()
	c.JSON(http.StatusOK, gin.H{
		"data": alerts,
	})
}

func (s *Server) getActiveAlerts(c *gin.Context) {
	alerts := s.alertManager.GetActiveAlerts()
	c.JSON(http.StatusOK, gin.H{
		"data": alerts,
	})
}

func (s *Server) acknowledgeAlert(c *gin.Context) {
	alertID := c.Param("id")
	var req struct {
		User string `json:"user"`
	}

	if err := c.ShouldBindJSON(&req); err != nil {
		req.User = "anonymous"
	}

	if s.alertManager.AcknowledgeAlert(alertID, req.User) {
		c.JSON(http.StatusOK, gin.H{
			"message": "Alert acknowledged",
		})
	} else {
		c.JSON(http.StatusNotFound, gin.H{
			"error": "Alert not found",
		})
	}
}

func (s *Server) getAlertRules(c *gin.Context) {
	rules := s.alertManager.GetRules()
	c.JSON(http.StatusOK, gin.H{
		"data": rules,
	})
}

func (s *Server) createAlertRule(c *gin.Context) {
	var rule models.AlertRule
	if err := c.ShouldBindJSON(&rule); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{
			"error": err.Error(),
		})
		return
	}

	rule.ID = "rule-" + strconv.FormatInt(time.Now().Unix(), 10)
	rule.CreatedAt = time.Now()
	rule.UpdatedAt = time.Now()

	s.alertManager.AddRule(&rule)

	c.JSON(http.StatusCreated, gin.H{
		"message": "Rule created",
		"data":    rule,
	})
}

func (s *Server) updateAlertRule(c *gin.Context) {
	id := c.Param("id")
	var rule models.AlertRule

	if err := c.ShouldBindJSON(&rule); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{
			"error": err.Error(),
		})
		return
	}

	rule.ID = id
	rule.UpdatedAt = time.Now()

	if s.alertManager.UpdateRule(id, &rule) {
		c.JSON(http.StatusOK, gin.H{
			"message": "Rule updated",
			"data":    rule,
		})
	} else {
		c.JSON(http.StatusNotFound, gin.H{
			"error": "Rule not found",
		})
	}
}

func (s *Server) deleteAlertRule(c *gin.Context) {
	id := c.Param("id")

	if s.alertManager.DeleteRule(id) {
		c.JSON(http.StatusOK, gin.H{
			"message": "Rule deleted",
		})
	} else {
		c.JSON(http.StatusNotFound, gin.H{
			"error": "Rule not found",
		})
	}
}

func (s *Server) getHostGroups(c *gin.Context) {
	groups := make([]models.HostGroup, 0, len(s.hostGroups))
	for _, g := range s.hostGroups {
		groups = append(groups, *g)
	}
	c.JSON(http.StatusOK, gin.H{
		"data": groups,
	})
}

func (s *Server) createHostGroup(c *gin.Context) {
	var group models.HostGroup
	if err := c.ShouldBindJSON(&group); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{
			"error": err.Error(),
		})
		return
	}

	group.ID = "group-" + strconv.FormatInt(time.Now().Unix(), 10)
	group.CreatedAt = time.Now()
	group.UpdatedAt = time.Now()
	if group.Tags == nil {
		group.Tags = make(map[string]string)
	}
	if group.HostIDs == nil {
		group.HostIDs = []string{}
	}

	s.hostGroups[group.ID] = &group

	c.JSON(http.StatusCreated, gin.H{
		"message": "Group created",
		"data":    group,
	})
}

func (s *Server) getHostGroup(c *gin.Context) {
	id := c.Param("id")
	if group, exists := s.hostGroups[id]; exists {
		c.JSON(http.StatusOK, gin.H{
			"data": group,
		})
	} else {
		c.JSON(http.StatusNotFound, gin.H{
			"error": "Group not found",
		})
	}
}

func (s *Server) updateHostGroup(c *gin.Context) {
	id := c.Param("id")
	var group models.HostGroup

	if err := c.ShouldBindJSON(&group); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{
			"error": err.Error(),
		})
		return
	}

	if existing, exists := s.hostGroups[id]; exists {
		group.ID = id
		group.CreatedAt = existing.CreatedAt
		group.UpdatedAt = time.Now()
		s.hostGroups[id] = &group

		c.JSON(http.StatusOK, gin.H{
			"message": "Group updated",
			"data":    group,
		})
	} else {
		c.JSON(http.StatusNotFound, gin.H{
			"error": "Group not found",
		})
	}
}

func (s *Server) deleteHostGroup(c *gin.Context) {
	id := c.Param("id")
	if id == "default" {
		c.JSON(http.StatusBadRequest, gin.H{
			"error": "Cannot delete default group",
		})
		return
	}

	if _, exists := s.hostGroups[id]; exists {
		delete(s.hostGroups, id)
		c.JSON(http.StatusOK, gin.H{
			"message": "Group deleted",
		})
	} else {
		c.JSON(http.StatusNotFound, gin.H{
			"error": "Group not found",
		})
	}
}

func (s *Server) getServices(c *gin.Context) {
	serviceList := make([]models.ServiceInfo, 0, len(s.services))
	for _, svc := range s.services {
		serviceList = append(serviceList, *svc)
	}
	c.JSON(http.StatusOK, gin.H{
		"data": serviceList,
	})
}

func (s *Server) createService(c *gin.Context) {
	var svc models.ServiceInfo
	if err := c.ShouldBindJSON(&svc); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{
			"error": err.Error(),
		})
		return
	}

	svc.ID = "service-" + strconv.FormatInt(time.Now().Unix(), 10)
	svc.Status = models.ServiceStatusUnknown
	if svc.Tags == nil {
		svc.Tags = make(map[string]string)
	}
	if svc.HostIDs == nil {
		svc.HostIDs = []string{}
	}

	s.services[svc.ID] = &svc

	c.JSON(http.StatusCreated, gin.H{
		"message": "Service created",
		"data":    svc,
	})
}

func (s *Server) getService(c *gin.Context) {
	id := c.Param("id")
	if svc, exists := s.services[id]; exists {
		c.JSON(http.StatusOK, gin.H{
			"data": svc,
		})
	} else {
		c.JSON(http.StatusNotFound, gin.H{
			"error": "Service not found",
		})
	}
}

func (s *Server) updateService(c *gin.Context) {
	id := c.Param("id")
	var svc models.ServiceInfo

	if err := c.ShouldBindJSON(&svc); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{
			"error": err.Error(),
		})
		return
	}

	if existing, exists := s.services[id]; exists {
		svc.ID = id
		svc.Status = existing.Status
		s.services[id] = &svc

		c.JSON(http.StatusOK, gin.H{
			"message": "Service updated",
			"data":    svc,
		})
	} else {
		c.JSON(http.StatusNotFound, gin.H{
			"error": "Service not found",
		})
	}
}

func (s *Server) deleteService(c *gin.Context) {
	id := c.Param("id")

	if _, exists := s.services[id]; exists {
		delete(s.services, id)
		c.JSON(http.StatusOK, gin.H{
			"message": "Service deleted",
		})
	} else {
		c.JSON(http.StatusNotFound, gin.H{
			"error": "Service not found",
		})
	}
}
