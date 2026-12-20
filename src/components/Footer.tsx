import { DEFAULT_FOOTER_CONFIG } from '../data/cmsSeeds';
import type { CmsLinkType, FooterConfig, RoutePath, StoreSettings } from '../types';

interface FooterProps {
  footerConfig?: FooterConfig;
  settings?: StoreSettings;
  onNavigate: (route: RoutePath) => void;
  onOpenCmsLink?: (linkType: CmsLinkType, target: string) => void;
}

export function Footer({
  footerConfig = DEFAULT_FOOTER_CONFIG,
  settings,
  onNavigate,
  onOpenCmsLink,
}: FooterProps) {
  const triggerLink = (linkType: CmsLinkType, target: string) => {
    if (onOpenCmsLink) {
      onOpenCmsLink(linkType, target);
      return;
    }
    if (linkType === 'blog') {
      onNavigate('blog');
    } else if (linkType === 'url' && /^https?:\/\//i.test(target)) {
      window.open(target, '_blank', 'noopener,noreferrer');
    } else if (linkType === 'route') {
      onNavigate((target as RoutePath) || 'home');
    }
  };

  const storeNameLower = (settings?.storeName || 'ovaii').toLowerCase();
  const currencyLabel =
    settings?.currency === 'GBP'
      ? 'United Kingdom (GBP £)'
      : settings?.currency === 'NGN'
        ? 'Nigeria (NGN ₦)'
        : 'United States (USD $)';

  return (
    <footer className="border-t border-neutral-200 bg-[#eeeeee] text-neutral-700 mt-20">
      <div className="w-full px-4 sm:px-6 lg:px-8 py-12 grid grid-cols-2 md:grid-cols-4 gap-10">
        {footerConfig.columns.map((col) => (
          <div key={col.id}>
            <h3 className="text-xs font-extrabold tracking-[0.06em] uppercase text-neutral-950 mb-4">
              {col.heading}
            </h3>
            <ul className="space-y-2 text-xs text-neutral-600">
              {col.links.map((link) => (
                <li key={link.id}>
                  {link.linkType === 'url' ? (
                    <a
                      href={link.target}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={`hover:underline underline-offset-4 transition-colors ${
                        link.highlight
                          ? 'text-[#018849] font-semibold'
                          : 'text-neutral-600 hover:text-neutral-950'
                      }`}
                    >
                      {link.label}
                    </a>
                  ) : (
                    <button
                      type="button"
                      onClick={() => triggerLink(link.linkType, link.target)}
                      className={`text-left hover:underline underline-offset-4 transition-colors ${
                        link.highlight
                          ? 'text-[#018849] font-semibold'
                          : 'text-neutral-600 hover:text-neutral-950'
                      }`}
                    >
                      {link.label}
                    </button>
                  )}
                </li>
              ))}
            </ul>
          </div>
        ))}

        <div>
          <p className="text-2xl font-extrabold tracking-[-0.07em] text-neutral-950 leading-none mb-3">
            {storeNameLower}
          </p>
          <p className="text-xs text-neutral-600 leading-relaxed max-w-xs">
            {footerConfig.brandBlurb}
          </p>
          <p className="mt-2.5 text-[11px] font-semibold text-neutral-700">
            Shopping in: {currencyLabel}
          </p>
        </div>
      </div>

      <div className="bg-[#dddddd]">
        <div className="w-full px-4 sm:px-6 lg:px-8 py-4 flex flex-col sm:flex-row items-center justify-between gap-2 text-[11px] text-neutral-600">
          <span>{footerConfig.copyrightText}</span>
          <div className="flex flex-wrap items-center gap-3">
            {footerConfig.bottomLinks.map((link, idx) => (
              <span key={link.id} className="inline-flex items-center gap-3">
                {idx > 0 && <span aria-hidden="true">|</span>}
                <button
                  type="button"
                  onClick={() => triggerLink(link.linkType, link.target)}
                  className="hover:text-neutral-950 hover:underline underline-offset-4"
                >
                  {link.label}
                </button>
              </span>
            ))}
          </div>
        </div>
      </div>
    </footer>
  );
}

