import { useState, useMemo } from 'react';
import {
  FolderTree,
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

function HostGroups() {
  const { hostGroups, hosts, setHostGroups } = useStore();
  const [showForm, setShowForm] = useState(false);
  const [editingGroup, setEditingGroup] = useState(null);
  const [formData, setFormData] = useState({
    name: '',
    description: '',
    host_ids: [],
  });

  const groupStats = useMemo(() => {
    return hostGroups.map(group => {
      const groupHosts = hosts.filter(h => h.group === group.name);
      return {
        ...group,
        hostCount: groupHosts.length,
        hosts: groupHosts,
        healthyCount: groupHosts.filter(h => h.status === 'healthy').length,
        warningCount: groupHosts.filter(h => h.status === 'warning').length,
        criticalCount: groupHosts.filter(h => h.status === 'critical').length,
      };
    });
  }, [hostGroups, hosts]);

  const handleCreate = () => {
    setEditingGroup(null);
    setFormData({
      name: '',
      description: '',
      host_ids: [],
    });
    setShowForm(true);
  };

  const handleEdit = (group) => {
    setEditingGroup(group);
    setFormData({
      name: group.name,
      description: group.description || '',
      host_ids: group.host_ids || [],
    });
    setShowForm(true);
  };

  const handleDelete = (groupId) => {
    if (confirm('确定要删除这个主机分组吗？')) {
      socketService.emit('delete_host_group', groupId, (response) => {
        if (response.success) {
          socketService.emit('get_host_groups', {}, (res) => {
            if (res.success) {
              setHostGroups(res.data);
            }
          });
        }
      });
    }
  };

  const handleSubmit = () => {
    if (editingGroup) {
      socketService.emit('update_host_group', {
        groupId: editingGroup.id,
        group: formData,
      }, (response) => {
        if (response.success) {
          socketService.emit('get_host_groups', {}, (res) => {
            if (res.success) {
              setHostGroups(res.data);
            }
          });
          setShowForm(false);
        }
      });
    } else {
      socketService.emit('create_host_group', formData, (response) => {
        if (response.success) {
          socketService.emit('get_host_groups', {}, (res) => {
            if (res.success) {
              setHostGroups(res.data);
            }
          });
          setShowForm(false);
        }
      });
    }
  };

  const totalHosts = hosts.length;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="card p-4">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 bg-primary-100 rounded-lg flex items-center justify-center">
              <FolderTree className="w-6 h-6 text-primary-600" />
            </div>
            <div>
              <p className="text-sm text-gray-600">分组总数</p>
              <p className="text-2xl font-bold text-gray-900">{hostGroups.length}</p>
            </div>
          </div>
        </div>

        <div className="card p-4">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 bg-green-100 rounded-lg flex items-center justify-center">
              <Server className="w-6 h-6 text-green-600" />
            </div>
            <div>
              <p className="text-sm text-gray-600">主机总数</p>
              <p className="text-2xl font-bold text-gray-900">{totalHosts}</p>
            </div>
          </div>
        </div>

        <div className="card p-4">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 bg-green-100 rounded-lg flex items-center justify-center">
              <Server className="w-6 h-6 text-green-600" />
            </div>
            <div>
              <p className="text-sm text-gray-600">平均每分组</p>
              <p className="text-2xl font-bold text-gray-900">
                {hostGroups.length > 0 ? (totalHosts / hostGroups.length).toFixed(1) : 0}
              </p>
            </div>
          </div>
        </div>
      </div>

      <div className="card">
        <div className="card-header flex items-center justify-between">
          <div className="flex items-center gap-2">
            <FolderTree className="w-5 h-5 text-primary-600" />
            <h3 className="font-semibold text-gray-900">主机分组</h3>
          </div>
          <button
            onClick={handleCreate}
            className="btn-primary flex items-center gap-2"
          >
            <Plus className="w-4 h-4" />
            新建分组
          </button>
        </div>

        <div className="card-body">
          {groupStats.length === 0 ? (
            <div className="text-center py-12">
              <FolderTree className="w-16 h-16 mx-auto mb-4 text-gray-300" />
              <h4 className="text-lg font-medium text-gray-900 mb-2">暂无主机分组</h4>
              <p className="text-gray-500 mb-4">点击上方按钮创建新的主机分组</p>
              <button
                onClick={handleCreate}
                className="btn-primary flex items-center gap-2 mx-auto"
              >
                <Plus className="w-4 h-4" />
                创建分组
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {groupStats.map((group) => (
                <div key={group.id} className="border border-gray-200 rounded-lg p-4 hover:shadow-md transition-shadow">
                  <div className="flex items-start justify-between mb-3">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 bg-primary-100 rounded-lg flex items-center justify-center">
                        <FolderTree className="w-5 h-5 text-primary-600" />
                      </div>
                      <div>
                        <h4 className="font-semibold text-gray-900">{group.name}</h4>
                        {group.description && (
                          <p className="text-sm text-gray-500">{group.description}</p>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => handleEdit(group)}
                        className="p-1.5 text-gray-400 hover:text-primary-600 hover:bg-primary-50 rounded transition-colors"
                      >
                        <Edit className="w-4 h-4" />
                      </button>
                      {group.id !== 'default' && (
                        <button
                          onClick={() => handleDelete(group.id)}
                          className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="mb-3">
                    <div className="flex items-center justify-between text-sm mb-1">
                      <span className="text-gray-500">主机数量</span>
                      <span className="font-medium text-gray-900">{group.hostCount}</span>
                    </div>
                    {group.hostCount > 0 && (
                      <div className="flex h-2 rounded-full overflow-hidden bg-gray-100">
                        {group.healthyCount > 0 && (
                          <div
                            className="bg-green-500"
                            style={{ width: `${(group.healthyCount / group.hostCount) * 100}%` }}
                          />
                        )}
                        {group.warningCount > 0 && (
                          <div
                            className="bg-yellow-500"
                            style={{ width: `${(group.warningCount / group.hostCount) * 100}%` }}
                          />
                        )}
                        {group.criticalCount > 0 && (
                          <div
                            className="bg-red-500"
                            style={{ width: `${(group.criticalCount / group.hostCount) * 100}%` }}
                          />
                        )}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-4 text-xs">
                    <div className="flex items-center gap-1">
                      <span className="w-2 h-2 rounded-full bg-green-500" />
                      <span className="text-gray-600">正常: {group.healthyCount}</span>
                    </div>
                    <div className="flex items-center gap-1">
                      <span className="w-2 h-2 rounded-full bg-yellow-500" />
                      <span className="text-gray-600">警告: {group.warningCount}</span>
                    </div>
                    <div className="flex items-center gap-1">
                      <span className="w-2 h-2 rounded-full bg-red-500" />
                      <span className="text-gray-600">异常: {group.criticalCount}</span>
                    </div>
                  </div>
                </div>
              ))}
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
                  {editingGroup ? '编辑主机分组' : '新建主机分组'}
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
                  分组名称 *
                </label>
                <input
                  type="text"
                  className="input"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  placeholder="例如：生产环境"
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
                  placeholder="分组描述..."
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

export default HostGroups;
