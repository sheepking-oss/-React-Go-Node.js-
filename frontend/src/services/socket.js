import { io } from 'socket.io-client';
import useStore from '../store';

class SocketService {
  constructor() {
    this.socket = null;
    this.connected = false;
    this.reconnectAttempts = 0;
    this.maxReconnectAttempts = 10;
    this.reconnectDelay = 1000;
    this.eventHandlers = new Map();
  }

  connect() {
    if (this.socket && this.socket.connected) {
      return this.socket;
    }

    const { setWsConnected, setWsReconnecting, setWsLastError } = useStore.getState();

    setWsReconnecting(true);

    this.socket = io({
      path: '/socket.io',
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionDelay: this.reconnectDelay,
      reconnectionDelayMax: 5000,
      reconnectionAttempts: this.maxReconnectAttempts,
      timeout: 20000,
    });

    this.socket.on('connect', () => {
      console.log('[Socket] Connected to server');
      this.connected = true;
      this.reconnectAttempts = 0;
      setWsConnected(true);
      setWsReconnecting(false);
      setWsLastError(null);
    });

    this.socket.on('disconnect', (reason) => {
      console.log(`[Socket] Disconnected: ${reason}`);
      this.connected = false;
      setWsConnected(false);

      if (reason === 'io server disconnect') {
        this.socket.connect();
      }
    });

    this.socket.on('connect_error', (error) => {
      console.error(`[Socket] Connection error: ${error.message}`);
      this.reconnectAttempts++;
      setWsLastError(error.message);

      if (this.reconnectAttempts >= this.maxReconnectAttempts) {
        setWsReconnecting(false);
        console.error('[Socket] Max reconnect attempts reached');
      }
    });

    this.socket.on('reconnect', (attempt) => {
      console.log(`[Socket] Reconnected after ${attempt} attempts`);
      this.reconnectAttempts = 0;
      setWsReconnecting(false);
      setWsLastError(null);
    });

    this.socket.on('reconnect_attempt', (attempt) => {
      console.log(`[Socket] Reconnect attempt: ${attempt}`);
      this.reconnectAttempts = attempt;
      setWsReconnecting(true);
    });

    this.socket.on('reconnect_error', (error) => {
      console.error(`[Socket] Reconnect error: ${error.message}`);
      setWsLastError(error.message);
    });

    this.socket.on('reconnect_failed', () => {
      console.error('[Socket] Reconnect failed');
      setWsReconnecting(false);
    });

    this.setupEventListeners();

    return this.socket;
  }

  setupEventListeners() {
    const {
      initializeData,
      setHosts,
      setHostCounts,
      setActiveAlerts,
      setAlertCounts,
      updateHost,
      addAlert,
      removeAlert,
      setMetricsCache,
    } = useStore.getState();

    this.socket.on('initial_data', (data) => {
      console.log('[Socket] Received initial data');
      initializeData(data);
    });

    this.socket.on('hosts_update', (data) => {
      console.log('[Socket] Received hosts update');
      if (data.hosts) setHosts(data.hosts);
      if (data.counts) setHostCounts(data.counts);
    });

    this.socket.on('host_status_update', (data) => {
      console.log(`[Socket] Host status update: ${data.host_id} -> ${data.status}`);
      updateHost(data.host_id, { status: data.status });
    });

    this.socket.on('metric_update', (metrics) => {
      setMetricsCache(metrics.host_id, metrics);
    });

    this.socket.on('host_metric_update', (metrics) => {
      setMetricsCache(metrics.host_id, metrics);
    });

    this.socket.on('alert', (alert) => {
      console.log(`[Socket] New alert: ${alert.level} - ${alert.message}`);
      addAlert(alert);
      this.showNotification(alert);
    });

    this.socket.on('alert_resolve', (alert) => {
      console.log(`[Socket] Alert resolved: ${alert.message}`);
      removeAlert(alert.id);
    });

    this.socket.on('alerts_update', (data) => {
      if (data.active) setActiveAlerts(data.active);
      if (data.counts) setAlertCounts(data.counts);
    });
  }

  showNotification(alert) {
    const { notificationEnabled, notificationSound } = useStore.getState();

    if (!notificationEnabled) return;

    if (Notification.permission === 'granted') {
      const title = this.getAlertTitle(alert);
      const options = {
        body: `${alert.message}\n主机: ${alert.hostname}`,
        icon: this.getAlertIcon(alert.level),
        tag: alert.id,
      };

      new Notification(title, options);
    } else if (Notification.permission !== 'denied') {
      Notification.requestPermission();
    }

    if (notificationSound) {
      this.playAlertSound(alert.level);
    }
  }

  getAlertTitle(alert) {
    const levelTitles = {
      critical: '⚠️ 紧急告警',
      warning: '⚡ 警告',
      info: 'ℹ️ 信息',
    };
    return levelTitles[alert.level] || '告警';
  }

  getAlertIcon(level) {
    const icons = {
      critical: '🔴',
      warning: '🟡',
      info: '🔵',
    };
    return icons[level] || '⚠️';
  }

  playAlertSound(level) {
    try {
      const audioContext = new (window.AudioContext || window.webkitAudioContext)();
      const oscillator = audioContext.createOscillator();
      const gainNode = audioContext.createGain();

      oscillator.connect(gainNode);
      gainNode.connect(audioContext.destination);

      const frequencies = {
        critical: 880,
        warning: 660,
        info: 440,
      };

      oscillator.frequency.value = frequencies[level] || 440;
      oscillator.type = 'sine';

      gainNode.gain.setValueAtTime(0.3, audioContext.currentTime);
      gainNode.gain.exponentialRampToValueAtTime(0.01, audioContext.currentTime + 0.5);

      oscillator.start(audioContext.currentTime);
      oscillator.stop(audioContext.currentTime + 0.5);
    } catch (error) {
      console.error('Failed to play alert sound:', error);
    }
  }

  emit(event, data, callback) {
    if (!this.socket || !this.connected) {
      console.warn(`[Socket] Cannot emit ${event}: not connected`);
      return;
    }

    if (callback) {
      this.socket.emit(event, data, callback);
    } else {
      this.socket.emit(event, data);
    }
  }

  on(event, handler) {
    if (!this.eventHandlers.has(event)) {
      this.eventHandlers.set(event, []);
    }
    this.eventHandlers.get(event).push(handler);

    if (this.socket) {
      this.socket.on(event, handler);
    }
  }

  off(event, handler) {
    if (this.socket && handler) {
      this.socket.off(event, handler);
    }

    if (this.eventHandlers.has(event)) {
      const handlers = this.eventHandlers.get(event);
      if (handler) {
        const index = handlers.indexOf(handler);
        if (index > -1) {
          handlers.splice(index, 1);
        }
      } else {
        this.eventHandlers.delete(event);
      }
    }
  }

  subscribe(channel) {
    this.emit('subscribe', channel);
  }

  unsubscribe(channel) {
    this.emit('unsubscribe', channel);
  }

  disconnect() {
    if (this.socket) {
      this.socket.disconnect();
      this.socket = null;
      this.connected = false;
      console.log('[Socket] Disconnected manually');
    }
  }

  isConnected() {
    return this.connected;
  }

  getSocket() {
    return this.socket;
  }
}

const socketService = new SocketService();

export default socketService;
