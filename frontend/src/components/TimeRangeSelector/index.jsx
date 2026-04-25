import { Clock, Loader2 } from 'lucide-react';
import useStore from '../../store';
import clsx from 'clsx';

function TimeRangeSelector({ showLoading = true, className }) {
  const {
    selectedTimeRange,
    timeRangeOptions,
    changeTimeRange,
    loading,
    loadingProgress,
  } = useStore();

  const handleChange = (value) => {
    changeTimeRange(value);
  };

  return (
    <div className={clsx('flex items-center gap-3', className)}>
      <div className="flex items-center gap-2">
        {loading && showLoading ? (
          <Loader2 className="w-4 h-4 text-primary-600 animate-spin" />
        ) : (
          <Clock className="w-4 h-4 text-gray-500" />
        )}
        <span className="text-sm text-gray-500">时间范围:</span>
      </div>

      <div className="flex items-center gap-1">
        {timeRangeOptions.map((option) => (
          <button
            key={option.value}
            onClick={() => handleChange(option.value)}
            disabled={loading}
            className={clsx(
              'px-3 py-1.5 text-sm rounded-md transition-all',
              selectedTimeRange === option.value
                ? 'bg-primary-600 text-white shadow-sm'
                : 'bg-gray-100 text-gray-600 hover:bg-gray-200',
              loading && 'opacity-50 cursor-not-allowed'
            )}
          >
            {option.label}
          </button>
        ))}
      </div>

      {loading && showLoading && (
        <div className="flex items-center gap-2">
          <div className="w-24 h-1.5 bg-gray-200 rounded-full overflow-hidden">
            <div
              className="h-full bg-primary-600 transition-all duration-300"
              style={{ width: `${loadingProgress}%` }}
            />
          </div>
          <span className="text-xs text-gray-500">{loadingProgress}%</span>
        </div>
      )}
    </div>
  );
}

export default TimeRangeSelector;
