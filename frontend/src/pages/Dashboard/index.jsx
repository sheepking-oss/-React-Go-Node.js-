import { useState, useMemo, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Activity,
  Cpu,
  HardDrive,
  MemoryStick,
  AlertTriangle,
  Server,
  ChevronRight,
  Filter,
} from 'lucide-react';
import useStore from '../../store';
import MetricChart from '../../components/MetricChart';
import TimeRangeSelector from '../../components/TimeRangeSelector';
import HostCard from '../../components/HostCard';
import AlertCard from '../../components/AlertCard';
import StatCard from '../../components/StatCard';
import clsx from 'clsx';

const DATA_MODULES = [
  'dashboard:cpu',
  'dashboard:memory',
  'dashboard:disk',
  'dashboard:hosts',
  'dashboard:alerts',
  'dashboard:stats',
];

function Dashboard() {
  const navigate = useNavigate();
  const {
    hosts,
    hostCounts,
    activeAlerts,
    alertCounts,
    selectedGroup,
    selectedService,
    selectedTimeRange,
    setSelectedGroup,
    setSelectedService,
    registerDataModules,
    setDataLoading,
    hostGroups,
    services,
    getFilteredHosts,
    getTimeRangeMinutes,
    loading,
  } = useStore();

  useEffect(() => {
    registerDataModules(DATA_MODULES);
  }, [registerDataModules]);

  useEffect(() => {
    if (loading) {
      DATA_MODULES.forEach(m => setDataLoading(m, true));
      const timer = setTimeout(() => {
        setDataLoading('dashboard:stats', false);
        setDataLoading('dashboard:hosts', false);
        setDataLoading('dashboard:alerts', false);
      }, 200);
      return () => clearTimeout(timer);
    }
  }, [loading, selectedTimeRange, setDataLoading]);

  const [selectedStatus, setSelectedStatus] = useState('all');

  const filteredHosts = useMemo(() => {
    let result = getFilteredHosts();

    if (selectedStatus !== 'all') {
      result = result.filter(h => h.status === selectedStatus);
    }

    return result;
  }, [hosts, selectedGroup, selectedService, selectedStatus, getFilteredHosts]);

  const unacknowledgedAlerts = useMemo(() => {
    return activeAlerts.filter(a => !a.acknowledged).slice(0, 10);
  }, [activeAlerts]);

  const totalHosts = hostCounts.healthy + hostCounts.warning + hostCounts.critical + hostCounts.unknown;
  const totalAlerts = alertCounts.info + alertCounts.warning + alertCounts.critical;

  const avgCPU = useMemo(() => {
    if (hosts.length === 0) return 0;
    let total = 0;
    let count = 0;
    hosts.forEach(h => {
      const metrics = useStore.getState().getLatestMetrics(h.id);
      if (metrics) {
        total += metrics.cpu?.total_percent || 0;
        count++;
      }
    });
    return count > 0 ? (total / count).toFixed(1) : 0;
  }, [hosts]);

  const avgMemory = useMemo(() => {
    if (hosts.length === 0) return 0;
    let total = 0;
    let count = 0;
    hosts.forEach(h => {
      const metrics = useStore.getState().getLatestMetrics(h.id);
      if (metrics) {
        total += metrics.memory?.used_percent || 0;
        count++;
      }
    });
    return count > 0 ? (total / count).toFixed(1) : 0;
  }, [hosts]);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="主机总数"
          value={totalHosts}
          icon={Server}
          trend={{ value: 0, isPositive: true }}
          color="primary"
        />
        <StatCard
          title="平均 CPU"
          value={`${avgCPU}%`}
          icon={Cpu}
          trend={{
            value: parseFloat(avgCPU) > 70 ? -1 : 1,
            isPositive: parseFloat(avgCPU) <= 70
          }}
          color={parseFloat(avgCPU) > 80 ? 'critical' : parseFloat(avgCPU) > 60 ? 'warning' : 'healthy'}
        />
        <StatCard
          title="平均内存"
          value={`${avgMemory}%`}
          icon={MemoryStick}
          trend={{
            value: parseFloat(avgMemory) > 80 ? -1 : 1,
            isPositive: parseFloat(avgMemory) <= 80
          }}
          color={parseFloat(avgMemory) > 85 ? 'critical' : parseFloat(avgMemory) > 70 ? 'warning' : 'healthy'}
        />
        <StatCard
          title="活跃告警"
          value={totalAlerts}
          icon={AlertTriangle}
          trend={{
            value: totalAlerts > 0 ? -1 : 0,
            isPositive: totalAlerts === 0
          }}
          color={alertCounts.critical > 0 ? 'critical' : alertCounts.warning > 0 ? 'warning' : 'healthy'}
        />
      </div>

      <div className="card">
        <div className="card-header flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Activity className="w-5 h-5 text-primary-600" />
            <h3 className="font-semibold text-gray-900">实时指标概览</h3>
          </div>
          <TimeRangeSelector />
        </div>
        <div className="card-body">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <div>
              <h4 className="text-sm font-medium text-gray-600 mb-3">CPU 使用率</h4>
              <MetricChart
                type="cpu"
                height={120}
                showGrid={false}
                moduleName="dashboard:cpu"
              />
            </div>
            <div>
              <h4 className="text-sm font-medium text-gray-600 mb-3">内存使用率</h4>
              <MetricChart
                type="memory"
                height={120}
                showGrid={false}
                moduleName="dashboard:memory"
              />
            </div>
            <div>
              <h4 className="text-sm font-medium text-gray-600 mb-3">磁盘使用率</h4>
              <MetricChart
                type="disk"
                height={120}
                showGrid={false}
                moduleName="dashboard:disk"
              />
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2">
          <div className="card">
            <div className="card-header">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Server className="w-5 h-5 text-primary-600" />
                  <h3 className="font-semibold text-gray-900">主机列表</h3>
                </div>
                <div className="flex items-center gap-2">
                  <Filter className="w-4 h-4 text-gray-400" />
                  <select
                    className="select text-sm"
                    value={selectedGroup || ''}
                    onChange={(e) => setSelectedGroup(e.target.value || null)}
                  >
                    <option value="">全部分组</option>
                    {hostGroups.map(g => (
                      <option key={g.id} value={g.name}>{g.name}</option>
                    ))}
                  </select>
                  <select
                    className="select text-sm"
                    value={selectedService || ''}
                    onChange={(e) => setSelectedService(e.target.value || null)}
                  >
                    <option value="">全部服务</option>
                    {services.map(s => (
                      <option key={s.id} value={s.name}>{s.name}</option>
                    ))}
                  </select>
                  <select
                    className="select text-sm"
                    value={selectedStatus}
                    onChange={(e) => setSelectedStatus(e.target.value)}
                  >
                    <option value="all">全部状态</option>
                    <option value="healthy">正常</option>
                    <option value="warning">警告</option>
                    <option value="critical">异常</option>
                  </select>
                </div>
              </div>
            </div>
            <div className="card-body">
              {filteredHosts.length === 0 ? (
                <div className="text-center py-8 text-gray-500">
                  <Server className="w-12 h-12 mx-auto mb-3 text-gray-300" />
                  <p>暂无主机数据</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {filteredHosts.map((host) => (
                    <HostCard
                      key={host.id}
                      host={host}
                      onClick={() => navigate(`/hosts/${host.id}`)}
                    />
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        <div>
          <div className="card">
            <div className="card-header flex items-center justify-between">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-5 h-5 text-red-500" />
                <h3 className="font-semibold text-gray-900">活跃告警</h3>
              </div>
              {unacknowledgedAlerts.length > 0 && (
                <button
                  onClick={() => navigate('/alerts')}
                  className="flex items-center gap-1 text-sm text-primary-600 hover:text-primary-700"
                >
                  查看全部
                  <ChevronRight className="w-4 h-4" />
                </button>
              )}
            </div>
            <div className="card-body">
              {unacknowledgedAlerts.length === 0 ? (
                <div className="text-center py-8 text-gray-500">
                  <AlertTriangle className="w-12 h-12 mx-auto mb-3 text-green-300" />
                  <p>暂无活跃告警</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {unacknowledgedAlerts.map((alert) => (
                    <AlertCard
                      key={alert.id}
                      alert={alert}
                      compact
                    />
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="card p-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className={clsx(
                'w-12 h-12 rounded-lg flex items-center justify-center',
                hostCounts.healthy > 0 ? 'bg-green-100' : 'bg-gray-100'
              )}>
                <Server className={clsx(
                  'w-6 h-6',
                  hostCounts.healthy > 0 ? 'text-green-600' : 'text-gray-400'
                )} />
              </div>
              <div>
                <p className="text-sm text-gray-600">正常主机</p>
                <p className="text-2xl font-bold text-gray-900">{hostCounts.healthy}</p>
              </div>
            </div>
          </div>
        </div>

        <div className="card p-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className={clsx(
                'w-12 h-12 rounded-lg flex items-center justify-center',
                hostCounts.warning > 0 ? 'bg-yellow-100' : 'bg-gray-100'
              )}>
                <Activity className={clsx(
                  'w-6 h-6',
                  hostCounts.warning > 0 ? 'text-yellow-600' : 'text-gray-400'
                )} />
              </div>
              <div>
                <p className="text-sm text-gray-600">警告主机</p>
                <p className="text-2xl font-bold text-gray-900">{hostCounts.warning}</p>
              </div>
            </div>
          </div>
        </div>

        <div className="card p-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className={clsx(
                'w-12 h-12 rounded-lg flex items-center justify-center',
                hostCounts.critical > 0 ? 'bg-red-100' : 'bg-gray-100'
              )}>
                <AlertTriangle className={clsx(
                  'w-6 h-6',
                  hostCounts.critical > 0 ? 'text-red-600' : 'text-gray-400'
                )} />
              </div>
              <div>
                <p className="text-sm text-gray-600">异常主机</p>
                <p className="text-2xl font-bold text-gray-900">{hostCounts.critical}</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default Dashboard;
