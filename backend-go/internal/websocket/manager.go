package websocket

import (
	"log"
	"monitor-backend-go/config"
	"monitor-backend-go/internal/models"
	"net/http"
	"sync"
	"time"

	"github.com/gorilla/websocket"
)

type Client struct {
	ID         string
	Conn       *websocket.Conn
	Send       chan models.WebSocketMessage
	Subscribed map[string]bool
	manager    *Manager
}

type Manager struct {
	clients    map[*Client]bool
	broadcast  chan models.WebSocketMessage
	register   chan *Client
	unregister chan *Client
	mu         sync.RWMutex
}

var upgrader = websocket.Upgrader{
	ReadBufferSize:  config.AppConfig.WebSocket.ReadBufferSize,
	WriteBufferSize: config.AppConfig.WebSocket.WriteBufferSize,
	CheckOrigin: func(r *http.Request) bool {
		return true
	},
}

func NewManager() *Manager {
	return &Manager{
		clients:    make(map[*Client]bool),
		broadcast:  make(chan models.WebSocketMessage, 100),
		register:   make(chan *Client),
		unregister: make(chan *Client),
	}
}

func (m *Manager) Start() {
	go m.run()
	go m.heartbeat()
	log.Println("WebSocket manager started")
}

func (m *Manager) run() {
	for {
		select {
		case client := <-m.register:
			m.mu.Lock()
			m.clients[client] = true
			m.mu.Unlock()
			log.Printf("Client registered: %s", client.ID)

		case client := <-m.unregister:
			m.mu.Lock()
			if _, ok := m.clients[client]; ok {
				delete(m.clients, client)
				close(client.Send)
			}
			m.mu.Unlock()
			log.Printf("Client unregistered: %s", client.ID)

		case message := <-m.broadcast:
			m.mu.RLock()
			for client := range m.clients {
				select {
				case client.Send <- message:
				default:
					close(client.Send)
					delete(m.clients, client)
				}
			}
			m.mu.RUnlock()
		}
	}
}

func (m *Manager) heartbeat() {
	ticker := time.NewTicker(30 * time.Second)
	defer ticker.Stop()

	for range ticker.C {
		m.mu.RLock()
		for client := range m.clients {
			pingMsg := models.WebSocketMessage{
				Type:    models.MessageTypePing,
				Payload: nil,
			}
			select {
			case client.Send <- pingMsg:
			default:
				close(client.Send)
				delete(m.clients, client)
			}
		}
		m.mu.RUnlock()
	}
}

func (m *Manager) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	conn, err := upgrader.Upgrade(w, r, nil)
	if err != nil {
		log.Printf("WebSocket upgrade error: %v", err)
		return
	}

	clientID := generateClientID()
	client := &Client{
		ID:         clientID,
		Conn:       conn,
		Send:       make(chan models.WebSocketMessage, 256),
		Subscribed: make(map[string]bool),
		manager:    m,
	}

	m.register <- client

	go client.writePump()
	go client.readPump()
}

func (c *Client) readPump() {
	defer func() {
		c.manager.unregister <- c
		c.Conn.Close()
	}()

	c.Conn.SetReadLimit(512)
	c.Conn.SetReadDeadline(time.Now().Add(60 * time.Second))
	c.Conn.SetPongHandler(func(string) error {
		c.Conn.SetReadDeadline(time.Now().Add(60 * time.Second))
		return nil
	})

	for {
		var msg models.WebSocketMessage
		err := c.Conn.ReadJSON(&msg)
		if err != nil {
			if websocket.IsUnexpectedCloseError(err, websocket.CloseGoingAway, websocket.CloseAbnormalClosure) {
				log.Printf("WebSocket read error: %v", err)
			}
			break
		}

		c.handleMessage(&msg)
	}
}

func (c *Client) handleMessage(msg *models.WebSocketMessage) {
	switch msg.Type {
	case models.MessageTypePong:
		return

	case models.MessageTypeSubscribe:
		if channel, ok := msg.Payload.(string); ok {
			c.Subscribed[channel] = true
			log.Printf("Client %s subscribed to: %s", c.ID, channel)
		}

	case models.MessageTypeUnsubscribe:
		if channel, ok := msg.Payload.(string); ok {
			delete(c.Subscribed, channel)
			log.Printf("Client %s unsubscribed from: %s", c.ID, channel)
		}
	}
}

func (c *Client) writePump() {
	ticker := time.NewTicker(30 * time.Second)
	defer func() {
		ticker.Stop()
		c.Conn.Close()
	}()

	for {
		select {
		case message, ok := <-c.Send:
			c.Conn.SetWriteDeadline(time.Now().Add(10 * time.Second))
			if !ok {
				c.Conn.WriteMessage(websocket.CloseMessage, []byte{})
				return
			}

			if err := c.Conn.WriteJSON(message); err != nil {
				log.Printf("WebSocket write error: %v", err)
				return
			}

		case <-ticker.C:
			c.Conn.SetWriteDeadline(time.Now().Add(10 * time.Second))
			if err := c.Conn.WriteMessage(websocket.PingMessage, nil); err != nil {
				return
			}
		}
	}
}

func (m *Manager) Broadcast(msg models.WebSocketMessage) {
	select {
	case m.broadcast <- msg:
	default:
		log.Println("Broadcast channel full, dropping message")
	}
}

func (m *Manager) GetClientCount() int {
	m.mu.RLock()
	defer m.mu.RUnlock()
	return len(m.clients)
}

func generateClientID() string {
	return "client-" + time.Now().Format("20060102150405.000000000")
}
