import { useState, useMemo, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Server,
  Cpu,
  MemoryStick,
  HardDrive,
  Activity,
  Tag,
  Layers,
  RefreshCw,
} from 'lucide-react';
import useStore from '../../store';
import MetricChart from '../../components/MetricChart';
import TimeRangeSelector from '../../components/TimeRangeSelector';
import dayjs from 'dayjs';
import clsx from 'clsx';

const DATA_MODULES = [
  'hostDetail:cpu',
  'hostDetail:memory',
  'hostDetail:disk',
  'hostDetail:stats',
  'hostDetail:processes',
];

function HostDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const {
    hosts,
    getHostMetrics,
    getLatestMetrics,
    selectedTimeRange,
    registerDataModules,
    setDataLoading,
    loading,
  } = useStore();
  const [activeTab, setActiveTab] = useState('overview');

  useEffect(() => {
    registerDataModules(DATA_MODULES);
  }, [registerDataModules]);

  useEffect(() => {
    if (loading) {
      DATA_MODULES.forEach(m => setDataLoading(m, true));
      const timer = setTimeout(() => {
        setDataLoading('hostDetail:stats', false);
        setDataLoading('hostDetail:processes', false);
      }, 200);
      return () => clearTimeout(timer);
    }
  }, [loading, selectedTimeRange, setDataLoading]);

  const host = useMemo(() => hosts.find(h => h.id === id), [hosts, id]);
  const metricsHistory = useMemo(() => getHostMetrics(id), [id, getHostMetrics]);
  const latestMetrics = useMemo(() => getLatestMetrics(id), [id, getLatestMetrics]);

  const statusConfig = {
    healthy: { color: 'bg-status-healthy', text: 'text-green-600', label: '正常', bg: 'bg-green-100' },
    warning: { color: 'bg-status-warning', text: 'text-yellow-600', label: '警告', bg: 'bg-yellow-100' },
    critical: { color: 'bg-status-critical', text: 'text-red-600', label: '异常', bg: 'bg-red-100' },
    unknown: { color: 'bg-status-unknown', text: 'text-gray-600', label: '未知', bg: 'bg-gray-100' },
  };

  const status = statusConfig[host?.status] || statusConfig.unknown;

  const tabOptions = [
    { value: 'overview', label: '概览' },
    { value: 'processes', label: '进程' },
    { value: 'history', label: '历史趋势' },
  ];

  if (!host) {
    return (
      <div className="flex flex-col items-center justify-center h-64">
        <Server className="w-16 h-16 text-gray-300 mb-4" />
        <p className="text-gray-500 mb-4">主机不存在或正在加载...</p>
        <button
          onClick={() => navigate('/dashboard')}
          className="btn-primary flex items-center gap-2"
        >
          <ArrowLeft className="w-4 h-4" />
          返回大盘
        </button>
      </div>
    );
  }

  const formatBytes = (bytes) => {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-4">
        <button
          onClick={() => navigate('/dashboard')}
          className="flex items-center gap-2 text-gray-600 hover:text-gray-900 transition-colors"
        >
          <ArrowLeft className="w-5 h-5" />
          <span>返回</span>
        </button>
        <div className="flex-1" />
        <button className="btn-secondary flex items-center gap-2">
          <RefreshCw className="w-4 h-4" />
          刷新
        </button>
      </div>

      <div className={clsx('card p-6', status.bg)}>
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-4">
            <div className={clsx('w-16 h-16 rounded-xl flex items-center justify-center', 'bg-white')}>
              <Server className={clsx('w-8 h-8', status.text)} />
            </div>
            <div>
              <div className="flex items-center gap-3 mb-1">
                <h1 className="text-2xl font-bold text-gray-900">{host.hostname}</h1>
                <div className="flex items-center gap-2">
                  <span className={clsx('status-dot', status.color)} />
                  <span className={clsx('text-sm font-medium', status.text)}>{status.label}</span>
                </div>
              </div>
              <div className="flex items-center gap-4 text-sm text-gray-600">
                <span>{host.ip}</span>
                <span>•</span>
                <span>{host.os} {host.arch}</span>
              </div>
            </div>
          </div>

          <div className="text-right">
            <div className="text-sm text-gray-600 mb-1">最后更新</div>
            <div className="text-sm font-medium text-gray-900">
              {dayjs(host.last_update).format('YYYY-MM-DD HH:mm:ss')}
            </div>
          </div>
        </div>

        <div className="mt-6 flex flex-wrap items-center gap-3">
          {host.group && (
            <div className="flex items-center gap-2 px-3 py-1.5 bg-white rounded-lg">
              <Layers className="w-4 h-4 text-gray-500" />
              <span className="text-sm text-gray-700">{host.group}</span>
            </div>
          )}
          {host.services?.map((service, idx) => (
            <div key={idx} className="flex items-center gap-2 px-3 py-1.5 bg-white rounded-lg">
              <Tag className="w-4 h-4 text-primary-500" />
              <span className="text-sm text-gray-700">{service}</span>
            </div>
          ))}
          {host.tags && Object.entries(host.tags).map(([key, value]) => (
            <div key={key} className="flex items-center gap-1 px-3 py-1.5 bg-white rounded-lg">
              <span className="text-sm text-gray-500">{key}:</span>
              <span className="text-sm font-medium text-gray-700">{value}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="card p-4">
          <div className="flex items-center gap-3 mb-2">
            <div className="w-10 h-10 bg-blue-100 rounded-lg flex items-center justify-center">
              <Cpu className="w-5 h-5 text-blue-600" />
            </div>
            <div>
              <p className="text-sm text-gray-600">CPU 使用率</p>
              <p className="text-xl font-bold text-gray-900">
                {latestMetrics?.cpu?.total_percent ? `${latestMetrics.cpu.total_percent.toFixed(1)}%` : '--'}
              </p>
            </div>
          </div>
          <div className="h-2 bg-gray-200 rounded-full overflow-hidden">
            <div
              className={clsx(
                'h-full rounded-full transition-all',
                (latestMetrics?.cpu?.total_percent || 0) > 80 ? 'bg-red-500' :
                (latestMetrics?.cpu?.total_percent || 0) > 60 ? 'bg-yellow-500' : 'bg-blue-500'
              )}
              style={{ width: `${Math.min(latestMetrics?.cpu?.total_percent || 0, 100)}%` }}
            />
          </div>
        </div>

        <div className="card p-4">
          <div className="flex items-center gap-3 mb-2">
            <div className="w-10 h-10 bg-purple-100 rounded-lg flex items-center justify-center">
              <MemoryStick className="w-5 h-5 text-purple-600" />
            </div>
            <div>
              <p className="text-sm text-gray-600">内存使用率</p>
              <p className="text-xl font-bold text-gray-900">
                {latestMetrics?.memory?.used_percent ? `${latestMetrics.memory.used_percent.toFixed(1)}%` : '--'}
              </p>
            </div>
          </div>
          <div className="h-2 bg-gray-200 rounded-full overflow-hidden">
            <div
              className={clsx(
                'h-full rounded-full transition-all',
                (latestMetrics?.memory?.used_percent || 0) > 85 ? 'bg-red-500' :
                (latestMetrics?.memory?.used_percent || 0) > 70 ? 'bg-yellow-500' : 'bg-purple-500'
              )}
              style={{ width: `${Math.min(latestMetrics?.memory?.used_percent || 0, 100)}%` }}
            />
          </div>
          {latestMetrics?.memory && (
            <div className="mt-2 text-xs text-gray-500">
              {formatBytes(latestMetrics.memory.used)} / {formatBytes(latestMetrics.memory.total)}
            </div>
          )}
        </div>

        <div className="card p-4">
          <div className="flex items-center gap-3 mb-2">
            <div className="w-10 h-10 bg-green-100 rounded-lg flex items-center justify-center">
              <HardDrive className="w-5 h-5 text-green-600" />
            </div>
            <div>
              <p className="text-sm text-gray-600">磁盘使用率</p>
              <p className="text-xl font-bold text-gray-900">
                {latestMetrics?.disk?.[0]?.used_percent ? `${latestMetrics.disk[0].used_percent.toFixed(1)}%` : '--'}
              </p>
            </div>
          </div>
          <div className="h-2 bg-gray-200 rounded-full overflow-hidden">
            <div
              className={clsx(
                'h-full rounded-full transition-all',
                ((latestMetrics?.disk?.[0]?.used_percent) || 0) > 90 ? 'bg-red-500' :
                ((latestMetrics?.disk?.[0]?.used_percent) || 0) > 80 ? 'bg-yellow-500' : 'bg-green-500'
              )}
              style={{ width: `${Math.min(latestMetrics?.disk?.[0]?.used_percent || 0, 100)}%` }}
            />
          </div>
        </div>

        <div className="card p-4">
          <div className="flex items-center gap-3 mb-2">
            <div className="w-10 h-10 bg-orange-100 rounded-lg flex items-center justify-center">
              <Activity className="w-5 h-5 text-orange-600" />
            </div>
            <div>
              <p className="text-sm text-gray-600">网络流量</p>
              <p className="text-sm font-medium text-gray-900">
                {latestMetrics?.network ? (
                  <>
                    <span className="text-green-600">↓ {formatBytes(latestMetrics.network.bytes_recv)}</span>
                    {' / '}
                    <span className="text-blue-600">↑ {formatBytes(latestMetrics.network.bytes_sent)}</span>
                  </>
                ) : '--'}
              </p>
            </div>
          </div>
        </div>
      </div>

      <div className="card">
        <div className="card-header flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Activity className="w-5 h-5 text-primary-600" />
            <h3 className="font-semibold text-gray-900">实时指标图表</h3>
          </div>
          <TimeRangeSelector />
        </div>
        <div className="card-body">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div>
              <h4 className="text-sm font-medium text-gray-700 mb-3">CPU 使用率</h4>
              <MetricChart
                hostId={id}
                type="cpu"
                height={200}
                moduleName="hostDetail:cpu"
              />
            </div>
            <div>
              <h4 className="text-sm font-medium text-gray-700 mb-3">内存使用率</h4>
              <MetricChart
                hostId={id}
                type="memory"
                height={200}
                moduleName="hostDetail:memory"
              />
            </div>
          </div>

          {latestMetrics?.disk && latestMetrics.disk.length > 0 && (
            <div className="mt-6">
              <h4 className="text-sm font-medium text-gray-700 mb-3">磁盘使用率</h4>
              <MetricChart
                hostId={id}
                type="disk"
                height={200}
                moduleName="hostDetail:disk"
              />

              <div className="mt-4 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {latestMetrics.disk.map((disk, idx) => (
                  <div key={idx} className="p-3 bg-gray-50 rounded-lg">
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-sm font-medium text-gray-700">{disk.mount_point}</span>
                      <span className="text-xs text-gray-500">{disk.fs_type}</span>
                    </div>
                    <div className="h-2 bg-gray-200 rounded-full overflow-hidden mb-2">
                      <div
                        className={clsx(
                          'h-full rounded-full transition-all',
                          disk.used_percent > 90 ? 'bg-red-500' :
                          disk.used_percent > 80 ? 'bg-yellow-500' : 'bg-green-500'
                        )}
                        style={{ width: `${disk.used_percent}%` }}
                      />
                    </div>
                    <div className="flex justify-between text-xs text-gray-500">
                      <span>已用: {formatBytes(disk.used)}</span>
                      <span>总计: {formatBytes(disk.total)}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {activeTab === 'processes' && latestMetrics?.processes && (
        <div className="card">
          <div className="card-header">
            <h3 className="font-semibold text-gray-900">进程列表</h3>
          </div>
          <div className="card-body">
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-gray-200">
                    <th className="text-left py-3 px-4 text-sm font-medium text-gray-600">PID</th>
                    <th className="text-left py-3 px-4 text-sm font-medium text-gray-600">进程名</th>
                    <th className="text-left py-3 px-4 text-sm font-medium text-gray-600">CPU</th>
                    <th className="text-left py-3 px-4 text-sm font-medium text-gray-600">内存</th>
                    <th className="text-left py-3 px-4 text-sm font-medium text-gray-600">状态</th>
                  </tr>
                </thead>
                <tbody>
                  {latestMetrics.processes.map((proc, idx) => (
                    <tr key={idx} className="border-b border-gray-100 hover:bg-gray-50">
                      <td className="py-3 px-4 text-sm text-gray-700">{proc.pid}</td>
                      <td className="py-3 px-4 text-sm font-medium text-gray-900">{proc.name}</td>
                      <td className="py-3 px-4 text-sm">
                        <span className={clsx(
                          proc.cpu > 80 ? 'text-red-600' :
                          proc.cpu > 50 ? 'text-yellow-600' : 'text-green-600'
                        )}>
                          {proc.cpu.toFixed(1)}%
                        </span>
                      </td>
                      <td className="py-3 px-4 text-sm">
                        <span className={clsx(
                          proc.memory > 80 ? 'text-red-600' :
                          proc.memory > 50 ? 'text-yellow-600' : 'text-green-600'
                        )}>
                          {proc.memory.toFixed(1)}%
                        </span>
                      </td>
                      <td className="py-3 px-4 text-sm text-gray-600">{proc.status}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default HostDetail;
