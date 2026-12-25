'use client';
import { useEffect, useRef, useState } from 'react';
import { createCard } from '@/app/actions';
import { COLUMNS, PRIORITIES } from '@/types';
import { X, Plus } from 'lucide-react';
import Sheet from '@/components/ui/sheet';

interface AddCardModalProps {
  projectId: string;
  defaultStatus: string;
  onClose: () => void;
  onUpdate: () => void;
}

export default function AddCardModal({ defaultStatus, onClose, onUpdate, projectId }: AddCardModalProps) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState('low');
  const [status, setStatus] = useState(defaultStatus);
  const [loading, setLoading] = useState(false);
  const titleRef = useRef<HTMLInputElement>(null);
  const descriptionRef = useRef<HTMLTextAreaElement>(null);

  // 只在桌面端自动聚焦：移动端一打开就弹键盘会把可视区压掉一半，
  // 面板在键盘弹出动画里来回跳，反而看不清自己要填什么。
  useEffect(() => {
    if (window.matchMedia('(pointer: coarse)').matches) return;
    titleRef.current?.focus();
  }, []);
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setLoading(true);
    await createCard({ title, description, priority, status, projectId });
    onUpdate();
    onClose();
  };

  return (
    <Sheet onClose={onClose} label="新建卡片" maxWidth="max-w-md">
      {/* 底部 padding 叠加安全区，Home Indicator 不再压住按钮 */}
      <div className="p-5 sm:p-6 pb-[calc(1.25rem_+_env(safe-area-inset-bottom,0px))] sm:pb-6">
          {/* 头部 */}
          <div className="flex items-center justify-between mb-5">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-brand-500 to-brand-600 text-white flex items-center justify-center shadow-sm">
                <Plus className="w-4 h-4" />
              </div>
              <h2 className="text-base font-semibold text-text-primary">新建卡片</h2>
            </div>
            <button
              onClick={onClose}
              className="w-8 h-8 pointer-coarse:w-11 pointer-coarse:h-11 rounded-xl flex items-center justify-center
                text-text-tertiary hover:text-text-primary hover:bg-surface-hover
                transition-all duration-200 ease-[cubic-bezier(0.34,1.56,0.64,1)]
                active:scale-90"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {/* 标题 */}
            <div>
              <label className="block text-xs font-medium text-text-tertiary mb-1.5 uppercase tracking-wider">
                标题 <span className="text-error">*</span>
              </label>
              <input
                ref={titleRef}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                onKeyDown={(e) => {
                  // 明确把标题的 Tab 交给描述框：不依赖浏览器默认焦点顺序，
                  // 也避开输入法组合期间（isComposing）的候选选择行为。
                  if (
                    e.key === 'Tab' &&
                    !e.shiftKey &&
                    !e.ctrlKey &&
                    !e.metaKey &&
                    !e.altKey &&
                    !e.nativeEvent.isComposing
                  ) {
                    e.preventDefault();
                    descriptionRef.current?.focus();
                  }
                }}
                className="w-full border border-border-light rounded-xl px-3.5 py-2.5 text-base sm:text-sm
                  bg-surface dark:bg-surface-muted text-text-primary placeholder:text-text-tertiary
                  outline-none transition-all duration-200
                  focus:border-brand-400 focus:ring-2 focus:ring-brand-500/15"
                placeholder="输入卡片标题..."
                required
              />
            </div>

            {/* 描述 */}
            <div>
              <label className="block text-xs font-medium text-text-tertiary mb-1.5 uppercase tracking-wider">
                描述
              </label>
              <textarea
                ref={descriptionRef}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full border border-border-light rounded-xl px-3.5 py-2.5 text-base sm:text-sm
                  bg-surface dark:bg-surface-muted text-text-primary placeholder:text-text-tertiary
                  outline-none transition-all duration-200 resize-none h-20
                  focus:border-brand-400 focus:ring-2 focus:ring-brand-500/15"
                placeholder="添加描述..."
              />
            </div>

            {/* 状态 */}
            <div>
              <label className="block text-xs font-medium text-text-tertiary mb-1.5 uppercase tracking-wider">
                状态
              </label>
              <div className="flex gap-1.5 flex-wrap">
                {COLUMNS.map((col) => (
                  <button
                    key={col.id}
                    type="button"
                    onClick={() => setStatus(col.id)}
                    className={`
                      px-3 py-1.5 pointer-coarse:px-4 pointer-coarse:py-3.5 rounded-lg text-xs font-medium
                      transition-all duration-200 ease-[cubic-bezier(0.34,1.56,0.64,1)]
                      active:scale-95
                      ${status === col.id
                        ? 'bg-gradient-to-br from-brand-500 to-brand-600 text-white shadow-sm'
                        : 'bg-surface-hover text-text-secondary hover:bg-surface-hover/80'
                      }
                    `}
                  >
                    {col.title}
                  </button>
                ))}
              </div>
            </div>

            {/* 优先级 */}
            <div>
              <label className="block text-xs font-medium text-text-tertiary mb-1.5 uppercase tracking-wider">
                优先级
              </label>
              <div className="flex gap-2">
                {Object.entries(PRIORITIES).map(([key, val]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setPriority(key)}
                    className={`
                      px-3 py-1.5 pointer-coarse:px-4 pointer-coarse:py-3.5 rounded-lg text-xs font-medium
                      transition-all duration-200 ease-[cubic-bezier(0.34,1.56,0.64,1)]
                      active:scale-95
                      ${priority === key
                        ? `${val.color} ring-2 ring-offset-1 ring-current dark:ring-offset-surface-elevated`
                        : 'text-text-tertiary bg-surface-hover hover:bg-surface-hover/80'
                      }
                    `}
                  >
                    {val.label}
                  </button>
                ))}
              </div>
            </div>

            {/* 按钮 */}
            <div className="flex gap-2 pt-2">
              <button
                type="submit"
                disabled={loading}
                className="
                  flex-1 flex items-center justify-center gap-1.5 px-4 py-2.5 pointer-coarse:py-3.5 rounded-xl
                  bg-gradient-to-br from-brand-500 to-brand-600 text-white text-sm font-medium
                  hover:from-brand-600 hover:to-brand-700
                  shadow-lg shadow-brand-500/15
                  transition-all duration-200 ease-[cubic-bezier(0.34,1.56,0.64,1)]
                  active:scale-95
                  disabled:opacity-50
                  focus:outline-none focus:ring-2 focus:ring-brand-500/40
                "
              >
                <Plus className="w-4 h-4" />
                {loading ? '创建中...' : '创建'}
              </button>
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2.5 pointer-coarse:py-3.5 rounded-xl text-sm text-text-secondary
                  hover:bg-surface-hover
                  transition-all duration-200"
              >
                取消
              </button>
            </div>
          </form>
      </div>
    </Sheet>
  );
}