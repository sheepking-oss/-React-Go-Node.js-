import { useMemo } from 'react';
import { Server, Cpu, MemoryStick, HardDrive, ChevronRight } from 'lucide-react';
import useStore from '../../store';
import clsx from 'clsx';

function HostCard({ host, onClick }) {
  const { getLatestMetrics } = useStore();
  const metrics = useMemo(() => getLatestMetrics(host.id), [host.id, getLatestMetrics]);

  const statusConfig = {
    healthy: { color: 'bg-status-healthy', text: 'text-green-600', label: '正常' },
    warning: { color: 'bg-status-warning', text: 'text-yellow-600', label: '警告' },
    critical: { color: 'bg-status-critical', text: 'text-red-600', label: '异常' },
    unknown: { color: 'bg-status-unknown', text: 'text-gray-600', label: '未知' },
  };

  const status = statusConfig[host.status] || statusConfig.unknown;

  return (
    <div
      onClick={onClick}
      className={clsx(
        'card p-4 cursor-pointer transition-all hover:shadow-md hover:border-primary-300',
        host.status === 'critical' && 'border-red-300',
        host.status === 'warning' && 'border-yellow-300'
      )}
    >
      <div className="flex items-start justify-between mb-3">
        <div className="flex items-center gap-3">
          <div className={clsx(
            'w-10 h-10 rounded-lg flex items-center justify-center',
            host.status === 'critical' ? 'bg-red-100' :
            host.status === 'warning' ? 'bg-yellow-100' : 'bg-green-100'
          )}>
            <Server className={clsx(
              'w-5 h-5',
              host.status === 'critical' ? 'text-red-600' :
              host.status === 'warning' ? 'text-yellow-600' : 'text-green-600'
            )} />
          </div>
          <div>
            <h4 className="font-semibold text-gray-900">{host.hostname}</h4>
            <p className="text-sm text-gray-500">{host.ip}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className={clsx('status-dot', status.color)} />
          <span className={clsx('text-sm font-medium', status.text)}>{status.label}</span>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-3">
        <div className="text-center">
          <div className="flex items-center justify-center gap-1 mb-1">
            <Cpu className="w-4 h-4 text-blue-500" />
            <span className="text-xs text-gray-500">CPU</span>
          </div>
          <div className="relative h-2 bg-gray-200 rounded-full overflow-hidden">
            <div
              className={clsx(
                'h-full rounded-full transition-all',
                (metrics?.cpu?.total_percent || 0) > 80 ? 'bg-red-500' :
                (metrics?.cpu?.total_percent || 0) > 60 ? 'bg-yellow-500' : 'bg-blue-500'
              )}
              style={{ width: `${Math.min(metrics?.cpu?.total_percent || 0, 100)}%` }}
            />
          </div>
          <p className="text-xs text-gray-600 mt-1">
            {metrics?.cpu?.total_percent ? `${metrics.cpu.total_percent.toFixed(1)}%` : '--'}
          </p>
        </div>

        <div className="text-center">
          <div className="flex items-center justify-center gap-1 mb-1">
            <MemoryStick className="w-4 h-4 text-purple-500" />
            <span className="text-xs text-gray-500">内存</span>
          </div>
          <div className="relative h-2 bg-gray-200 rounded-full overflow-hidden">
            <div
              className={clsx(
                'h-full rounded-full transition-all',
                (metrics?.memory?.used_percent || 0) > 85 ? 'bg-red-500' :
                (metrics?.memory?.used_percent || 0) > 70 ? 'bg-yellow-500' : 'bg-purple-500'
              )}
              style={{ width: `${Math.min(metrics?.memory?.used_percent || 0, 100)}%` }}
            />
          </div>
          <p className="text-xs text-gray-600 mt-1">
            {metrics?.memory?.used_percent ? `${metrics.memory.used_percent.toFixed(1)}%` : '--'}
          </p>
        </div>

        <div className="text-center">
          <div className="flex items-center justify-center gap-1 mb-1">
            <HardDrive className="w-4 h-4 text-green-500" />
            <span className="text-xs text-gray-500">磁盘</span>
          </div>
          <div className="relative h-2 bg-gray-200 rounded-full overflow-hidden">
            <div
              className={clsx(
                'h-full rounded-full transition-all',
                ((metrics?.disk?.[0]?.used_percent) || 0) > 90 ? 'bg-red-500' :
                ((metrics?.disk?.[0]?.used_percent) || 0) > 80 ? 'bg-yellow-500' : 'bg-green-500'
              )}
              style={{ width: `${Math.min(metrics?.disk?.[0]?.used_percent || 0, 100)}%` }}
            />
          </div>
          <p className="text-xs text-gray-600 mt-1">
            {metrics?.disk?.[0]?.used_percent ? `${metrics.disk[0].used_percent.toFixed(1)}%` : '--'}
          </p>
        </div>
      </div>

      <div className="mt-3 pt-3 border-t border-gray-100 flex items-center justify-between">
        <div className="flex items-center gap-2">
          {host.group && (
            <span className="px-2 py-0.5 bg-gray-100 text-gray-600 text-xs rounded">
              {host.group}
            </span>
          )}
          {host.services?.slice(0, 2).map((service, idx) => (
            <span key={idx} className="px-2 py-0.5 bg-blue-50 text-blue-600 text-xs rounded">
              {service}
            </span>
          ))}
          {host.services?.length > 2 && (
            <span className="text-xs text-gray-500">+{host.services.length - 2}</span>
          )}
        </div>
        <ChevronRight className="w-4 h-4 text-gray-400" />
      </div>
    </div>
  );
}

export default HostCard;
