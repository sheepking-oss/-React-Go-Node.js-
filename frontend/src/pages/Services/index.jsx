import { useState, useMemo } from 'react';
import {
  Layers,
  Server,
  Plus,
  Edit,
  Trash2,
  Save,
  X,
  Tag,
} from 'lucide-react';
import useStore from '../../store';
import socketService from '../../services/socket';

function Services() {
  const { services, hosts, setServices } = useStore();
  const [showForm, setShowForm] = useState(false);
  const [editingService, setEditingService] = useState(null);
  const [formData, setFormData] = useState({
    name: '',
    description: '',
    host_ids: [],
  });

  const serviceStats = useMemo(() => {
    return services.map(service => {
      const serviceHosts = hosts.filter(h => h.services?.includes(service.name));
      return {
        ...service,
        hostCount: serviceHosts.length,
        hosts: serviceHosts,
        healthyCount: serviceHosts.filter(h => h.status === 'healthy').length,
        warningCount: serviceHosts.filter(h => h.status === 'warning').length,
        criticalCount: serviceHosts.filter(h => h.status === 'critical').length,
      };
    });
  }, [services, hosts]);

  const handleCreate = () => {
    setEditingService(null);
    setFormData({
      name: '',
      description: '',
      host_ids: [],
    });
    setShowForm(true);
  };

  const handleEdit = (service) => {
    setEditingService(service);
    setFormData({
      name: service.name,
      description: service.description || '',
      host_ids: service.host_ids || [],
    });
    setShowForm(true);
  };

  const handleDelete = (serviceId) => {
    if (confirm('确定要删除这个服务吗？')) {
      socketService.emit('delete_service', serviceId, (response) => {
        if (response.success) {
          socketService.emit('get_services', {}, (res) => {
            if (res.success) {
              setServices(res.data);
            }
          });
        }
      });
    }
  };

  const handleSubmit = () => {
    if (editingService) {
      socketService.emit('update_service', {
        serviceId: editingService.id,
        service: formData,
      }, (response) => {
        if (response.success) {
          socketService.emit('get_services', {}, (res) => {
            if (res.success) {
              setServices(res.data);
            }
          });
          setShowForm(false);
        }
      });
    } else {
      socketService.emit('create_service', formData, (response) => {
        if (response.success) {
          socketService.emit('get_services', {}, (res) => {
            if (res.success) {
              setServices(res.data);
            }
          });
          setShowForm(false);
        }
      });
    }
  };

  const statusConfig = {
    healthy: { color: 'bg-status-healthy', text: 'text-green-600', label: '正常' },
    warning: { color: 'bg-status-warning', text: 'text-yellow-600', label: '警告' },
    critical: { color: 'bg-status-critical', text: 'text-red-600', label: '异常' },
    unknown: { color: 'bg-status-unknown', text: 'text-gray-600', label: '未知' },
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="card p-4">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 bg-primary-100 rounded-lg flex items-center justify-center">
              <Layers className="w-6 h-6 text-primary-600" />
            </div>
            <div>
              <p className="text-sm text-gray-600">服务总数</p>
              <p className="text-2xl font-bold text-gray-900">{services.length}</p>
            </div>
          </div>
        </div>

        <div className="card p-4">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 bg-green-100 rounded-lg flex items-center justify-center">
              <Server className="w-6 h-6 text-green-600" />
            </div>
            <div>
              <p className="text-sm text-gray-600">关联主机</p>
              <p className="text-2xl font-bold text-gray-900">
                {serviceStats.reduce((acc, s) => acc + s.hostCount, 0)}
              </p>
            </div>
          </div>
        </div>

        <div className="card p-4">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 bg-green-100 rounded-lg flex items-center justify-center">
              <Layers className="w-6 h-6 text-green-600" />
            </div>
            <div>
              <p className="text-sm text-gray-600">健康服务</p>
              <p className="text-2xl font-bold text-green-600">
                {serviceStats.filter(s => s.criticalCount === 0 && s.warningCount === 0).length}
              </p>
            </div>
          </div>
        </div>
      </div>

      <div className="card">
        <div className="card-header flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Layers className="w-5 h-5 text-primary-600" />
            <h3 className="font-semibold text-gray-900">服务列表</h3>
          </div>
          <button
            onClick={handleCreate}
            className="btn-primary flex items-center gap-2"
          >
            <Plus className="w-4 h-4" />
            新建服务
          </button>
        </div>

        <div className="card-body">
          {serviceStats.length === 0 ? (
            <div className="text-center py-12">
              <Layers className="w-16 h-16 mx-auto mb-4 text-gray-300" />
              <h4 className="text-lg font-medium text-gray-900 mb-2">暂无服务</h4>
              <p className="text-gray-500 mb-4">点击上方按钮创建新的服务</p>
              <button
                onClick={handleCreate}
                className="btn-primary flex items-center gap-2 mx-auto"
              >
                <Plus className="w-4 h-4" />
                创建服务
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-gray-200">
                    <th className="text-left py-3 px-4 text-sm font-medium text-gray-600">服务名称</th>
                    <th className="text-left py-3 px-4 text-sm font-medium text-gray-600">描述</th>
                    <th className="text-left py-3 px-4 text-sm font-medium text-gray-600">关联主机</th>
                    <th className="text-left py-3 px-4 text-sm font-medium text-gray-600">状态</th>
                    <th className="text-left py-3 px-4 text-sm font-medium text-gray-600">健康状况</th>
                    <th className="text-left py-3 px-4 text-sm font-medium text-gray-600">操作</th>
                  </tr>
                </thead>
                <tbody>
                  {serviceStats.map((service) => {
                    let status = 'healthy';
                    if (service.criticalCount > 0) status = 'critical';
                    else if (service.warningCount > 0) status = 'warning';

                    const statusInfo = statusConfig[status];

                    return (
                      <tr key={service.id} className="border-b border-gray-100 hover:bg-gray-50">
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-3">
                            <div className={status === 'critical' ? 'w-10 h-10 bg-red-100 rounded-lg flex items-center justify-center' :
                                           status === 'warning' ? 'w-10 h-10 bg-yellow-100 rounded-lg flex items-center justify-center' :
                                           'w-10 h-10 bg-green-100 rounded-lg flex items-center justify-center'}>
                              <Layers className={status === 'critical' ? 'w-5 h-5 text-red-600' :
                                                  status === 'warning' ? 'w-5 h-5 text-yellow-600' :
                                                  'w-5 h-5 text-green-600'} />
                            </div>
                            <div>
                              <p className="font-medium text-gray-900">{service.name}</p>
                              {service.tags && Object.keys(service.tags).length > 0 && (
                                <div className="flex items-center gap-1 mt-1">
                                  <Tag className="w-3 h-3 text-gray-400" />
                                  {Object.entries(service.tags).map(([key, value]) => (
                                    <span key={key} className="text-xs text-gray-500">
                                      {key}: {value}
                                    </span>
                                  ))}
                                </div>
                              )}
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-4 text-sm text-gray-600">
                          {service.description || '-'}
                        </td>
                        <td className="py-3 px-4">
                          <span className="font-medium text-gray-900">{service.hostCount}</span>
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-2">
                            <span className={statusInfo.color} style={{ width: '8px', height: '8px', borderRadius: '50%', display: 'inline-block' }} />
                            <span className={statusInfo.text}>{statusInfo.label}</span>
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-4">
                            <div className="flex items-center gap-1 text-xs">
                              <span className="w-2 h-2 rounded-full bg-green-500" />
                              <span className="text-gray-600">{service.healthyCount}</span>
                            </div>
                            <div className="flex items-center gap-1 text-xs">
                              <span className="w-2 h-2 rounded-full bg-yellow-500" />
                              <span className="text-gray-600">{service.warningCount}</span>
                            </div>
                            <div className="flex items-center gap-1 text-xs">
                              <span className="w-2 h-2 rounded-full bg-red-500" />
                              <span className="text-gray-600">{service.criticalCount}</span>
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-2">
                            <button
                              onClick={() => handleEdit(service)}
                              className="p-2 text-gray-500 hover:text-primary-600 hover:bg-primary-50 rounded-lg transition-colors"
                              title="编辑"
                            >
                              <Edit className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => handleDelete(service.id)}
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
          <div className="bg-white rounded-xl shadow-xl w-full max-w-md mx-4">
            <div className="p-6 border-b border-gray-200">
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-semibold text-gray-900">
                  {editingService ? '编辑服务' : '新建服务'}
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
                  服务名称 *
                </label>
                <input
                  type="text"
                  className="input"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  placeholder="例如：Web 服务"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  描述
                </label>
                <textarea
                  className="input"
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  rows={2}
                  placeholder="服务描述..."
                />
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

export default Services;
