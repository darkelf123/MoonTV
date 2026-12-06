'use client';
import { Save, Settings, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import Swal from 'sweetalert2';

import {
  clampSearchConcurrency,
  DEFAULT_SEARCH_CONCURRENCY,
  getSearchConcurrency,
  MAX_SEARCH_CONCURRENCY,
} from '@/lib/concurrency';
import { getAvailableApiSitesClient } from '@/lib/config.client';
import {
  DEFAULT_REQUEST_TIMEOUT_MS,
  getRequestTimeout,
  MAX_REQUEST_TIMEOUT_MS,
  MIN_REQUEST_TIMEOUT_MS,
} from '@/lib/utils';

interface SourceSelectorProps {
  selectedSources: string[];
  onChange: (sources: string[]) => void;
  openFilter: string | null;
  setOpenFilter: React.Dispatch<React.SetStateAction<string | null>>;
  size?: 'default' | 'compact';
}

export default function SourceSelector({
  selectedSources,
  onChange,
  openFilter,
  setOpenFilter,
  size = 'default',
}: SourceSelectorProps) {
  const [availableSources, setAvailableSources] = useState<
    { key: string; name: string }[]
  >([]);
  const [isLoading, setIsLoading] = useState(true);
  // 超时值统一以毫秒存储和展示，单位由 timeoutUnit 决定（毫秒 / 秒）
  const [timeoutMs, setTimeoutMs] = useState<number>(
    DEFAULT_REQUEST_TIMEOUT_MS
  );
  const [timeoutUnit, setTimeoutUnit] = useState<'ms' | 's'>('s');
  const [searchConcurrency, setSearchConcurrency] = useState<number>(
    DEFAULT_SEARCH_CONCURRENCY
  );
  const [enableSearchSuggestions, setEnableSearchSuggestions] =
    useState<boolean>(true);

  const open = openFilter === 'sources';

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const loadSources = async () => {
        try {
          const sites = await getAvailableApiSitesClient();
          setAvailableSources(
            sites.map((site) => ({ key: site.key, name: site.name }))
          );
        } catch (error) {
          // eslint-disable-next-line no-console
          console.error('Failed to load sources:', error);
          setAvailableSources([]);
        } finally {
          setIsLoading(false);
        }
      };
      loadSources();
    } else {
      setIsLoading(false);
    }
  }, []);

  const toggleOpen = () => {
    if (open) {
      setOpenFilter(null);
    } else {
      setOpenFilter('sources');
    }
  };

  const handleSourceClick = (sourceKey: string) => {
    if (selectedSources.includes(sourceKey)) {
      onChange(selectedSources.filter((key) => key !== sourceKey));
    } else {
      onChange([...selectedSources, sourceKey]);
    }
  };

  const handleClearAll = () => {
    onChange([]);
  };

  const handleSaveSources = () => {
    localStorage.setItem('savedSources', JSON.stringify(selectedSources));
    // 毫秒值写入 requestTimeoutMs；旧的 requestTimeout（秒）保持同步更新，
    // 这样旧版本前端仍能读到正确的秒数。
    localStorage.setItem('requestTimeoutMs', timeoutMs.toString());
    localStorage.setItem(
      'requestTimeout',
      Math.max(1, Math.round(timeoutMs / 1000)).toString()
    );
    localStorage.setItem('searchConcurrency', searchConcurrency.toString());

    Swal.fire({
      icon: 'success',
      title: '保存成功',
      text: '只保存在本地',
      toast: true,
      position: 'top-end',
      showConfirmButton: false,
      timer: 2000,
      timerProgressBar: true,
    });
  };

  const handleConcurrencyChange = (value: string) => {
    const next = clampSearchConcurrency(value);
    setSearchConcurrency(next);
    // 即时生效：下一次搜索会直接读取 localStorage
    localStorage.setItem('searchConcurrency', next.toString());
  };

  const handleToggleSearchSuggestions = () => {
    const newValue = !enableSearchSuggestions;
    setEnableSearchSuggestions(newValue);
    localStorage.setItem('enableSearchSuggestions', newValue.toString());
    window.dispatchEvent(
      new CustomEvent('searchSettingsChanged', {
        detail: { enableSearchSuggestions: newValue },
      })
    );
  };

  useEffect(() => {
    if (typeof window !== 'undefined' && availableSources.length > 0) {
      const savedSources = localStorage.getItem('savedSources');
      if (savedSources) {
        try {
          const parsedSources = JSON.parse(savedSources);
          const validSources = parsedSources.filter((source: string) =>
            availableSources.some((avail) => avail.key === source)
          );
          if (validSources.length !== parsedSources.length) {
            localStorage.setItem('savedSources', JSON.stringify(validSources));
          }
          if (validSources.length > 0) {
            onChange(validSources);
          }
        } catch (error) {
          // eslint-disable-next-line no-console
          console.error('Failed to parse saved sources:', error);
        }
      }

      // 超时统一以毫秒读取；展示单位按数值自动选择（>=1000ms 用秒，否则用毫秒）
      const timeout = getRequestTimeout();
      setTimeoutMs(timeout);
      setTimeoutUnit(timeout >= 1000 ? 's' : 'ms');

      setSearchConcurrency(getSearchConcurrency());

      const savedEnableSearchSuggestions = localStorage.getItem(
        'enableSearchSuggestions'
      );
      if (savedEnableSearchSuggestions !== null) {
        setEnableSearchSuggestions(savedEnableSearchSuggestions === 'true');
      }
    }
  }, [availableSources, onChange]);

  // 紧凑版用于导航栏，尺寸由 CSS 设计令牌控制，随导航栏等比缩放
  const isCompact = size === 'compact';
  const baseButtonClass = isCompact
    ? 'top-nav__source-btn flex items-center font-medium'
    : 'flex items-center px-3 h-12 font-medium';
  const iconClass = isCompact ? undefined : 'w-4 h-4';

  if (isLoading) {
    return (
      <div className='relative inline-flex items-center'>
        <div className='flex items-center bg-gray-200 dark:bg-gray-700 rounded-l-lg overflow-hidden'>
          <button className={`${baseButtonClass} opacity-50`} disabled>
            <Settings className={iconClass} />
          </button>
        </div>
      </div>
    );
  }

  // 设置弹窗：Portal 到 body，避免导航栏的 backdrop-filter 影响 fixed 定位
  const settingsModal = (
    <div
      data-source-settings-modal
      className='fixed inset-0 z-[1000] flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm'
      onClick={() => setOpenFilter(null)}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className='flex max-h-[80vh] w-full max-w-lg flex-col overflow-hidden rounded-xl bg-white shadow-xl dark:bg-gray-800'
      >
        {/* 标题栏 */}
        <div className='flex items-center justify-between border-b border-gray-200 p-4 dark:border-gray-700'>
          <h3 className='text-lg font-semibold text-gray-900 dark:text-gray-100'>
            搜索源设置
          </h3>
          <button
            onClick={() => setOpenFilter(null)}
            className='rounded p-1 transition-colors hover:bg-gray-100 dark:hover:bg-gray-700'
            aria-label='关闭'
          >
            <X className='h-5 w-5 text-gray-500 dark:text-gray-400' />
          </button>
        </div>

        {/* 内容区 */}
        <div className='overflow-y-auto p-4'>
          <div
            className='mb-3 grid gap-2'
            style={{
              gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))',
            }}
          >
            <button
              onClick={handleSaveSources}
              className='px-3 py-1 text-sm bg-green-100 text-green-700 rounded hover:bg-green-200 dark:bg-green-900/30 dark:text-green-400 dark:hover:bg-green-800/50 flex items-center justify-center gap-1'
              title='保存当前选中的搜索源、超时和并发设置'
            >
              <Save className='w-3 h-3' />
              保存
            </button>

            <button
              onClick={handleClearAll}
              className='px-2 py-1 text-sm bg-red-100 text-red-700 rounded hover:bg-red-200 dark:bg-red-900/30 dark:text-red-400 dark:hover:bg-red-800/50 flex items-center justify-center gap-1'
              title='清空所有选中的搜索源'
            >
              <X className='w-4 h-4' />
              清空
            </button>

            <div className='flex items-center justify-center gap-2 bg-gray-100 dark:bg-gray-700 rounded px-2 py-1'>
              <label className='text-xs text-gray-700 dark:text-gray-300 whitespace-nowrap'>
                超时:
              </label>
              <input
                type='number'
                min={timeoutUnit === 'ms' ? MIN_REQUEST_TIMEOUT_MS : 1}
                max={timeoutUnit === 'ms' ? MAX_REQUEST_TIMEOUT_MS : 60}
                step={timeoutUnit === 'ms' ? 100 : 1}
                value={
                  timeoutUnit === 'ms'
                    ? timeoutMs
                    : Math.max(1, Math.round(timeoutMs / 1000))
                }
                onChange={(e) => {
                  const raw = Number(e.target.value);
                  if (timeoutUnit === 'ms') {
                    setTimeoutMs(
                      Math.max(
                        MIN_REQUEST_TIMEOUT_MS,
                        Math.min(MAX_REQUEST_TIMEOUT_MS, raw || 0)
                      )
                    );
                  } else {
                    const seconds = Math.max(1, Math.min(60, raw || 1));
                    setTimeoutMs(seconds * 1000);
                  }
                }}
                className='w-16 px-1 py-0.5 text-sm bg-white dark:bg-gray-600 border border-gray-300 dark:border-gray-500 rounded text-gray-700 dark:text-gray-300 focus:outline-none focus:ring-1 focus:ring-green-400'
                title='单个搜索源的超时时间；超时后该源被放弃，不影响其他源'
              />
              <select
                value={timeoutUnit}
                onChange={(e) => {
                  const unit = e.target.value as 'ms' | 's';
                  setTimeoutUnit(unit);
                  // 切换单位时保持实际毫秒值不变
                  if (unit === 's') {
                    setTimeoutMs(
                      Math.max(1000, Math.round(timeoutMs / 1000) * 1000)
                    );
                  } else {
                    setTimeoutMs(Math.max(MIN_REQUEST_TIMEOUT_MS, timeoutMs));
                  }
                }}
                className='px-1 py-0.5 text-xs bg-white dark:bg-gray-600 border border-gray-300 dark:border-gray-500 rounded text-gray-700 dark:text-gray-300 focus:outline-none focus:ring-1 focus:ring-green-400'
                title='超时单位'
              >
                <option value='s'>秒</option>
                <option value='ms'>毫秒</option>
              </select>
            </div>

            <div className='flex items-center justify-center gap-2 bg-gray-100 dark:bg-gray-700 rounded px-2 py-1'>
              <label className='text-xs text-gray-700 dark:text-gray-300 whitespace-nowrap'>
                并发:
              </label>
              <input
                type='number'
                min={1}
                max={MAX_SEARCH_CONCURRENCY}
                value={searchConcurrency}
                onChange={(e) => handleConcurrencyChange(e.target.value)}
                className='w-12 px-1 py-0.5 text-sm bg-white dark:bg-gray-600 border border-gray-300 dark:border-gray-500 rounded text-gray-700 dark:text-gray-300 focus:outline-none focus:ring-1 focus:ring-green-400'
                title={`同时查询的搜索源数量（1-${MAX_SEARCH_CONCURRENCY}），立即生效`}
              />
              <span className='text-xs text-gray-600 dark:text-gray-400 whitespace-nowrap'>
                个源
              </span>
            </div>

            <div className='flex items-center justify-center gap-2 bg-gray-100 dark:bg-gray-700 rounded px-2 py-1'>
              <label className='text-xs text-gray-700 dark:text-gray-300 whitespace-nowrap'>
                搜索建议
              </label>
              <button
                onClick={handleToggleSearchSuggestions}
                className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors ${
                  enableSearchSuggestions
                    ? 'bg-green-500'
                    : 'bg-gray-300 dark:bg-gray-600'
                }`}
                title={
                  enableSearchSuggestions
                    ? '点击关闭搜索建议（立即生效）'
                    : '点击开启搜索建议（立即生效）'
                }
              >
                <span
                  className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                    enableSearchSuggestions
                      ? 'translate-x-5'
                      : 'translate-x-0.5'
                  }`}
                />
              </button>
            </div>
          </div>

          {availableSources.length > 0 ? (
            <div
              className='grid gap-2'
              style={{
                gridTemplateColumns: 'repeat(auto-fit, minmax(100px, 1fr))',
              }}
            >
              {availableSources.map((source) => (
                <button
                  key={source.key}
                  onClick={() => handleSourceClick(source.key)}
                  className={`px-3 py-2 text-sm rounded-lg transition-all duration-200 text-center ${
                    selectedSources.includes(source.key)
                      ? 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400 border border-green-200 dark:border-green-700'
                      : 'text-gray-700 dark:text-gray-300 hover:bg-gray-100/80 dark:hover:bg-gray-700/80'
                  }`}
                  title={source.name}
                >
                  {source.name}
                </button>
              ))}
            </div>
          ) : (
            <div className='py-4 text-center text-gray-500 dark:text-gray-400'>
              请配置搜索源或清除缓存
            </div>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <div className='relative inline-flex items-center'>
      {/* ★ 按钮内部只保留齿轮，宽度完全固定 */}
      <div className='flex items-center bg-gray-200 dark:bg-gray-700 rounded-l-lg overflow-hidden'>
        <button
          onClick={toggleOpen}
          className={`${baseButtonClass} hover:bg-gray-300 dark:hover:bg-gray-600 transition-colors`}
          title='搜索源设置'
        >
          <Settings className={iconClass} />
        </button>
      </div>

      {/* ★ 数量以角标形式呈现：绝对定位在齿轮右上角，不占按钮宽度 */}
      {selectedSources.length > 0 && (
        <span className='top-nav__source-count'>
          {selectedSources.length > 99 ? '99+' : selectedSources.length}
        </span>
      )}

      {open && createPortal(settingsModal, document.body)}
    </div>
  );
}
