package main

import (
	"log"
	"monitor-backend-go/config"
	"monitor-backend-go/internal/collector"
	"monitor-backend-go/internal/server"
	"os"
	"os/signal"
	"syscall"
)

func main() {
	if err := config.Init(); err != nil {
		log.Fatalf("Failed to initialize config: %v", err)
	}

	metricsCollector := collector.NewMetricsCollector()
	metricsCollector.Start()

	srv := server.NewServer(metricsCollector)

	go func() {
		if err := srv.Run(); err != nil {
			log.Fatalf("Server failed to run: %v", err)
		}
	}()

	quit := make(chan os.Signal, 1)
	signal.Notify(quit, syscall.SIGINT, syscall.SIGTERM)
	<-quit

	log.Println("Shutting down server...")
	metricsCollector.Stop()
	srv.Shutdown()
	log.Println("Server exited")
}
