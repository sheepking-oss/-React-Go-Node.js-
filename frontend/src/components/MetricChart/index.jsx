import { useMemo, useEffect } from 'react';
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Area,
  AreaChart,
  Legend,
} from 'recharts';
import { Loader2 } from 'lucide-react';
import useStore from '../../store';
import dayjs from 'dayjs';

function MetricChart({
  hostId,
  type = 'cpu',
  height = 200,
  showGrid = true,
  showLegend = false,
  data,
  moduleName,
}) {
  const {
    getHostMetrics,
    getTimeRangeBounds,
    selectedTimeRange,
    setDataLoading,
    loading,
  } = useStore();

  const timeBounds = useMemo(() => getTimeRangeBounds(), [getTimeRangeBounds, selectedTimeRange]);

  const chartData = useMemo(() => {
    if (data) return data;

    const metrics = getHostMetrics(hostId);
    if (!metrics || metrics.length === 0) return [];

    const filteredMetrics = metrics.filter(m => {
      const ts = dayjs(m.timestamp).unix();
      return ts >= timeBounds.startUnix && ts <= timeBounds.endUnix;
    });

    if (filteredMetrics.length === 0) return [];

    return filteredMetrics.map((m, index) => {
      const time = dayjs(m.timestamp).format('HH:mm:ss');

      switch (type) {
        case 'cpu':
          return {
            time,
            index,
            CPU: m.cpu?.total_percent || 0,
          };
        case 'memory':
          return {
            time,
            index,
            内存: m.memory?.used_percent || 0,
          };
        case 'disk':
          const diskData = { time, index };
          m.disk?.forEach((d, i) => {
            diskData[`磁盘${i + 1} (${d.mount_point})`] = d.used_percent || 0;
          });
          return diskData;
        case 'network':
          return {
            time,
            index,
            发送: m.network?.bytes_sent || 0,
            接收: m.network?.bytes_recv || 0,
          };
        default:
          return { time, index };
      }
    });
  }, [hostId, type, getHostMetrics, data, timeBounds]);

  const chartConfig = useMemo(() => {
    switch (type) {
      case 'cpu':
        return {
          lines: [
            { key: 'CPU', color: '#3b82f6', fill: '#dbeafe' }
          ],
          domain: [0, 100],
          unit: '%',
        };
      case 'memory':
        return {
          lines: [
            { key: '内存', color: '#8b5cf6', fill: '#ede9fe' }
          ],
          domain: [0, 100],
          unit: '%',
        };
      case 'disk':
        const diskLines = [];
        if (chartData.length > 0) {
          const keys = Object.keys(chartData[0]).filter(k => k.startsWith('磁盘'));
          const colors = ['#10b981', '#f59e0b', '#ef4444', '#3b82f6', '#8b5cf6'];
          keys.forEach((k, i) => {
            diskLines.push({ key: k, color: colors[i % colors.length] });
          });
        }
        return {
          lines: diskLines,
          domain: [0, 100],
          unit: '%',
        };
      case 'network':
        return {
          lines: [
            { key: '发送', color: '#3b82f6' },
            { key: '接收', color: '#10b981' },
          ],
          domain: undefined,
          unit: 'bytes',
        };
      default:
        return { lines: [], domain: [0, 100], unit: '%' };
    }
  }, [type, chartData]);

  useEffect(() => {
    if (moduleName && loading) {
      setDataLoading(moduleName, true);
      return () => {
        setDataLoading(moduleName, false);
      };
    }
  }, [moduleName, loading, setDataLoading]);

  const CustomTooltip = ({ active, payload, label }) => {
    if (active && payload && payload.length) {
      return (
        <div className="bg-white p-3 border border-gray-200 rounded-lg shadow-lg">
          <p className="text-sm font-medium text-gray-900 mb-2">{label}</p>
          {payload.map((entry, index) => (
            <p key={index} className="text-sm" style={{ color: entry.color }}>
              <span className="font-medium">{entry.name}:</span>{' '}
              {entry.value?.toFixed(2)}{chartConfig.unit}
            </p>
          ))}
        </div>
      );
    }
    return null;
  };

  if (chartData.length === 0) {
    return (
      <div
        style={{ height }}
        className="flex items-center justify-center bg-gray-50 rounded-lg"
      >
        {loading ? (
          <div className="flex items-center gap-2 text-gray-400">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span className="text-sm">加载中...</span>
          </div>
        ) : (
          <p className="text-gray-400 text-sm">暂无数据</p>
        )}
      </div>
    );
  }

  return (
    <div style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart
          data={chartData}
          margin={{ top: 10, right: 10, left: -10, bottom: 0 }}
        >
          {showGrid && (
            <CartesianGrid
              strokeDasharray="3 3"
              stroke="#e5e7eb"
              vertical={false}
            />
          )}
          <XAxis
            dataKey="time"
            tick={{ fontSize: 11, fill: '#9ca3af' }}
            tickLine={false}
            axisLine={false}
            interval="preserveStartEnd"
          />
          <YAxis
            domain={chartConfig.domain}
            tick={{ fontSize: 11, fill: '#9ca3af' }}
            tickLine={false}
            axisLine={false}
            tickFormatter={(value) => `${value}${chartConfig.unit}`}
          />
          <Tooltip content={<CustomTooltip />} />
          {showLegend && <Legend />}
          {chartConfig.lines.map((line, index) => (
            <defs key={`gradient-${index}`}>
              <linearGradient id={`gradient-${line.key}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor={line.color} stopOpacity={0.3} />
                <stop offset="95%" stopColor={line.color} stopOpacity={0} />
              </linearGradient>
            </defs>
          ))}
          {chartConfig.lines.map((line, index) => (
            <Area
              key={line.key}
              type="monotone"
              dataKey={line.key}
              stroke={line.color}
              strokeWidth={2}
              fill={`url(#gradient-${line.key})`}
              dot={false}
              activeDot={{ r: 4, strokeWidth: 2 }}
            />
          ))}
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

export default MetricChart;
