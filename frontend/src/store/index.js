import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import dayjs from 'dayjs';

const TIME_RANGE_OPTIONS = [
  { value: '15m', label: '15分钟', minutes: 15 },
  { value: '1h', label: '1小时', minutes: 60 },
  { value: '3h', label: '3小时', minutes: 180 },
  { value: '6h', label: '6小时', minutes: 360 },
  { value: '24h', label: '24小时', minutes: 1440 },
];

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
      timeRangeOptions: TIME_RANGE_OPTIONS,
      loading: false,
      loadingProgress: 0,
      dataLoadingStates: {},
      lastLoadedAt: null,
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
      getTimeRangeMinutes: () => {
        const { selectedTimeRange, timeRangeOptions } = get();
        const option = timeRangeOptions.find(o => o.value === selectedTimeRange);
        return option ? option.minutes : 60;
      },
      getTimeRangeBounds: () => {
        const minutes = get().getTimeRangeMinutes();
        const end = dayjs();
        const start = end.subtract(minutes, 'minute');
        return {
          start: start.toISOString(),
          end: end.toISOString(),
          startUnix: start.unix(),
          endUnix: end.unix(),
        };
      },
      changeTimeRange: (range) => {
        const option = get().timeRangeOptions.find(o => o.value === range);
        if (option) {
          set({
            selectedTimeRange: range,
            loading: true,
            loadingProgress: 0,
            dataLoadingStates: {},
          });
          return true;
        }
        return false;
      },
      setDataLoading: (module, loading) => {
        set((state) => {
          const newStates = { ...state.dataLoadingStates, [module]: loading };
          const allModules = Object.keys(newStates);
          const loadingModules = allModules.filter(m => newStates[m]);
          const progress = allModules.length > 0
            ? Math.round((1 - loadingModules.length / allModules.length) * 100)
            : 0;
          const isLoading = loadingModules.length > 0;
          return {
            dataLoadingStates: newStates,
            loadingProgress: progress,
            loading: isLoading,
          };
        });
      },
      registerDataModules: (modules) => {
        set((state) => {
          const newStates = {};
          modules.forEach(m => {
            newStates[m] = state.dataLoadingStates[m] || false;
          });
          return {
            dataLoadingStates: newStates,
          };
        });
      },
      setAllDataLoaded: () => {
        const states = {};
        Object.keys(get().dataLoadingStates).forEach(m => {
          states[m] = false;
        });
        set({
          dataLoadingStates: states,
          loading: false,
          loadingProgress: 100,
          lastLoadedAt: dayjs().toISOString(),
        });
      },
      isAnyDataLoading: () => {
        const { dataLoadingStates } = get();
        return Object.values(dataLoadingStates).some(loading => loading);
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
