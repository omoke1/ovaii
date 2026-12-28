import React, { useState } from 'react';
import { Download, Share, PlusSquare, Check, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  label?: string;
  className?: string;
  variant?: 'solid' | 'outline' | 'subtle';
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  label = 'Install app',
  className = '',
  variant = 'solid',
}) => {
  const { canInstallPrompt, isInstalled, isStandalone, isIOS, promptInstall } = usePWAInstall();
  const [showInstructions, setShowInstructions] = useState(false);

  if (isInstalled || isStandalone) {
    return (
      <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.08em] text-[#0c5d37]">
        <Check className="w-3.5 h-3.5" /> App installed
      </span>
    );
  }

  const baseStyles =
    variant === 'solid'
      ? 'bg-neutral-950 text-white hover:bg-neutral-800'
      : variant === 'outline'
        ? 'border border-neutral-950 text-neutral-950 hover:bg-neutral-950 hover:text-white'
        : 'bg-neutral-100 text-neutral-950 hover:bg-neutral-200';

  const handleClick = async () => {
    if (canInstallPrompt) {
      await promptInstall();
      return;
    }
    setShowInstructions(true);
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className={`inline-flex items-center justify-center gap-2 px-4 py-2.5 text-[11px] font-extrabold uppercase tracking-[0.1em] transition-colors cursor-pointer ${baseStyles} ${className}`}
      >
        <Download className="w-3.5 h-3.5" />
        {label}
      </button>

      {showInstructions && (
        <div
          className="fixed inset-0 z-[120] bg-black/60 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Install OVAII App"
          onClick={() => setShowInstructions(false)}
        >
          <div
            className="bg-white w-full max-w-sm border border-neutral-200 p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 mb-4">
              <div>
                <p className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-neutral-500">
                  Mobile &amp; Desktop App
                </p>
                <h3 className="text-lg font-extrabold tracking-tight text-neutral-950 mt-0.5">
                  Add OVAII to your Home Screen
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowInstructions(false)}
                aria-label="Close install instructions"
                className="p-1 text-neutral-500 hover:text-neutral-950 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isIOS ? (
              <ol className="space-y-3 text-xs text-neutral-700 leading-relaxed">
                <li className="flex items-start gap-2.5">
                  <Share className="w-4 h-4 mt-0.5 shrink-0 text-neutral-950" />
                  <span>
                    Tap the <strong>Share</strong> button in Safari&apos;s toolbar.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <PlusSquare className="w-4 h-4 mt-0.5 shrink-0 text-neutral-950" />
                  <span>
                    Scroll down and select <strong>Add to Home Screen</strong>.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <Check className="w-4 h-4 mt-0.5 shrink-0 text-neutral-950" />
                  <span>
                    Tap <strong>Add</strong> to launch OVAII full-screen anytime.
                  </span>
                </li>
              </ol>
            ) : (
              <div className="space-y-2.5 text-xs text-neutral-700 leading-relaxed">
                <p>
                  Open your browser menu (⋮ or share icon) and select{' '}
                  <strong>Install app</strong> or <strong>Add to Home screen</strong>.
                </p>
                <p className="text-neutral-500">
                  You&apos;ll get instant full-screen access, faster browsing, and offline viewing for saved pieces.
                </p>
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowInstructions(false)}
              className="mt-5 w-full bg-neutral-950 text-white py-2.5 text-[11px] font-extrabold uppercase tracking-[0.1em] hover:bg-neutral-800 cursor-pointer"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </>
  );
};
