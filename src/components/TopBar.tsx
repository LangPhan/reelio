import type { StudioView } from '../types/studio';
import { Download, Settings } from 'lucide-react';

interface TopBarProps {
  activeView: StudioView;
  onSelectView: (view: StudioView) => void;
  onTriggerExport: () => void;
  onOpenSettings: () => void;
  isExporting: boolean;
  historyCount: number;
}

const NAV_ITEMS: Array<{ id: StudioView; label: string }> = [
  { id: 'studio', label: 'Studio' },
  { id: 'script', label: 'Đạo diễn AI' },
  { id: 'batch', label: 'Tạo hàng loạt' },
  { id: 'templates', label: 'Thư viện mẫu' },
  { id: 'history', label: 'Lịch sử xuất' },
];

export function TopBar({
  activeView,
  onSelectView,
  onTriggerExport,
  onOpenSettings,
  isExporting,
  historyCount,
}: TopBarProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-white/[0.08] bg-[#0B0D11]/95 backdrop-blur-md">
      <div className="mx-auto flex h-14 md:h-16 max-w-[1440px] items-center justify-between gap-4 md:gap-8 px-4 sm:px-6">
        {/* Zone 1: Single-line wordmark */}
        <a
          href="#studio"
          onClick={(e) => {
            e.preventDefault();
            onSelectView('studio');
          }}
          className="font-display text-lg font-extrabold tracking-tight text-white whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4D2E] rounded"
        >
          Reelio Studio
        </a>

        {/* Zone 2: 5 clean single-line text navigation links */}
        <nav aria-label="Điều hướng chính" className="hidden md:flex items-center gap-7">
          {NAV_ITEMS.map((item) => {
            const isActive = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectView(item.id)}
                className={`relative py-2 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4D2E] rounded ${
                  isActive ? 'text-white' : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {item.label}
                {item.id === 'history' && historyCount > 0 ? (
                  <span className="ml-1.5 font-mono text-xs text-zinc-400 tabular-nums">
                    ({historyCount})
                  </span>
                ) : null}
                {isActive ? (
                  <span className="absolute right-0 bottom-0 left-0 h-0.5 bg-[#FF4D2E]" />
                ) : null}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Settings & Primary CTA action */}
        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            data-testid="open-settings-modal-btn"
            onClick={onOpenSettings}
            className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-white/[0.12] bg-white/[0.03] px-3 text-xs font-medium text-zinc-200 transition-colors hover:border-white/[0.24] hover:bg-white/[0.08] hover:text-white whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4D2E]"
          >
            <Settings className="h-4 w-4 shrink-0 text-zinc-400" aria-hidden="true" />
            <span>Cài đặt</span>
          </button>

          <button
            type="button"
            onClick={onTriggerExport}
            disabled={isExporting}
            className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#FF4D2E] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#FF6247] disabled:cursor-not-allowed disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4D2E] focus-visible:ring-offset-2 focus-visible:ring-offset-[#0B0D11]"
          >
            <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{isExporting ? 'Đang xuất...' : 'Xuất video review'}</span>
          </button>
        </div>
      </div>

      {/* Compact mobile navigation row */}
      <nav
        aria-label="Điều hướng di động"
        className="flex md:hidden items-center justify-around border-t border-white/[0.06] bg-[#0B0D11] px-2 py-1.5"
      >
        {NAV_ITEMS.map((item) => {
          const isActive = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectView(item.id)}
              className={`px-2.5 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 rounded ${
                isActive ? 'text-white bg-white/[0.08]' : 'text-zinc-400'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </nav>
    </header>
  );
}
