package models

import (
	"time"
)

type HostInfo struct {
	ID         string            `json:"id"`
	Hostname   string            `json:"hostname"`
	IP         string            `json:"ip"`
	OS         string            `json:"os"`
	Arch       string            `json:"arch"`
	Group      string            `json:"group"`
	Services   []string          `json:"services"`
	Status     HostStatus        `json:"status"`
	LastUpdate time.Time         `json:"last_update"`
	Tags       map[string]string `json:"tags,omitempty"`
}

type HostStatus string

const (
	HostStatusHealthy   HostStatus = "healthy"
	HostStatusWarning   HostStatus = "warning"
	HostStatusCritical  HostStatus = "critical"
	HostStatusUnknown   HostStatus = "unknown"
)

type MetricData struct {
	HostID     string            `json:"host_id"`
	Timestamp  time.Time         `json:"timestamp"`
	CPU        CPUMetric         `json:"cpu"`
	Memory     MemoryMetric      `json:"memory"`
	Disk       []DiskMetric      `json:"disk"`
	Network    NetworkMetric     `json:"network"`
	Processes  []ProcessInfo     `json:"processes,omitempty"`
	Custom     map[string]float64 `json:"custom,omitempty"`
}

type CPUMetric struct {
	TotalPercent  float64   `json:"total_percent"`
	PerCPUPercent []float64 `json:"per_cpu_percent,omitempty"`
	LoadAverage   float64   `json:"load_average,omitempty"`
}

type MemoryMetric struct {
	Total       uint64  `json:"total"`
	Used        uint64  `json:"used"`
	Free        uint64  `json:"free"`
	UsedPercent float64 `json:"used_percent"`
	SwapTotal   uint64  `json:"swap_total,omitempty"`
	SwapUsed    uint64  `json:"swap_used,omitempty"`
}

type DiskMetric struct {
	MountPoint  string  `json:"mount_point"`
	Total       uint64  `json:"total"`
	Used        uint64  `json:"used"`
	Free        uint64  `json:"free"`
	UsedPercent float64 `json:"used_percent"`
	FsType      string  `json:"fs_type,omitempty"`
}

type NetworkMetric struct {
	BytesSent   uint64 `json:"bytes_sent"`
	BytesRecv   uint64 `json:"bytes_recv"`
	PacketsSent uint64 `json:"packets_sent"`
	PacketsRecv uint64 `json:"packets_recv"`
}

type ProcessInfo struct {
	PID     int32   `json:"pid"`
	Name    string  `json:"name"`
	CPU     float64 `json:"cpu"`
	Memory  float64 `json:"memory"`
	Status  string  `json:"status"`
	Created time.Time `json:"created,omitempty"`
}

type AlertStatus string

const (
	AlertStatusPending    AlertStatus = "pending"
	AlertStatusFiring     AlertStatus = "firing"
	AlertStatusOngoing    AlertStatus = "ongoing"
	AlertStatusResolved   AlertStatus = "resolved"
	AlertStatusSuppressed AlertStatus = "suppressed"
)

type Alert struct {
	ID              string            `json:"id"`
	HostID          string            `json:"host_id"`
	Hostname        string            `json:"hostname"`
	Type            AlertType         `json:"type"`
	Level           AlertLevel        `json:"level"`
	Status          AlertStatus       `json:"status"`
	Message         string            `json:"message"`
	Value           float64           `json:"value"`
	PeakValue       float64           `json:"peak_value"`
	AvgValue        float64           `json:"avg_value"`
	Threshold       float64           `json:"threshold"`
	RuleID          string            `json:"rule_id"`
	CreatedAt       time.Time         `json:"created_at"`
	FiredAt         *time.Time        `json:"fired_at,omitempty"`
	OngoingAt       *time.Time        `json:"ongoing_at,omitempty"`
	ResolvedAt      *time.Time        `json:"resolved_at,omitempty"`
	LastUpdateAt    time.Time         `json:"last_update_at"`
	Duration        time.Duration     `json:"duration,omitempty"`
	Count           int               `json:"count"`
	ConsecutiveHits int               `json:"consecutive_hits"`
	SuppressedBy    string            `json:"suppressed_by,omitempty"`
	Acknowledged    bool              `json:"acknowledged"`
	AcknowledgedBy  string            `json:"acknowledged_by,omitempty"`
	AcknowledgedAt  *time.Time        `json:"acknowledged_at,omitempty"`
	Tags            map[string]string `json:"tags,omitempty"`
	History         []AlertSnapshot   `json:"history,omitempty"`
}

type AlertSnapshot struct {
	Timestamp time.Time `json:"timestamp"`
	Value     float64   `json:"value"`
	Status    AlertStatus `json:"status"`
}

