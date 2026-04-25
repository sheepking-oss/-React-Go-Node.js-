package collector

import (
	"log"
	"monitor-backend-go/config"
	"monitor-backend-go/internal/models"
	"os"
	"strings"
	"sync"
	"time"

	"github.com/shirou/gopsutil/v3/cpu"
	"github.com/shirou/gopsutil/v3/disk"
	"github.com/shirou/gopsutil/v3/host"
	"github.com/shirou/gopsutil/v3/mem"
	"github.com/shirou/gopsutil/v3/net"
	"github.com/shirou/gopsutil/v3/process"
)

type MetricsCollector struct {
	hostInfo     *models.HostInfo
	metricsChan  chan models.MetricData
	stopChan     chan struct{}
	wg           sync.WaitGroup
	mu           sync.RWMutex
	metricHistory map[string][]models.MetricData
	maxHistory    int
}

func NewMetricsCollector() *MetricsCollector {
	hostInfo := initHostInfo()
	return &MetricsCollector{
		hostInfo:     hostInfo,
		metricsChan:  make(chan models.MetricData, 100),
		stopChan:     make(chan struct{}),
		metricHistory: make(map[string][]models.MetricData),
		maxHistory:    1000,
	}
}

func initHostInfo() *models.HostInfo {
	hostname, _ := os.Hostname()
	info, _ := host.Info()

	var ip string
	interfaces, _ := net.Interfaces()
	for _, iface := range interfaces {
		if strings.HasPrefix(iface.Name, "lo") || iface.Flags&net.FlagUp == 0 {
			continue
		}
		for _, addr := range iface.Addrs {
			if addr.Addr != "" && !strings.HasPrefix(addr.Addr, "127.") && !strings.HasPrefix(addr.Addr, "::1") {
				ip = strings.Split(addr.Addr, "/")[0]
				break
			}
		}
		if ip != "" {
			break
		}
	}

	return &models.HostInfo{
		ID:         generateHostID(),
		Hostname:   hostname,
		IP:         ip,
		OS:         info.OS,
		Arch:       info.KernelArch,
		Group:      "default",
		Services:   []string{},
		Status:     models.HostStatusHealthy,
		LastUpdate: time.Now(),
		Tags:       make(map[string]string),
	}
}

func generateHostID() string {
	hostname, _ := os.Hostname()
	return "host-" + hostname + "-" + time.Now().Format("20060102")
}

func (mc *MetricsCollector) Start() {
	mc.wg.Add(1)
	go mc.collectLoop()
	log.Println("Metrics collector started")
}

func (mc *MetricsCollector) Stop() {
	close(mc.stopChan)
	mc.wg.Wait()
	log.Println("Metrics collector stopped")
}

func (mc *MetricsCollector) collectLoop() {
	defer mc.wg.Done()

	interval := time.Duration(config.AppConfig.Metrics.CollectInterval) * time.Second
	ticker := time.NewTicker(interval)
	defer ticker.Stop()

	for {
		select {
		case <-ticker.C:
			metrics := mc.collectMetrics()
			mc.storeMetrics(metrics)
			select {
			case mc.metricsChan <- metrics:
			default:
				log.Println("Metrics channel full, dropping metrics")
			}
		case <-mc.stopChan:
			return
		}
	}
}

