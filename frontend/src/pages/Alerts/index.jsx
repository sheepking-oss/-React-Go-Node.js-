import { useState, useMemo } from 'react';
import {
  AlertTriangle,
  CheckCircle,
  Clock,
  Filter,
  RefreshCw,
  Check,
  Trash2,
} from 'lucide-react';
import useStore from '../../store';
import AlertCard from '../../components/AlertCard';
import socketService from '../../services/socket';
import clsx from 'clsx';

function Alerts() {
  const { activeAlerts, alertCounts, acknowledgeAlert } = useStore();
  const [filterLevel, setFilterLevel] = useState('all');
  const [filterStatus, setFilterStatus] = useState('active');

  const filteredAlerts = useMemo(() => {
    let result = [...activeAlerts];

    if (filterLevel !== 'all') {
      result = result.filter(a => a.level === filterLevel);
    }

    if (filterStatus === 'acknowledged') {
      result = result.filter(a => a.acknowledged);
    } else if (filterStatus === 'unacknowledged') {
      result = result.filter(a => !a.acknowledged);
    }

    return result.sort((a, b) => {
      const levelPriority = { critical: 3, warning: 2, info: 1 };
      if (levelPriority[a.level] !== levelPriority[b.level]) {
        return levelPriority[b.level] - levelPriority[a.level];
      }
      return new Date(b.created_at) - new Date(a.created_at);
    });
  }, [activeAlerts, filterLevel, filterStatus]);

  const unacknowledged = useMemo(() => ({
    critical: activeAlerts.filter(a => a.level === 'critical' && !a.acknowledged).length,
    warning: activeAlerts.filter(a => a.level === 'warning' && !a.acknowledged).length,
    info: activeAlerts.filter(a => a.level === 'info' && !a.acknowledged).length,
  }), [activeAlerts]);

  const handleAcknowledgeAll = (level) => {
    const alertsToAck = activeAlerts.filter(
      a => a.level === level && !a.acknowledged
    );
    alertsToAck.forEach(alert => {
      socketService.emit('acknowledge_alert', {
        alertId: alert.id,
        user: 'user',
      });
    });
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className={clsx(
          'card p-4',
          unacknowledged.critical > 0 ? 'border-red-300' : ''
        )}>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className={clsx(
                'w-12 h-12 rounded-lg flex items-center justify-center',
                unacknowledged.critical > 0 ? 'bg-red-100' : 'bg-gray-100'
              )}>
                <AlertTriangle className={clsx(
                  'w-6 h-6',
                  unacknowledged.critical > 0 ? 'text-red-600' : 'text-gray-400'
                )} />
              </div>
              <div>
                <p className="text-sm text-gray-600">紧急告警</p>
                <p className={clsx(
                  'text-2xl font-bold',
                  unacknowledged.critical > 0 ? 'text-red-600' : 'text-gray-900'
                )}>
                  {unacknowledged.critical}
                </p>
              </div>
            </div>
            {unacknowledged.critical > 0 && (
              <button
                onClick={() => handleAcknowledgeAll('critical')}
                className="btn-secondary text-sm"
              >
                全部确认
              </button>
            )}
          </div>
        </div>

        <div className={clsx(
          'card p-4',
          unacknowledged.warning > 0 ? 'border-yellow-300' : ''
        )}>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className={clsx(
                'w-12 h-12 rounded-lg flex items-center justify-center',
                unacknowledged.warning > 0 ? 'bg-yellow-100' : 'bg-gray-100'
              )}>
                <Clock className={clsx(
                  'w-6 h-6',
                  unacknowledged.warning > 0 ? 'text-yellow-600' : 'text-gray-400'
                )} />
              </div>
              <div>
                <p className="text-sm text-gray-600">警告</p>
                <p className={clsx(
                  'text-2xl font-bold',
                  unacknowledged.warning > 0 ? 'text-yellow-600' : 'text-gray-900'
                )}>
                  {unacknowledged.warning}
                </p>
              </div>
            </div>
            {unacknowledged.warning > 0 && (
              <button
                onClick={() => handleAcknowledgeAll('warning')}
                className="btn-secondary text-sm"
              >
                全部确认
              </button>
            )}
          </div>
        </div>

        <div className="card p-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-lg bg-green-100 flex items-center justify-center">
                <CheckCircle className="w-6 h-6 text-green-600" />
              </div>
              <div>
                <p className="text-sm text-gray-600">已确认</p>
                <p className="text-2xl font-bold text-gray-900">
                  {activeAlerts.filter(a => a.acknowledged).length}
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="card">
        <div className="card-header flex items-center justify-between">
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-5 h-5 text-primary-600" />
              <h3 className="font-semibold text-gray-900">告警列表</h3>
              <span className="px-2 py-0.5 bg-primary-100 text-primary-700 text-xs rounded-full">
                {filteredAlerts.length}
              </span>
            </div>

            <div className="flex items-center gap-2 ml-8">
              <Filter className="w-4 h-4 text-gray-400" />
              <select
                className="select text-sm"
                value={filterLevel}
                onChange={(e) => setFilterLevel(e.target.value)}
              >
                <option value="all">全部等级</option>
                <option value="critical">紧急</option>
                <option value="warning">警告</option>
                <option value="info">信息</option>
              </select>
              <select
                className="select text-sm"
                value={filterStatus}
                onChange={(e) => setFilterStatus(e.target.value)}
              >
                <option value="active">全部状态</option>
                <option value="unacknowledged">未确认</option>
                <option value="acknowledged">已确认</option>
              </select>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button className="btn-secondary flex items-center gap-2">
              <RefreshCw className="w-4 h-4" />
              刷新
            </button>
          </div>
        </div>

        <div className="card-body">
          {filteredAlerts.length === 0 ? (
            <div className="text-center py-12">
              <CheckCircle className="w-16 h-16 mx-auto mb-4 text-green-300" />
              <h4 className="text-lg font-medium text-gray-900 mb-2">
                {filterStatus === 'active' ? '暂无活跃告警' : 
                 filterStatus === 'acknowledged' ? '暂无已确认告警' : '暂无未确认告警'}
              </h4>
              <p className="text-gray-500">系统运行正常</p>
            </div>
          ) : (
            <div className="space-y-4">
              {filteredAlerts.map((alert) => (
                <AlertCard
                  key={alert.id}
                  alert={alert}
                  onAcknowledge={(id) => acknowledgeAlert(id)}
                />
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="card">
        <div className="card-header">
          <h3 className="font-semibold text-gray-900">告警统计</h3>
        </div>
        <div className="card-body">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="text-center p-4 bg-red-50 rounded-lg">
              <p className="text-sm text-gray-600 mb-1">紧急告警</p>
              <p className="text-3xl font-bold text-red-600">{alertCounts.critical}</p>
            </div>
            <div className="text-center p-4 bg-yellow-50 rounded-lg">
              <p className="text-sm text-gray-600 mb-1">警告</p>
              <p className="text-3xl font-bold text-yellow-600">{alertCounts.warning}</p>
            </div>
            <div className="text-center p-4 bg-blue-50 rounded-lg">
              <p className="text-sm text-gray-600 mb-1">信息</p>
              <p className="text-3xl font-bold text-blue-600">{alertCounts.info}</p>
            </div>
            <div className="text-center p-4 bg-gray-50 rounded-lg">
              <p className="text-sm text-gray-600 mb-1">总计</p>
              <p className="text-3xl font-bold text-gray-900">
                {alertCounts.critical + alertCounts.warning + alertCounts.info}
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default Alerts;
