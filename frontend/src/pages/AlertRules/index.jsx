import { useState, useMemo } from 'react';
import {
  Settings,
  Plus,
  Edit,
  Trash2,
  ToggleLeft,
  ToggleRight,
  Save,
  X,
  Clock,
  AlertTriangle,
  Cpu,
  MemoryStick,
  HardDrive,
  Activity,
} from 'lucide-react';
import useStore from '../../store';
import socketService from '../../services/socket';
import clsx from 'clsx';

function AlertRules() {
  const { alertRules, addAlertRule, updateAlertRule, removeAlertRule } = useStore();
  const [showForm, setShowForm] = useState(false);
  const [editingRule, setEditingRule] = useState(null);
  const [formData, setFormData] = useState({
    name: '',
    type: 'cpu',
    level: 'warning',
    threshold: 80,
    duration: 30,
    enabled: true,
    description: '',
  });

  const typeConfig = {
    cpu: { label: 'CPU', icon: Cpu, color: 'text-blue-600', bg: 'bg-blue-100' },
    memory: { label: '内存', icon: MemoryStick, color: 'text-purple-600', bg: 'bg-purple-100' },
    disk: { label: '磁盘', icon: HardDrive, color: 'text-green-600', bg: 'bg-green-100' },
    network: { label: '网络', icon: Activity, color: 'text-orange-600', bg: 'bg-orange-100' },
  };

  const levelConfig = {
    critical: { label: '紧急', color: 'text-red-600', bg: 'bg-red-100', badge: 'badge-critical' },
    warning: { label: '警告', color: 'text-yellow-600', bg: 'bg-yellow-100', badge: 'badge-warning' },
    info: { label: '信息', color: 'text-blue-600', bg: 'bg-blue-100', badge: 'badge-info' },
  };

  const sortedRules = useMemo(() => {
    const priority = { critical: 3, warning: 2, info: 1 };
    return [...alertRules].sort((a, b) => {
      if (priority[a.level] !== priority[b.level]) {
        return priority[b.level] - priority[a.level];
      }
      return a.name.localeCompare(b.name);
    });
  }, [alertRules]);

  const handleCreate = () => {
    setEditingRule(null);
    setFormData({
      name: '',
      type: 'cpu',
      level: 'warning',
      threshold: 80,
      duration: 30,
      enabled: true,
      description: '',
    });
    setShowForm(true);
  };

  const handleEdit = (rule) => {
    setEditingRule(rule);
    setFormData({ ...rule });
    setShowForm(true);
  };

  const handleDelete = (ruleId) => {
    if (confirm('确定要删除这个告警规则吗？')) {
      socketService.emit('delete_alert_rule', ruleId, (response) => {
        if (response.success) {
          removeAlertRule(ruleId);
        }
      });
    }
  };

  const handleToggle = (rule) => {
    const updatedRule = { ...rule, enabled: !rule.enabled };
    socketService.emit('update_alert_rule', {
      ruleId: rule.id,
      rule: updatedRule,
    }, (response) => {
      if (response.success) {
        updateAlertRule(rule.id, { enabled: !rule.enabled });
      }
    });
  };

  const handleSubmit = () => {
    if (editingRule) {
      socketService.emit('update_alert_rule', {
        ruleId: editingRule.id,
        rule: formData,
      }, (response) => {
        if (response.success) {
          updateAlertRule(editingRule.id, formData);
          setShowForm(false);
        }
      });
    } else {
      socketService.emit('create_alert_rule', formData, (response) => {
        if (response.success) {
          addAlertRule(response.data.data);
          setShowForm(false);
        }
      });
    }
  };

  const stats = useMemo(() => ({
    total: alertRules.length,
    enabled: alertRules.filter(r => r.enabled).length,
    disabled: alertRules.filter(r => !r.enabled).length,
  }), [alertRules]);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="card p-4">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 bg-primary-100 rounded-lg flex items-center justify-center">
              <Settings className="w-6 h-6 text-primary-600" />
            </div>
            <div>
              <p className="text-sm text-gray-600">规则总数</p>
              <p className="text-2xl font-bold text-gray-900">{stats.total}</p>
            </div>
          </div>
        </div>

        <div className="card p-4">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 bg-green-100 rounded-lg flex items-center justify-center">
              <ToggleRight className="w-6 h-6 text-green-600" />
            </div>
            <div>
              <p className="text-sm text-gray-600">已启用</p>
              <p className="text-2xl font-bold text-green-600">{stats.enabled}</p>
            </div>
          </div>
        </div>

        <div className="card p-4">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 bg-gray-100 rounded-lg flex items-center justify-center">
              <ToggleLeft className="w-6 h-6 text-gray-500" />
            </div>
            <div>
              <p className="text-sm text-gray-600">已禁用</p>
              <p className="text-2xl font-bold text-gray-500">{stats.disabled}</p>
            </div>
          </div>
        </div>
      </div>

      <div className="card">
        <div className="card-header flex items-center justify-between">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-5 h-5 text-primary-600" />
            <h3 className="font-semibold text-gray-900">告警规则</h3>
          </div>
          <button
            onClick={handleCreate}
            className="btn-primary flex items-center gap-2"
          >
            <Plus className="w-4 h-4" />
            新建规则
          </button>
        </div>

        <div className="card-body">
          {sortedRules.length === 0 ? (
            <div className="text-center py-12">
              <Settings className="w-16 h-16 mx-auto mb-4 text-gray-300" />
              <h4 className="text-lg font-medium text-gray-900 mb-2">暂无告警规则</h4>
              <p className="text-gray-500 mb-4">点击上方按钮创建新的告警规则</p>
              <button
                onClick={handleCreate}
                className="btn-primary flex items-center gap-2 mx-auto"
              >
                <Plus className="w-4 h-4" />
                创建规则
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-gray-200">
                    <th className="text-left py-3 px-4 text-sm font-medium text-gray-600">规则名称</th>
                    <th className="text-left py-3 px-4 text-sm font-medium text-gray-600">类型</th>
                    <th className="text-left py-3 px-4 text-sm font-medium text-gray-600">等级</th>
                    <th className="text-left py-3 px-4 text-sm font-medium text-gray-600">阈值</th>
                    <th className="text-left py-3 px-4 text-sm font-medium text-gray-600">持续时间</th>
                    <th className="text-left py-3 px-4 text-sm font-medium text-gray-600">状态</th>
                    <th className="text-left py-3 px-4 text-sm font-medium text-gray-600">操作</th>
                  </tr>
                </thead>
                <tbody>
                  {sortedRules.map((rule) => {
                    const typeInfo = typeConfig[rule.type] || typeConfig.cpu;
                    const levelInfo = levelConfig[rule.level] || levelConfig.warning;
                    const TypeIcon = typeInfo.icon;

                    return (
                      <tr
                        key={rule.id}
                        className={clsx(
                          'border-b border-gray-100 hover:bg-gray-50',
                          !rule.enabled && 'opacity-60'
                        )}
                      >
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-2">
                            <div className={clsx('w-8 h-8 rounded flex items-center justify-center', typeInfo.bg)}>
                              <TypeIcon className={clsx('w-4 h-4', typeInfo.color)} />
                            </div>
                            <div>
                              <p className="font-medium text-gray-900">{rule.name}</p>
                              {rule.description && (
                                <p className="text-xs text-gray-500">{rule.description}</p>
                              )}
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <span className={clsx('badge', typeInfo.bg, typeInfo.color)}>
                            {typeInfo.label}
                          </span>
                        </td>
                        <td className="py-3 px-4">
                          <span className={clsx('badge', levelInfo.badge)}>
                            {levelInfo.label}
                          </span>
                        </td>
                        <td className="py-3 px-4">
                          <span className="font-medium text-gray-900">{rule.threshold}%</span>
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-1 text-gray-600">
                            <Clock className="w-4 h-4" />
                            <span>{rule.duration} 秒</span>
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <button
                            onClick={() => handleToggle(rule)}
                            className="relative inline-flex h-6 w-11 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none"
                            style={{
                              backgroundColor: rule.enabled ? '#10b981' : '#d1d5db'
                            }}
                          >
                            <span
                              className={clsx(
                                'pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out',
                                rule.enabled ? 'translate-x-5' : 'translate-x-0'
                              )}
                            />
                          </button>
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-2">
                            <button
                              onClick={() => handleEdit(rule)}
                              className="p-2 text-gray-500 hover:text-primary-600 hover:bg-primary-50 rounded-lg transition-colors"
                              title="编辑"
                            >
                              <Edit className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => handleDelete(rule.id)}
                              className="p-2 text-gray-500 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                              title="删除"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {showForm && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-lg mx-4">
            <div className="p-6 border-b border-gray-200">
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-semibold text-gray-900">
                  {editingRule ? '编辑告警规则' : '新建告警规则'}
                </h3>
                <button
                  onClick={() => setShowForm(false)}
                  className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
                >
                  <X className="w-5 h-5 text-gray-500" />
                </button>
              </div>
            </div>

            <div className="p-6 space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  规则名称 *
                </label>
                <input
                  type="text"
                  className="input"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  placeholder="例如：CPU 使用率过高"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    指标类型 *
                  </label>
                  <select
                    className="select"
                    value={formData.type}
                    onChange={(e) => setFormData({ ...formData, type: e.target.value })}
                  >
                    <option value="cpu">CPU</option>
                    <option value="memory">内存</option>
                    <option value="disk">磁盘</option>
                    <option value="network">网络</option>
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    告警等级 *
                  </label>
                  <select
                    className="select"
                    value={formData.level}
                    onChange={(e) => setFormData({ ...formData, level: e.target.value })}
                  >
                    <option value="info">信息</option>
                    <option value="warning">警告</option>
                    <option value="critical">紧急</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    阈值 (%) *
                  </label>
                  <input
                    type="number"
                    className="input"
                    value={formData.threshold}
                    onChange={(e) => setFormData({ ...formData, threshold: parseFloat(e.target.value) })}
                    min="0"
                    max="100"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    持续时间 (秒) *
                  </label>
                  <input
                    type="number"
                    className="input"
                    value={formData.duration}
                    onChange={(e) => setFormData({ ...formData, duration: parseInt(e.target.value) })}
                    min="0"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  描述
                </label>
                <textarea
                  className="input"
                  value={formData.description || ''}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  rows={2}
                  placeholder="规则描述..."
                />
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="checkbox"
                  id="enabled"
                  checked={formData.enabled}
                  onChange={(e) => setFormData({ ...formData, enabled: e.target.checked })}
                  className="w-4 h-4 text-primary-600 rounded"
                />
                <label htmlFor="enabled" className="text-sm text-gray-700">
                  启用此规则
                </label>
              </div>
            </div>

            <div className="p-6 border-t border-gray-200 flex items-center justify-end gap-3">
              <button
                onClick={() => setShowForm(false)}
                className="btn-secondary"
              >
                取消
              </button>
              <button
                onClick={handleSubmit}
                className="btn-primary flex items-center gap-2"
              >
                <Save className="w-4 h-4" />
                保存
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default AlertRules;