type AlertEvent struct {
	AlertID   string        `json:"alert_id"`
	HostID    string        `json:"host_id"`
	Type      AlertType     `json:"type"`
	Level     AlertLevel    `json:"level"`
	EventType AlertEventType `json:"event_type"`
	Timestamp time.Time     `json:"timestamp"`
	Alert     *Alert        `json:"alert,omitempty"`
}

type AlertEventType string

const (
	AlertEventCreate   AlertEventType = "create"
	AlertEventFire     AlertEventType = "fire"
	AlertEventOngoing  AlertEventType = "ongoing"
	AlertEventUpdate   AlertEventType = "update"
	AlertEventSuppress AlertEventType = "suppress"
	AlertEventResolve  AlertEventType = "resolve"
)

type SuppressionRule struct {
	ID           string       `json:"id"`
	Name         string       `json:"name"`
	SourceType   AlertType    `json:"source_type"`
	SourceLevel  AlertLevel   `json:"source_level"`
	TargetType   AlertType    `json:"target_type"`
	TargetLevel  AlertLevel   `json:"target_level"`
	SameMetric   bool         `json:"same_metric"`
	SameHost     bool         `json:"same_host"`
	Enabled      bool         `json:"enabled"`
	Description  string       `json:"description,omitempty"`
}

type AlertType string

const (
	AlertTypeCPU        AlertType = "cpu"
	AlertTypeMemory     AlertType = "memory"
	AlertTypeDisk       AlertType = "disk"
	AlertTypeNetwork    AlertType = "network"
	AlertTypeProcess    AlertType = "process"
	AlertTypeCustom     AlertType = "custom"
)

type AlertLevel string

const (
	AlertLevelInfo     AlertLevel = "info"
	AlertLevelWarning  AlertLevel = "warning"
	AlertLevelCritical AlertLevel = "critical"
)

type AlertRule struct {
	ID               string             `json:"id"`
	Name             string             `json:"name"`
	Type             AlertType          `json:"type"`
	Level            AlertLevel         `json:"level"`
	Threshold        float64            `json:"threshold"`
	Duration         time.Duration      `json:"duration"`
	Enabled          bool               `json:"enabled"`
	Expression       string             `json:"expression,omitempty"`
	Description      string             `json:"description,omitempty"`
	SuppressLower    bool               `json:"suppress_lower"`
	AutoAcknowledge  bool               `json:"auto_acknowledge"`
	NotificationType string             `json:"notification_type,omitempty"`
	Labels           map[string]string  `json:"labels,omitempty"`
	Annotations      map[string]string  `json:"annotations,omitempty"`
}

type WebSocketMessage struct {
	Type    MessageType `json:"type"`
	Payload interface{} `json:"payload"`
}

type MessageType string

const (
	MessageTypeMetricUpdate MessageType = "metric_update"
	MessageTypeAlert        MessageType = "alert"
	MessageTypeAlertResolve MessageType = "alert_resolve"
	MessageTypeHostStatus   MessageType = "host_status"
	MessageTypePing         MessageType = "ping"
	MessageTypePong         MessageType = "pong"
	MessageTypeSubscribe    MessageType = "subscribe"
	MessageTypeUnsubscribe  MessageType = "unsubscribe"
)

type MetricHistoryQuery struct {
	HostID     string    `json:"host_id"`
	MetricType string    `json:"metric_type"`
	StartTime  time.Time `json:"start_time"`
	EndTime    time.Time `json:"end_time"`
	Interval   int       `json:"interval"` // 秒
}

type MetricHistoryResult struct {
	HostID     string        `json:"host_id"`
	MetricType string        `json:"metric_type"`
	DataPoints []DataPoint   `json:"data_points"`
}

type DataPoint struct {
	Timestamp time.Time `json:"timestamp"`
	Value     float64   `json:"value"`
}

type HostGroup struct {
	ID          string            `json:"id"`
	Name        string            `json:"name"`
	Description string            `json:"description"`
	HostIDs     []string          `json:"host_ids"`
	Tags        map[string]string `json:"tags,omitempty"`
	CreatedAt   time.Time         `json:"created_at"`
	UpdatedAt   time.Time         `json:"updated_at"`
}

type ServiceInfo struct {
	ID          string            `json:"id"`
	Name        string            `json:"name"`
	Description string            `json:"description"`
	HostIDs     []string          `json:"host_ids"`
	Status      ServiceStatus     `json:"status"`
	Tags        map[string]string `json:"tags,omitempty"`
}

type ServiceStatus string

const (
	ServiceStatusHealthy  ServiceStatus = "healthy"
	ServiceStatusWarning  ServiceStatus = "warning"
	ServiceStatusCritical ServiceStatus = "critical"
	ServiceStatusUnknown  ServiceStatus = "unknown"
)
