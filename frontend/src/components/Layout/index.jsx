import { Outlet, NavLink, useNavigate, useLocation } from 'react-router-dom';
import {
  LayoutDashboard,
  Server,
  AlertTriangle,
  Settings,
  FolderTree,
  Layers,
  Wifi,
  WifiOff,
  RefreshCw,
  Bell,
  BellRing,
} from 'lucide-react';
import useStore from '../../store';
import clsx from 'clsx';

function Layout() {
  const navigate = useNavigate();
  const location = useLocation();
  const {
    wsConnected,
    wsReconnecting,
    hostCounts,
    activeAlerts,
    notificationEnabled,
    setNotificationEnabled,
  } = useStore();

  const criticalAlerts = activeAlerts.filter(a => a.level === 'critical' && !a.acknowledged).length;
  const warningAlerts = activeAlerts.filter(a => a.level === 'warning' && !a.acknowledged).length;

  const navItems = [
    {
      path: '/dashboard',
      label: '监控大盘',
      icon: LayoutDashboard,
    },
    {
      path: '/alerts',
      label: '告警中心',
      icon: AlertTriangle,
      badge: criticalAlerts + warningAlerts > 0 ? criticalAlerts + warningAlerts : null,
      badgeType: criticalAlerts > 0 ? 'critical' : 'warning',
    },
    {
      path: '/alert-rules',
      label: '告警规则',
      icon: Settings,
    },
    {
      path: '/host-groups',
      label: '主机分组',
      icon: FolderTree,
    },
    {
      path: '/services',
      label: '服务管理',
      icon: Layers,
    },
  ];

  return (
    <div className="flex h-screen bg-gray-50">
      <aside className="w-64 bg-gray-900 text-white flex flex-col">
        <div className="p-4 border-b border-gray-700">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-primary-600 rounded-lg flex items-center justify-center">
              <Server className="w-6 h-6" />
            </div>
            <div>
              <h1 className="font-bold text-lg">监控平台</h1>
              <p className="text-xs text-gray-400">Monitor Platform</p>
            </div>
          </div>
        </div>

        <div className="px-4 py-3 border-b border-gray-700">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              {wsConnected ? (
                <>
                  <Wifi className="w-4 h-4 text-green-400" />
                  <span className="text-sm text-green-400">已连接</span>
                </>
              ) : wsReconnecting ? (
                <>
                  <RefreshCw className="w-4 h-4 text-yellow-400 animate-spin" />
                  <span className="text-sm text-yellow-400">重连中...</span>
                </>
              ) : (
                <>
                  <WifiOff className="w-4 h-4 text-red-400" />
                  <span className="text-sm text-red-400">已断开</span>
                </>
              )}
            </div>
            <button
              onClick={() => setNotificationEnabled(!notificationEnabled)}
              className="p-1 hover:bg-gray-700 rounded transition-colors"
              title={notificationEnabled ? '关闭通知' : '开启通知'}
            >
              {notificationEnabled ? (
                <BellRing className="w-4 h-4 text-blue-400" />
              ) : (
                <Bell className="w-4 h-4 text-gray-500" />
              )}
            </button>
          </div>
        </div>

        <nav className="flex-1 p-4 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = location.pathname === item.path ||
              (item.path === '/dashboard' && location.pathname === '/');

            return (
              <NavLink
                key={item.path}
                to={item.path}
                className={clsx(
                  'flex items-center gap-3 px-4 py-3 rounded-lg transition-colors group',
                  isActive
                    ? 'bg-primary-600 text-white'
                    : 'text-gray-300 hover:bg-gray-800 hover:text-white'
                )}
              >
                <Icon className={clsx(
                  'w-5 h-5',
                  isActive ? 'text-white' : 'text-gray-400 group-hover:text-white'
                )} />
                <span className="flex-1">{item.label}</span>
                {item.badge && (
                  <span className={clsx(
                    'px-2 py-0.5 text-xs font-medium rounded-full',
                    item.badgeType === 'critical'
                      ? 'bg-red-500 text-white'
                      : 'bg-yellow-500 text-white'
                  )}>
                    {item.badge}
                  </span>
                )}
              </NavLink>
            );
          })}
        </nav>

        <div className="p-4 border-t border-gray-700">
          <div className="grid grid-cols-2 gap-2">
            <div className="text-center p-2 bg-gray-800 rounded">
              <div className="text-lg font-bold text-green-400">{hostCounts.healthy}</div>
              <div className="text-xs text-gray-400">正常</div>
            </div>
            <div className="text-center p-2 bg-gray-800 rounded">
              <div className="text-lg font-bold text-yellow-400">{hostCounts.warning}</div>
              <div className="text-xs text-gray-400">警告</div>
            </div>
            <div className="text-center p-2 bg-gray-800 rounded">
              <div className="text-lg font-bold text-red-400">{hostCounts.critical}</div>
              <div className="text-xs text-gray-400">异常</div>
            </div>
            <div className="text-center p-2 bg-gray-800 rounded">
              <div className="text-lg font-bold text-gray-400">
                {hostCounts.healthy + hostCounts.warning + hostCounts.critical + hostCounts.unknown}
              </div>
              <div className="text-xs text-gray-400">总计</div>
            </div>
          </div>
        </div>
      </aside>

      <main className="flex-1 flex flex-col overflow-hidden">
        <header className="bg-white border-b border-gray-200 px-6 py-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-xl font-semibold text-gray-900">
                {navItems.find(item =>
                  location.pathname === item.path ||
                  (item.path === '/dashboard' && location.pathname === '/')
                )?.label || '监控平台'}
              </h2>
              <p className="text-sm text-gray-500">
                {new Date().toLocaleString('zh-CN')}
              </p>
            </div>
            <div className="flex items-center gap-4">
              {criticalAlerts > 0 && (
                <div className="flex items-center gap-2 px-3 py-2 bg-red-50 border border-red-200 rounded-lg">
                  <AlertTriangle className="w-4 h-4 text-red-500" />
                  <span className="text-sm font-medium text-red-700">
                    {criticalAlerts} 个紧急告警
                  </span>
                </div>
              )}
            </div>
          </div>
        </header>

        <div className="flex-1 overflow-auto p-6">
          <Outlet />
        </div>
      </main>
    </div>
  );
}

export default Layout;