func (mc *MetricsCollector) collectMetrics() models.MetricData {
	mc.mu.RLock()
	hostID := mc.hostInfo.ID
	mc.mu.RUnlock()

	metrics := models.MetricData{
		HostID:    hostID,
		Timestamp: time.Now(),
	}

	if cpuPercent, err := cpu.Percent(time.Second, true); err == nil {
		total := 0.0
		for _, p := range cpuPercent {
			total += p
		}
		metrics.CPU.TotalPercent = total / float64(len(cpuPercent))
		metrics.CPU.PerCPUPercent = cpuPercent
	}

	if v, err := mem.VirtualMemory(); err == nil {
		metrics.Memory = models.MemoryMetric{
			Total:       v.Total,
			Used:        v.Used,
			Free:        v.Free,
			UsedPercent: v.UsedPercent,
			SwapTotal:   v.SwapTotal,
			SwapUsed:    v.SwapUsed,
		}
	}

	if partitions, err := disk.Partitions(false); err == nil {
		metrics.Disk = make([]models.DiskMetric, 0, len(partitions))
		for _, p := range partitions {
			if usage, err := disk.Usage(p.Mountpoint); err == nil {
				metrics.Disk = append(metrics.Disk, models.DiskMetric{
					MountPoint:  p.Mountpoint,
					Total:       usage.Total,
					Used:        usage.Used,
					Free:        usage.Free,
					UsedPercent: usage.UsedPercent,
					FsType:      p.Fstype,
				})
			}
		}
	}

	if ioStats, err := net.IOCounters(false); err == nil && len(ioStats) > 0 {
		metrics.Network = models.NetworkMetric{
			BytesSent:   ioStats[0].BytesSent,
			BytesRecv:   ioStats[0].BytesRecv,
			PacketsSent: ioStats[0].PacketsSent,
			PacketsRecv: ioStats[0].PacketsRecv,
		}
	}

	if procs, err := process.Processes(); err == nil {
		metrics.Processes = make([]models.ProcessInfo, 0)
		for i, p := range procs {
			if i >= 20 {
				break
			}
			name, _ := p.Name()
			cpuPercent, _ := p.CPUPercent()
			memPercent, _ := p.MemoryPercent()
			status, _ := p.Status()
			created, _ := p.CreateTime()

			metrics.Processes = append(metrics.Processes, models.ProcessInfo{
				PID:     p.Pid,
				Name:    name,
				CPU:     cpuPercent,
				Memory:  float64(memPercent),
				Status:  status,
				Created: time.Unix(created/1000, 0),
			})
		}
	}

	return metrics
}

func (mc *MetricsCollector) storeMetrics(metrics models.MetricData) {
	mc.mu.Lock()
	defer mc.mu.Unlock()

	history := mc.metricHistory[metrics.HostID]
	history = append(history, metrics)
	if len(history) > mc.maxHistory {
		history = history[len(history)-mc.maxHistory:]
	}
	mc.metricHistory[metrics.HostID] = history
}

func (mc *MetricsCollector) GetMetricsChan() <-chan models.MetricData {
	return mc.metricsChan
}

func (mc *MetricsCollector) GetHostInfo() *models.HostInfo {
	mc.mu.RLock()
	defer mc.mu.RUnlock()
	return mc.hostInfo
}

func (mc *MetricsCollector) UpdateHostInfo(info *models.HostInfo) {
	mc.mu.Lock()
	defer mc.mu.Unlock()
	mc.hostInfo = info
	mc.hostInfo.LastUpdate = time.Now()
}

func (mc *MetricsCollector) GetMetricHistory(hostID string, limit int) []models.MetricData {
	mc.mu.RLock()
	defer mc.mu.RUnlock()

	history := mc.metricHistory[hostID]
	if limit > 0 && limit < len(history) {
		return history[len(history)-limit:]
	}
	return history
}

func (mc *MetricsCollector) GetMetricHistoryByTime(hostID string, startTime, endTime time.Time) []models.MetricData {
	mc.mu.RLock()
	defer mc.mu.RUnlock()

	history := mc.metricHistory[hostID]
	result := make([]models.MetricData, 0)

	for _, m := range history {
		if m.Timestamp.After(startTime) && m.Timestamp.Before(endTime) {
			result = append(result, m)
		}
	}
	return result
}

func (mc *MetricsCollector) UpdateHostStatus(status models.HostStatus) {
	mc.mu.Lock()
	defer mc.mu.Unlock()
	mc.hostInfo.Status = status
	mc.hostInfo.LastUpdate = time.Now()
}

func (mc *MetricsCollector) GetAllHosts() []models.HostInfo {
	mc.mu.RLock()
	defer mc.mu.RUnlock()

	hosts := make([]models.HostInfo, 0)
	if mc.hostInfo != nil {
		hosts = append(hosts, *mc.hostInfo)
	}
	return hosts
}
