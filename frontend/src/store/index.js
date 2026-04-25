import { create } from 'zustand';
import { persist } from 'zustand/middleware';

const useStore = create(
  persist(
    (set, get) => ({
      hosts: [],
      hostCounts: { healthy: 0, warning: 0, critical: 0, unknown: 0 },
      activeAlerts: [],
      alertCounts: { info: 0, warning: 0, critical: 0 },
      alertRules: [],
      hostGroups: [],
      services: [],
      metricsCache: {},
      selectedHost: null,
      selectedGroup: null,
      selectedService: null,
      selectedTimeRange: '1h',
      wsConnected: false,
      wsReconnecting: false,
      wsLastError: null,
      notificationEnabled: true,
      notificationSound: true,
      setHosts: (hosts) => set({ hosts }),
      setHostCounts: (hostCounts) => set({ hostCounts }),
      updateHost: (hostId, updates) => set((state) => {
        const hosts = state.hosts.map(h =>
          h.id === hostId ? { ...h, ...updates } : h
        );
        return { hosts };
      }),
      setActiveAlerts: (activeAlerts) => set({ activeAlerts }),
      setAlertCounts: (alertCounts) => set({ alertCounts }),
      addAlert: (alert) => set((state) => {
        const exists = state.activeAlerts.some(a => a.id === alert.id);
        if (exists) {
          const activeAlerts = state.activeAlerts.map(a =>
            a.id === alert.id ? alert : a
          );
          return { activeAlerts };
        }
        return { activeAlerts: [...state.activeAlerts, alert] };
      }),
      removeAlert: (alertId) => set((state) => ({
        activeAlerts: state.activeAlerts.filter(a => a.id !== alertId)
      })),
      acknowledgeAlert: (alertId) => set((state) => ({
        activeAlerts: state.activeAlerts.map(a =>
          a.id === alertId ? { ...a, acknowledged: true } : a
        )
      })),
      setAlertRules: (alertRules) => set({ alertRules }),
      addAlertRule: (rule) => set((state) => ({
        alertRules: [...state.alertRules, rule]
      })),
      updateAlertRule: (ruleId, updates) => set((state) => ({
        alertRules: state.alertRules.map(r =>
          r.id === ruleId ? { ...r, ...updates } : r
        )
      })),
      removeAlertRule: (ruleId) => set((state) => ({
        alertRules: state.alertRules.filter(r => r.id !== ruleId)
      })),
      setHostGroups: (hostGroups) => set({ hostGroups }),
      setServices: (services) => set({ services }),
      setMetricsCache: (hostId, metrics) => set((state) => {
        const cache = { ...state.metricsCache };
        if (!cache[hostId]) {
          cache[hostId] = [];
        }
        cache[hostId] = [...cache[hostId].slice(-99), metrics];
        return { metricsCache: cache };
      }),
      setSelectedHost: (host) => set({ selectedHost: host }),
      setSelectedGroup: (group) => set({ selectedGroup: group }),
      setSelectedService: (service) => set({ selectedService: service }),
      setSelectedTimeRange: (range) => set({ selectedTimeRange: range }),
      setWsConnected: (connected) => set({ wsConnected: connected }),
      setWsReconnecting: (reconnecting) => set({ wsReconnecting: reconnecting }),
      setWsLastError: (error) => set({ wsLastError: error }),
      setNotificationEnabled: (enabled) => set({ notificationEnabled: enabled }),
      setNotificationSound: (sound) => set({ notificationSound: sound }),
      initializeData: (data) => set({
        hosts: data.hosts || [],
        hostCounts: data.hostCounts || { healthy: 0, warning: 0, critical: 0, unknown: 0 },
        activeAlerts: data.activeAlerts || [],
        alertCounts: data.alertCounts || { info: 0, warning: 0, critical: 0 },
        alertRules: data.alertRules || [],
        hostGroups: data.hostGroups || [],
        services: data.services || [],
      }),
      getFilteredHosts: () => {
        const { hosts, selectedGroup, selectedService } = get();
        let filtered = [...hosts];

        if (selectedGroup) {
          filtered = filtered.filter(h => h.group === selectedGroup);
        }

        if (selectedService) {
          filtered = filtered.filter(h => h.services?.includes(selectedService));
        }

        return filtered;
      },
      getHostMetrics: (hostId) => {
        const { metricsCache } = get();
        return metricsCache[hostId] || [];
      },
      getLatestMetrics: (hostId) => {
        const metrics = get().getHostMetrics(hostId);
        return metrics.length > 0 ? metrics[metrics.length - 1] : null;
      },
    }),
    {
      name: 'monitor-storage',
      partialize: (state) => ({
        selectedTimeRange: state.selectedTimeRange,
        notificationEnabled: state.notificationEnabled,
        notificationSound: state.notificationSound,
      }),
    }
  )
);

export default useStore;
