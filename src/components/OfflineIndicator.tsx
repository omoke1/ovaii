import React, { useEffect, useState } from 'react';
import { WifiOff } from 'lucide-react';

export const OfflineIndicator: React.FC = () => {
  const [isOffline, setIsOffline] = useState(
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  );

  useEffect(() => {
    const onOffline = () => setIsOffline(true);
    const onOnline = () => setIsOffline(false);
    window.addEventListener('offline', onOffline);
    window.addEventListener('online', onOnline);
    return () => {
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('online', onOnline);
    };
  }, []);

  if (!isOffline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-4 left-4 z-[115] flex items-center gap-2 bg-neutral-950 text-white px-3.5 py-2 text-[11px] font-bold tracking-wide shadow-lg border border-neutral-800"
    >
      <WifiOff className="w-3.5 h-3.5 text-amber-400" />
      <span>Offline mode — browsing cached items</span>
    </div>
  );
};
