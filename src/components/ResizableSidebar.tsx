import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

interface ResizableSidebarProps {
  storageKey: string;
  defaultWidth?: number;
  minWidth?: number;
  maxWidth?: number;
  collapsedWidth?: number;
  className?: string;
  children: (collapsed: boolean, toggleCollapse: () => void) => ReactNode;
}

interface StoredSidebarState {
  width: number;
  collapsed: boolean;
}

function readStored(key: string, defaultWidth: number): StoredSidebarState {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return { width: defaultWidth, collapsed: false };
    const parsed = JSON.parse(raw) as Partial<StoredSidebarState>;
    if (typeof parsed.width === 'number') {
      return {
        width: parsed.width,
        collapsed: Boolean(parsed.collapsed),
      };
    }
  } catch {}
  return { width: defaultWidth, collapsed: false };
}

export function ResizableSidebar({
  storageKey,
  defaultWidth = 244,
  minWidth = 180,
  maxWidth = 380,
  collapsedWidth = 68,
  className = '',
  children,
}: ResizableSidebarProps) {
  const initial = readStored(storageKey, defaultWidth);
  const [width, setWidth] = useState<number>(() =>
    Math.min(maxWidth, Math.max(minWidth, initial.width))
  );
  const [collapsed, setCollapsed] = useState<boolean>(initial.collapsed);
  const [dragging, setDragging] = useState(false);

  const asideRef = useRef<HTMLElement | null>(null);
  const startXRef = useRef(0);
  const startWidthRef = useRef(width);

  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify({ width, collapsed }));
    } catch {}
  }, [storageKey, width, collapsed]);

  useEffect(() => {
    if (!dragging) return;

    const handleMove = (e: MouseEvent) => {
      const delta = e.clientX - startXRef.current;
      const next = startWidthRef.current + delta;
      if (next < minWidth - 48) {
        setCollapsed(true);
      } else {
        setCollapsed(false);
        setWidth(Math.min(maxWidth, Math.max(minWidth, next)));
      }
    };

    const handleUp = () => {
      setDragging(false);
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
    };

    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';
    window.addEventListener('mousemove', handleMove);
    window.addEventListener('mouseup', handleUp);
    return () => {
      window.removeEventListener('mousemove', handleMove);
      window.removeEventListener('mouseup', handleUp);
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
    };
  }, [dragging, minWidth, maxWidth]);

  const handleMouseDown = useCallback(
    (e: React.MouseEvent) => {
      e.preventDefault();
      startXRef.current = e.clientX;
      startWidthRef.current = collapsed ? collapsedWidth : width;
      setDragging(true);
    },
    [collapsed, collapsedWidth, width]
  );

  const toggleCollapse = useCallback(() => {
    setCollapsed((c) => !c);
  }, []);

  const currentWidth = collapsed ? collapsedWidth : width;

  return (
    <aside
      ref={asideRef}
      style={{ width: `${currentWidth}px` }}
      className={`hidden lg:flex relative shrink-0 flex-col bg-white border-r border-neutral-200 select-none ${
        dragging ? '' : 'transition-[width] duration-150 ease-out'
      } ${className}`}
    >
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden select-text">
        {children(collapsed, toggleCollapse)}
      </div>

      {/* Draggable Vertical Resize Divider */}
      <div
        role="separator"
        aria-orientation="vertical"
        aria-label="Drag to resize sidebar or double-click to collapse"
        title="Drag to resize · Double-click to collapse"
        onMouseDown={handleMouseDown}
        onDoubleClick={toggleCollapse}
        className={`group absolute top-0 -right-[3px] h-full w-[7px] cursor-col-resize z-20 flex items-center justify-center ${
          dragging ? 'bg-neutral-950/15' : 'hover:bg-neutral-950/10'
        }`}
      >
        <div
          className={`w-[2px] h-full transition-colors ${
            dragging ? 'bg-neutral-950' : 'bg-transparent group-hover:bg-neutral-400'
          }`}
        />
      </div>

      {/* Crisp Collapse / Expand Pill Toggle */}
      <button
        type="button"
        onClick={toggleCollapse}
        aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        className="absolute top-6 -right-3 z-30 w-6 h-6 rounded-full bg-white border border-neutral-300 shadow-sm flex items-center justify-center text-neutral-600 hover:text-neutral-950 hover:border-neutral-950 transition-colors"
      >
        {collapsed ? (
          <ChevronRight className="w-3.5 h-3.5" />
        ) : (
          <ChevronLeft className="w-3.5 h-3.5" />
        )}
      </button>
    </aside>
  );
}
