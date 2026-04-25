import { useState } from 'react';
import {
  AlertTriangle,
  X,
  Check,
  Clock,
  Server,
  Tag,
  MoreHorizontal,
} from 'lucide-react';
import dayjs from 'dayjs';
import relativeTime from 'dayjs/plugin/relativeTime';
import 'dayjs/locale/zh-cn';
import socketService from '../../services/socket';
import clsx from 'clsx';

dayjs.extend(relativeTime);
dayjs.locale('zh-cn');

function AlertCard({ alert, compact = false, onAcknowledge }) {
  const [showMenu, setShowMenu] = useState(false);

  const levelConfig = {
    critical: {
      bg: 'bg-red-50',
      border: 'border-red-200',
      text: 'text-red-800',
      icon: 'text-red-500',
      dot: 'bg-red-500',
      label: '紧急',
      badge: 'bg-red-100 text-red-800',
    },
    warning: {
      bg: 'bg-yellow-50',
      border: 'border-yellow-200',
      text: 'text-yellow-800',
      icon: 'text-yellow-500',
      dot: 'bg-yellow-500',
      label: '警告',
      badge: 'bg-yellow-100 text-yellow-800',
    },
    info: {
      bg: 'bg-blue-50',
      border: 'border-blue-200',
      text: 'text-blue-800',
      icon: 'text-blue-500',
      dot: 'bg-blue-500',
      label: '信息',
      badge: 'bg-blue-100 text-blue-800',
    },
  };

  const statusConfig = {
    active: { label: '活跃', color: 'text-red-600', isActive: true },
    pending: { label: '等待中', color: 'text-yellow-600', isActive: true },
    firing: { label: '触发', color: 'text-red-600', isActive: true },
    ongoing: { label: '持续中', color: 'text-red-600', isActive: true },
    resolving: { label: '恢复中', color: 'text-blue-600', isActive: true },
    resolved: { label: '已恢复', color: 'text-green-600', isActive: false },
    suppressed: { label: '已抑制', color: 'text-gray-600', isActive: false },
  };

  const config = levelConfig[alert.level] || levelConfig.info;
  const statusInfo = statusConfig[alert.status] || statusConfig.active;

  const isActiveStatus = statusInfo.isActive;

  const handleAcknowledge = () => {
    socketService.emit('acknowledge_alert', {
      alertId: alert.id,
      user: 'user',
    }, (response) => {
      if (response.success) {
        onAcknowledge?.(alert.id);
      }
    });
    setShowMenu(false);
  };

  if (compact) {
    return (
      <div className={clsx(
        'p-3 rounded-lg border transition-all',
        config.bg,
        config.border,
        !isActiveStatus && 'opacity-60'
      )}>
        <div className="flex items-start gap-2">
          <div className={clsx(
            'w-8 h-8 rounded flex items-center justify-center flex-shrink-0',
            alert.level === 'critical' ? 'bg-red-200' :
            alert.level === 'warning' ? 'bg-yellow-200' : 'bg-blue-200'
          )}>
            <AlertTriangle className={clsx('w-4 h-4', config.icon)} />
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2">
              <span className={clsx('status-dot', config.dot)} />
              <span className={clsx('text-xs font-medium', config.badge)}>
                {config.label}
              </span>
              <span className={clsx('text-xs', statusInfo.color)}>
                {statusInfo.label}
              </span>
            </div>
            <p className={clsx('text-sm font-medium mt-1 truncate', config.text)}>
              {alert.message}
            </p>
            <div className="flex items-center gap-2 mt-1 text-xs text-gray-500">
              <Server className="w-3 h-3" />
              <span className="truncate">{alert.hostname}</span>
              <span>•</span>
              <Clock className="w-3 h-3" />
              <span>{dayjs(alert.created_at).fromNow()}</span>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={clsx(
      'card transition-all',
      config.bg,
      config.border,
      isActiveStatus && alert.level === 'critical' && 'animate-pulse-slow'
    )}>
      <div className="p-4">
        <div className="flex items-start justify-between">
          <div className="flex items-start gap-3">
            <div className={clsx(
              'w-10 h-10 rounded-lg flex items-center justify-center flex-shrink-0',
              alert.level === 'critical' ? 'bg-red-200' :
              alert.level === 'warning' ? 'bg-yellow-200' : 'bg-blue-200'
            )}>
              <AlertTriangle className={clsx('w-5 h-5', config.icon)} />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 mb-1">
                <span className={clsx('status-dot', config.dot)} />
                <span className={clsx('badge', config.badge)}>
                  {config.label}
                </span>
                <span className={clsx('text-sm font-medium', statusInfo.color)}>
                  {statusInfo.label}
                </span>
                {alert.acknowledged && (
                  <span className="badge bg-gray-100 text-gray-600">
                    <Check className="w-3 h-3 mr-1" />
                    已确认
                  </span>
                )}
              </div>
              <h4 className={clsx('font-semibold text-lg', config.text)}>
                {alert.message}
              </h4>
              <p className="text-sm text-gray-600 mt-1">
                当前值: <span className="font-medium">{alert.value.toFixed(2)}%</span>
                {' • '}
                阈值: <span className="font-medium">{alert.threshold}%</span>
              </p>
            </div>
          </div>

          <div className="relative">
            <button
              onClick={() => setShowMenu(!showMenu)}
              className="p-2 hover:bg-white/50 rounded-lg transition-colors"
            >
              <MoreHorizontal className="w-5 h-5 text-gray-500" />
            </button>

            {showMenu && (
              <>
                <div
                  className="fixed inset-0 z-10"
                  onClick={() => setShowMenu(false)}
                />
                <div className="absolute right-0 top-full mt-1 w-48 bg-white rounded-lg shadow-lg border z-20 overflow-hidden">
                  {!alert.acknowledged && isActiveStatus && (
                    <button
                      onClick={handleAcknowledge}
                      className="w-full px-4 py-2 text-left text-sm hover:bg-gray-50 flex items-center gap-2"
                    >
                      <Check className="w-4 h-4 text-green-500" />
                      确认告警
                    </button>
                  )}
                </div>
              </>
            )}
          </div>
        </div>

        <div className="mt-4 pt-4 border-t border-white/50 grid grid-cols-2 md:grid-cols-4 gap-4">
          <div>
            <div className="flex items-center gap-1 text-xs text-gray-500 mb-1">
              <Server className="w-3 h-3" />
              主机
            </div>
            <p className="text-sm font-medium text-gray-900">{alert.hostname}</p>
          </div>
          <div>
            <div className="flex items-center gap-1 text-xs text-gray-500 mb-1">
              <Clock className="w-3 h-3" />
              触发时间
            </div>
            <p className="text-sm font-medium text-gray-900">
              {dayjs(alert.created_at).format('YYYY-MM-DD HH:mm:ss')}
            </p>
          </div>
          {alert.resolved_at && (
            <div>
              <div className="flex items-center gap-1 text-xs text-gray-500 mb-1">
                <X className="w-3 h-3" />
                恢复时间
              </div>
              <p className="text-sm font-medium text-gray-900">
                {dayjs(alert.resolved_at).format('YYYY-MM-DD HH:mm:ss')}
              </p>
            </div>
          )}
          {alert.duration && (
            <div>
              <div className="flex items-center gap-1 text-xs text-gray-500 mb-1">
                <Clock className="w-3 h-3" />
                持续时间
              </div>
              <p className="text-sm font-medium text-gray-900">
                {alert.duration}
              </p>
            </div>
          )}
        </div>

        {alert.tags && Object.keys(alert.tags).length > 0 && (
          <div className="mt-4 pt-4 border-t border-white/50">
            <div className="flex items-center gap-1 text-xs text-gray-500 mb-2">
              <Tag className="w-3 h-3" />
              标签
            </div>
            <div className="flex flex-wrap gap-2">
              {Object.entries(alert.tags).map(([key, value]) => (
                <span
                  key={key}
                  className="px-2 py-1 bg-white/50 text-gray-700 text-xs rounded"
                >
                  {key}: {value}
                </span>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default AlertCard;
