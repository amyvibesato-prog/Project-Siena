import React, { useEffect, useRef } from 'react';
import {
  AppWindow,
  Archive,
  Gamepad2,
  Home,
  LayoutGrid,
  Menu,
  ScrollText,
  Settings,
  X,
} from 'lucide-react';
import type { AppView } from '../types/bridge';

interface NavItem {
  id: AppView;
  label: string;
  icon: React.ComponentType<{ className?: string; 'aria-hidden'?: boolean }>;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'hub', label: 'Головна', icon: Home },
  { id: 'library', label: 'Ігри', icon: Gamepad2 },
  { id: 'apps', label: 'Програми', icon: AppWindow },
  { id: 'categories', label: 'Категорії', icon: LayoutGrid },
  { id: 'backups', label: 'Бекапи', icon: Archive },
  { id: 'logs', label: 'Журнал', icon: ScrollText },
  { id: 'settings', label: 'Налаштування', icon: Settings },
];

interface DynamicIslandMenuProps {
  activeView: AppView;
  isExpanded: boolean;
  onToggleExpand: () => void;
  onCollapse: () => void;
  onSelectView: (view: AppView) => void;
}

export const DynamicIslandMenu: React.FC<DynamicIslandMenuProps> = ({
  activeView,
  isExpanded,
  onToggleExpand,
  onCollapse,
  onSelectView,
}) => {
  const containerRef = useRef<HTMLElement | null>(null);

  // Collapse when clicking outside the island
  useEffect(() => {
    if (!isExpanded) {
      return;
    }

    const handlePointerDown = (event: PointerEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        onCollapse();
      }
    };

    document.addEventListener('pointerdown', handlePointerDown);
    return () => document.removeEventListener('pointerdown', handlePointerDown);
  }, [isExpanded, onCollapse]);

  const currentItem =
    NAV_ITEMS.find((item) => item.id === activeView) ?? NAV_ITEMS[0];

  return (
    <nav
      ref={containerRef}
      aria-label="Навігація додатку"
      data-testid="dynamic-island-nav"
      data-expanded={isExpanded ? 'true' : 'false'}
      className="absolute bottom-5 left-1/2 -translate-x-1/2 z-30 max-w-[calc(100%-1.5rem)]"
    >
      <div
        className={`h-[46px] flex items-center rounded-full backdrop-blur-md shadow-[0_14px_38px_rgba(0,0,0,0.6)] overflow-hidden transition-[max-width,background-color,border-color,box-shadow,padding] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          isExpanded
            ? 'max-w-[780px] px-1.5 bg-[#131720]/95 border border-[#E5A93C]/30 shadow-[0_16px_42px_rgba(0,0,0,0.68),0_0_24px_rgba(229,169,60,0.1)]'
            : 'max-w-[220px] px-1 bg-[#131720]/90 border border-white/10 hover:border-[#E5A93C]/50 hover:shadow-[0_14px_38px_rgba(0,0,0,0.62),0_0_18px_rgba(229,169,60,0.14)]'
        }`}
      >
        {/* Collapsed Trigger State */}
        <div
          aria-hidden={isExpanded}
          className={`flex items-center overflow-hidden transition-[max-width,opacity,transform,visibility] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
            isExpanded
              ? 'max-w-0 opacity-0 scale-95 pointer-events-none invisible'
              : 'max-w-[210px] opacity-100 scale-100 visible'
          }`}
        >
          <button
            type="button"
            onClick={onToggleExpand}
            disabled={isExpanded}
            tabIndex={isExpanded ? -1 : 0}
            aria-expanded={isExpanded}
            aria-label={`Відкрити навігацію: ${currentItem.label}`}
            className="h-[36px] px-3.5 rounded-full flex items-center gap-2.5 text-[13px] font-medium text-slate-100 whitespace-nowrap focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#E5A93C]"
          >
            <Menu
              className="w-3.5 h-3.5 text-[#8B94A6] shrink-0"
              aria-hidden={true}
            />
            <span>{currentItem.label}</span>
            <span
              className="w-1.5 h-1.5 rounded-full bg-[#E5A93C] shadow-[0_0_8px_rgba(229,169,60,0.85)] shrink-0"
              aria-hidden={true}
            />
          </button>
        </div>

        {/* Expanded Navigation Bar State */}
        <div
          aria-hidden={!isExpanded}
          className={`flex items-center gap-0.5 overflow-hidden transition-[max-width,opacity,transform,visibility] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
            isExpanded
              ? 'max-w-[768px] opacity-100 scale-100 visible'
              : 'max-w-0 opacity-0 scale-95 pointer-events-none invisible'
          }`}
        >
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = item.id === activeView;
            return (
              <button
                key={item.id}
                type="button"
                disabled={!isExpanded}
                tabIndex={isExpanded ? 0 : -1}
                aria-current={isActive ? 'page' : undefined}
                onClick={() => {
                  onSelectView(item.id);
                  onCollapse();
                }}
                className={`h-[34px] px-2.5 rounded-full inline-flex items-center gap-1.5 text-[12px] font-medium whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#E5A93C] ${
                  isActive
                    ? 'bg-[#E5A93C]/[0.15] border border-[#E5A93C]/40 text-[#F3C264]'
                    : 'border border-transparent text-[#9AA3B5] hover:text-slate-100 hover:bg-white/[0.06]'
                }`}
              >
                <Icon
                  className={`w-3.5 h-3.5 shrink-0 ${
                    isActive ? 'text-[#E5A93C]' : 'text-[#8B94A6]'
                  }`}
                  aria-hidden={true}
                />
                <span>{item.label}</span>
              </button>
            );
          })}

          <span
            className="w-px h-4 bg-white/[0.1] mx-0.5 shrink-0"
            aria-hidden="true"
          />

          <button
            type="button"
            disabled={!isExpanded}
            tabIndex={isExpanded ? 0 : -1}
            onClick={onCollapse}
            aria-label="Згорнути меню навігації"
            className="w-[32px] h-[32px] rounded-full flex items-center justify-center text-[#8B94A6] hover:text-slate-100 hover:bg-white/[0.08] shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#E5A93C]"
          >
            <X className="w-3.5 h-3.5" aria-hidden={true} />
          </button>
        </div>
      </div>
    </nav>
  );
};
