package config

import (
	"github.com/spf13/viper"
)

type Config struct {
	Server    ServerConfig
	Metrics   MetricsConfig
	Alerts    AlertsConfig
	WebSocket WebSocketConfig
}

type ServerConfig struct {
	Port int
	Mode string
}

type MetricsConfig struct {
	CollectInterval int
	RetentionDays   int
}

type AlertsConfig struct {
	CheckInterval   int
	CPUThreshold    float64
	MemoryThreshold float64
	DiskThreshold   float64
}

type WebSocketConfig struct {
	ReadBufferSize  int
	WriteBufferSize int
}

var AppConfig *Config

func Init() error {
	viper.SetConfigName("config")
	viper.SetConfigType("yaml")
	viper.AddConfigPath(".")
	viper.AddConfigPath("./backend-go")

	viper.AutomaticEnv()

	if err := viper.ReadInConfig(); err != nil {
		return err
	}

	AppConfig = &Config{
		Server: ServerConfig{
			Port: viper.GetInt("server.port"),
			Mode: viper.GetString("server.mode"),
		},
		Metrics: MetricsConfig{
			CollectInterval: viper.GetInt("metrics.collect_interval"),
			RetentionDays:   viper.GetInt("metrics.retention_days"),
		},
		Alerts: AlertsConfig{
			CheckInterval:   viper.GetInt("alerts.check_interval"),
			CPUThreshold:    viper.GetFloat64("alerts.cpu_threshold"),
			MemoryThreshold: viper.GetFloat64("alerts.memory_threshold"),
			DiskThreshold:   viper.GetFloat64("alerts.disk_threshold"),
		},
		WebSocket: WebSocketConfig{
			ReadBufferSize:  viper.GetInt("websocket.read_buffer_size"),
			WriteBufferSize: viper.GetInt("websocket.write_buffer_size"),
		},
	}

	return nil
}
