import {
  FileSpreadsheet,
  FileText,
  FileType2,
  LayoutGrid,
  X,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useOffly } from '@/store/useOfflyStore';

export function TabBar() {
  const { tabs, activeTabId, setActiveTab, closeTab } = useOffly();

  return (
    <div className="flex h-9 shrink-0 items-center overflow-x-auto border-b border-border bg-bg-secondary select-none">
      {tabs.map((tab) => {
        const active = tab.id === activeTabId;
        const Icon =
          tab.kind === 'dashboard'
            ? LayoutGrid
            : tab.kind === 'sheet'
              ? FileSpreadsheet
              : tab.kind === 'pdf'
                ? FileType2
                : FileText;
        return (
          <div
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={cn(
              'group flex h-full max-w-[210px] shrink-0 cursor-pointer items-center gap-2 border-r border-border px-3 text-[12px] transition',
              active
                ? 'border-t-2 border-t-text-primary bg-bg-primary text-text-primary'
                : 'border-t-2 border-t-transparent bg-bg-secondary text-text-secondary hover:bg-bg-elevated hover:text-text-primary',
            )}
          >
            <Icon className="h-3.5 w-3.5 shrink-0 text-text-muted" />
            <span className="truncate">{tab.title}</span>
            {tab.dirty && (
              <span
                className="h-1.5 w-1.5 shrink-0 rounded-full bg-text-primary"
                title="Unsaved changes"
              />
            )}
            {tab.id !== '__dashboard__' && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  closeTab(tab.id);
                }}
                className="ml-0.5 rounded p-0.5 text-text-muted opacity-0 transition hover:bg-bg-elevated hover:text-text-primary group-hover:opacity-100"
                aria-label={`Close ${tab.title}`}
              >
                <X className="h-3 w-3" />
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
}
