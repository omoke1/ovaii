import type {
  BlogPost,
  CourierPartner,
  ExitPopupConfig,
  FeaturedBrandItem,
  FooterConfig,
  FooterNewsletterConfig,
  StorePageRecord,
  TopUtilityBarConfig,
} from '../types.ts';
import { EDITORIAL_IMAGES, LABEL_IMAGES, SNEAKER_IMAGES } from './catalog.ts';

export const INITIAL_COURIERS: CourierPartner[] = [
  {
    id: 'cr-dhl',
    name: 'DHL Express',
    code: 'DHL',
    serviceLevel: 'Express Next-Day Air',
    etaText: 'Next working day',
    rate: 9.95,
    trackingUrlTemplate: 'https://www.dhl.com/global-en/home/tracking.html?tracking-id={tracking}',
    regions: 'UK, Europe, US & Worldwide',
    supportsExpress: true,
    active: true,
    isDefaultExpress: true,
  },
  {
    id: 'cr-royalmail',
    name: 'Royal Mail Tracked 24',
    code: 'RM24',
    serviceLevel: 'Standard Tracked',
    etaText: '2–3 working days',
    rate: 4.95,
    trackingUrlTemplate: 'https://www.royalmail.com/track-your-item#/tracking-results/{tracking}',
    regions: 'United Kingdom & Northern Ireland',
    supportsExpress: false,
    active: true,
    isDefaultStandard: true,
  },
  {
    id: 'cr-dpd',
    name: 'DPD Local',
    code: 'DPD',
    serviceLevel: '1-Hour Delivery Slot',
    etaText: '1–2 working days',
    rate: 5.95,
    trackingUrlTemplate: 'https://www.dpd.co.uk/apps/tracking/?reference={tracking}',
    regions: 'UK & EU Hubs',
    supportsExpress: false,
    active: true,
  },
  {
    id: 'cr-gigl',
    name: 'GIG Logistics',
    code: 'GIGL',
    serviceLevel: 'Priority Regional Dispatch',
    etaText: '2–4 working days',
    rate: 4.5,
    trackingUrlTemplate: 'https://giglogistics.com/track?waybill={tracking}',
    regions: 'Nigeria, Ghana & West Africa',
    supportsExpress: true,
    active: true,
  },
];

export function buildCarrierTrackingUrl(
  template: string | undefined,
  trackingNumber: string | undefined
): string | null {
  const cleanCode = (trackingNumber || '').trim();
  const cleanTpl = (template || '').trim();
  if (!cleanCode || !cleanTpl) return null;
  if (cleanTpl.includes('{tracking}')) {
    return cleanTpl.replace(/\{tracking\}/g, encodeURIComponent(cleanCode));
  }
  return `${cleanTpl}${cleanTpl.includes('?') ? '&' : '?'}tracking=${encodeURIComponent(cleanCode)}`;
}

export function isPostVisibleOnStorefront(post: BlogPost, nowMs = Date.now()): boolean {
  if (post.status === 'Published') return true;
  if (post.status === 'Scheduled' && post.scheduledAt) {
    const targetMs = new Date(post.scheduledAt).getTime();
    return Number.isFinite(targetMs) && nowMs >= targetMs;
  }
  return false;
}

export const DEFAULT_BLOG_CATEGORIES: string[] = [
  'Style Guide',
  'Trend Report',
  'Lookbook',
  'Brand Spotlight',
  'Care & Fit',
];

export const DEFAULT_TOP_UTILITY_BAR: TopUtilityBarConfig = {
  enabled: true,
  leftNotice: 'New Season Edit · Express Worldwide Delivery',
  highlightEnabled: true,
  highlightLabel: 'Download our new app',
  highlightBg: '#0b2f76',
  highlightAction: 'app-modal',
  highlightTarget: '',
  links: [
    { id: 'tb-blog', label: 'Journal & Style Blog', linkType: 'blog', target: '', active: true },
    { id: 'tb-track', label: 'Track Order', linkType: 'route', target: 'track', active: true },
    { id: 'tb-faq', label: 'Help & FAQs', linkType: 'route', target: 'faq', active: true },
  ],
  showCurrencySelector: true,
};

export const INITIAL_FEATURED_BRANDS: FeaturedBrandItem[] = [
  {
    id: 'br-adidas',
    name: 'adidas',
    image: LABEL_IMAGES.adidas,
    department: 'women',
    category: 'Footwear',
    featuredTile: true,
    showInStrip: true,
    overlayStyle: 'image-only',
    active: true,
  },
  {
    id: 'br-mango',
    name: 'Mango',
    image: LABEL_IMAGES.mango,
    department: 'women',
    category: 'Outerwear',
    featuredTile: true,
    showInStrip: true,
    overlayStyle: 'image-only',
    active: true,
  },
  {
    id: 'br-ovaii',
    name: 'ovaii design',
    image: LABEL_IMAGES.ovaii,
    department: 'women',
    category: 'Tops & Knitwear',
    featuredTile: true,
    showInStrip: true,
    overlayStyle: 'ovaii-badge',
    active: true,
  },
  {
    id: 'br-topshop',
    name: 'Topshop',
    image: `${LABEL_IMAGES.topshop}?v=2`,
    department: 'women',
    category: 'Tailoring',
    featuredTile: true,
    showInStrip: true,
    overlayStyle: 'image-only',
    active: true,
  },
  { id: 'br-arrange', name: 'ARRANGE', department: 'women', featuredTile: false, showInStrip: true, active: true },
  { id: 'br-topman', name: 'Topman', department: 'men', featuredTile: false, showInStrip: true, active: true },
  { id: 'br-allsaints', name: 'AllSaints', department: 'all', featuredTile: false, showInStrip: true, active: true },
  { id: 'br-carhartt', name: 'Carhartt WIP', department: 'men', featuredTile: false, showInStrip: true, active: true },
  { id: 'br-nb', name: 'New Balance', image: SNEAKER_IMAGES.nb2010, department: 'all', category: 'Footwear', featuredTile: false, showInStrip: true, overlayStyle: 'title-bottom', active: true },
  { id: 'br-weekday', name: 'Weekday', department: 'all', featuredTile: false, showInStrip: true, active: true },
  { id: 'br-cos', name: 'COS', department: 'all', featuredTile: false, showInStrip: true, active: true },
];

export const DEFAULT_FOOTER_CONFIG: FooterConfig = {
  columns: [
    {
      id: 'col-help',
      heading: 'Help & Information',
      links: [
        { id: 'fl-track', label: 'Track order', linkType: 'route', target: 'track' },
        { id: 'fl-returns', label: 'Returns & exchanges', linkType: 'route', target: 'account' },
        {
          id: 'fl-wa',
          label: 'WhatsApp support',
          linkType: 'url',
          target: 'https://wa.me/442079460821?text=Hi%20OVAII%20Support%2C%20I%20need%20help%20with%20an%20order.',
          highlight: true,
        },
        { id: 'fl-delivery', label: 'Delivery & Returns', linkType: 'page', target: 'delivery' },
        { id: 'fl-faq', label: 'FAQs & Help', linkType: 'page', target: 'faq' },
      ],
    },
    {
      id: 'col-shop',
      heading: 'Shop & Editorial',
      links: [
        { id: 'fl-women', label: 'Women', linkType: 'route', target: 'women' },
        { id: 'fl-men', label: 'Men', linkType: 'route', target: 'men' },
        { id: 'fl-new', label: 'New In', linkType: 'route', target: 'new' },
        { id: 'fl-sale', label: 'Sale Outlet', linkType: 'route', target: 'sale' },
        { id: 'fl-brands', label: 'Brands', linkType: 'route', target: 'brands' },
        { id: 'fl-collections', label: 'Collections', linkType: 'route', target: 'collections' },
        { id: 'fl-blog', label: 'Journal & Style Blog', linkType: 'blog', target: '' },
      ],
    },
    {
      id: 'col-dash',
      heading: 'Company',
      links: [
        { id: 'fl-account', label: 'My Account', linkType: 'route', target: 'account' },
        { id: 'fl-saved', label: 'Saved Items', linkType: 'route', target: 'saved' },
        { id: 'fl-bag', label: 'Shopping Bag', linkType: 'route', target: 'bag' },
        { id: 'fl-about', label: 'About OVAII', linkType: 'page', target: 'about' },
      ],
    },
  ],
  brandBlurb:
    'UK-based fashion house rooted in African contemporary style and open to global design—tailoring, outerwear, curated labels, and worldwide delivery.',
  copyrightText: '© 2026 OVAII',
  bottomLinks: [
    { id: 'fb-privacy', label: 'Privacy & Cookies', linkType: 'page', target: 'privacy' },
    { id: 'fb-terms', label: 'Terms & Conditions', linkType: 'page', target: 'terms' },
    { id: 'fb-faq', label: 'FAQs', linkType: 'page', target: 'faq' },
    { id: 'fb-blog', label: 'Blog', linkType: 'blog', target: '' },
  ],
  newsletter: {
    enabled: true,
    eyebrow: 'Join the List',
    heading: 'First look at new drops & private sales',
    subtext: 'Subscribe for weekly edits, London & global releases, and subscriber-only offers.',
    placeholder: 'Enter your email address',
    buttonLabel: 'Subscribe',
    successMessage: 'You’re in. Watch your inbox for new arrivals and exclusive offers.',
    privacyNote: 'Unsubscribe anytime. No spam.',
  },
};

export const DEFAULT_FOOTER_NEWSLETTER: FooterNewsletterConfig = {
  enabled: true,
  eyebrow: 'Join the List',
  heading: 'First look at new drops & private sales',
  subtext: 'Subscribe for weekly edits, London & global releases, and subscriber-only offers.',
  placeholder: 'Enter your email address',
  buttonLabel: 'Subscribe',
  successMessage: 'You’re in. Watch your inbox for new arrivals and exclusive offers.',
  privacyNote: 'Unsubscribe anytime. No spam.',
};

export const DEFAULT_EXIT_POPUP_CONFIG: ExitPopupConfig = {
  enabled: true,
  mode: 'newsletter',
  eyebrow: 'Before you go',
  headline: 'Unlock 15% off your first order',
  bodyText:
    'Join the OVAII newsletter for early access to seasonal drops, private sales, and subscriber-only bonuses.',
  promoCode: 'OVAII15',
  showEmailInput: true,
  emailPlaceholder: 'Enter your email address',
  ctaLabel: 'Join & Claim 15% Off',
  ctaLinkType: 'route',
  ctaTarget: 'sale',
  dismissLabel: 'No thanks, continue browsing',
  imageUrl: EDITORIAL_IMAGES.womenHero,
  delaySeconds: 4,
  frequencyHours: 24,
  enableMobileTrigger: true,
  hideForSubscribed: true,
  accentColor: '#018849',
};

export const INITIAL_STORE_PAGES: StorePageRecord[] = [
  {
    id: 'pg-faq',
    slug: 'faq',
    eyebrow: 'Help Centre',
    title: 'Frequently Asked Questions',
    metaDescription:
      'Find answers on sizing, live variant stock, express worldwide delivery, order tracking, returns, and payment methods at OVAII.',
    bodyParagraphs: [
      'Browse quick answers to the most common questions about shopping, variant sizing, worldwide shipping, and easy returns at OVAII.',
    ],
    faqs: [
      {
        q: 'How long does delivery take?',
        a: 'Standard delivery arrives in 3–5 working days. Express next-day delivery is available on orders placed before 8pm (Monday–Friday). Live tracking links are sent automatically via email and WhatsApp.',
      },
      {
        q: 'How do I check stock for my exact size and colour?',
        a: 'Every product page shows real-time inventory per colour and size. If a size displays "Out of stock", click "Notify me when back in stock" to be alerted first when we restock.',
      },
      {
        q: 'What is your returns & exchanges policy?',
        a: 'Unworn items with original tags can be returned or exchanged within 28 days of delivery. You can submit a return or exchange request directly inside your Customer Dashboard.',
      },
      {
        q: 'Can I track an order without creating an account?',
        a: 'Yes! Visit the Track Order page and enter your order number (for example #OV1024) or tracking code to see live courier milestones.',
      },
      {
        q: 'Which payment methods do you accept?',
        a: 'We accept major debit/credit cards, PayPal, and bank transfers depending on your region. All totals can be viewed in USD, NGN, or GBP.',
      },
    ],
    status: 'Published',
    updatedAt: '18 Dec 2026',
    isSystem: true,
  },
  {
    id: 'pg-delivery',
    slug: 'delivery',
    eyebrow: 'Shipping & Exchanges',
    title: 'Delivery & Returns Policy',
    metaDescription:
      'Standard and next-day express worldwide delivery rates, tracking updates, and 28-day hassle-free returns at OVAII.',
    bodyParagraphs: [
      'Orders placed before 8pm Monday–Friday qualify for next-day express dispatch. Standard tracked delivery arrives within 3–5 working days.',
      'All orders include automated email and WhatsApp confirmation notifications along with live courier tracking numbers and downloadable invoices.',
      'Returns and size exchanges are free within 28 days via your Customer Dashboard for unworn items with original tags attached.',
    ],
    status: 'Published',
    updatedAt: '18 Dec 2026',
    isSystem: true,
  },
  {
    id: 'pg-privacy',
    slug: 'privacy',
    eyebrow: 'Legal & Privacy',
    title: 'Privacy & Cookies Policy',
    metaDescription:
      'Learn how OVAII protects customer data, order history, account preferences, and essential shopping cookies.',
    bodyParagraphs: [
      'At OVAII, we respect your privacy and collect only the details required to process orders, provide live delivery tracking, save your wishlist, and deliver responsive customer support.',
      'You can update your contact preferences, marketing opt-in, and saved delivery addresses anytime from your Customer Dashboard. We never sell personal customer information to third parties.',
      'Essential browser storage keeps your shopping bag, saved items, selected currency, and recently viewed products synced smoothly across sessions.',
    ],
    status: 'Published',
    updatedAt: '18 Dec 2026',
    isSystem: true,
  },
  {
    id: 'pg-terms',
    slug: 'terms',
    eyebrow: 'Legal & Ordering',
    title: 'Terms & Conditions',
    metaDescription:
      'Review OVAII storefront terms, promotional discount rules, variant stock reservations, and order conditions.',
    bodyParagraphs: [
      'All prices listed on OVAII are subject to availability and promotional rules. Promotional discount codes cannot be combined unless explicitly stated at checkout.',
      'Orders are confirmed once payment is verified. Variant inventory by colour and size is reserved upon checkout completion. If an item becomes unexpectedly unavailable, a full refund or priority exchange is issued promptly.',
    ],
    status: 'Published',
    updatedAt: '18 Dec 2026',
    isSystem: true,
  },
  {
    id: 'pg-about',
    slug: 'about',
    eyebrow: 'Our Story',
    title: 'About OVAII',
    metaDescription:
      'Discover OVAII — a UK-based fashion house rooted in African contemporary design alongside global tailoring, footwear, and independent labels.',
    bodyParagraphs: [
      'Based in London, OVAII is a UK fashion house rooted in African contemporary aesthetics and shaped for a global wardrobe without creative boundaries. From heritage-inspired silhouettes and sharp tailoring to technical outerwear and heavyweight everyday jersey, every edit bridges culture and modern utility.',
      'Alongside our signature ovaii pieces, we curate sought-after international labels including Adidas, Mango, Topshop, Topman, Carhartt WIP, and New Balance—delivered tracked across the UK and worldwide.',
    ],
    status: 'Published',
    updatedAt: '20 Dec 2026',
  },
];

export const INITIAL_BLOG_POSTS: BlogPost[] = [
  {
    id: 'post-skater-tee-guide',
    title: 'How to Style an Oversized Skater Tee for Every Season',
    slug: 'how-to-style-oversized-skater-tee',
    excerpt:
      'From relaxed tailored trousers to layered winter trench coats, discover five effortless ways to dress up our bestselling heavyweight skater t-shirt.',
    content: `## Why the Heavyweight Skater Silhouette Works Everywhere
An oversized long-sleeve skater tee bridges the gap between off-duty comfort and clean editorial structure. The dropped shoulder line creates relaxed proportion on top, leaving plenty of room to anchor the look with wide-leg tailoring or crisp denim.

## Three Foolproof Outfit Formulas
- Monochrome Street Edit: Pair our black skater tee with wide pleated trousers and retro white trainers for an effortless gallery-ready silhouette.
- Layered Winter Tailoring: Wear it beneath a charcoal wool trench or camel double-breasted coat so the extended cuffs peek cleanly past the outer sleeve.
- Weekend Minimalism: Tuck the front hem lightly into relaxed straight denim and finish with textured leather accessories.

## Care Tips to Keep Jersey Looking Sharp
Wash inside out at 30°C with similar tones and dry flat to preserve the deep carbon dye and crisp collar ribbing wear after wear.`,
    coverImage: EDITORIAL_IMAGES.skaterTeeBlack,
    category: 'Style Guide',
    author: 'Maya Lin · Fashion Editor',
    readTimeMinutes: 4,
    tags: ['Skater Tee', 'Layering', 'Outfit Guide', 'ovaii design'],
    focusKeyword: 'oversized skater tee',
    metaTitle: 'How to Style an Oversized Skater Tee | OVAII Journal',
    metaDescription:
      'Learn five effortless ways to style an oversized long-sleeve skater tee with tailored trousers, coats, and trainers in this OVAII style guide.',
    linkedProductIds: ['211510979', '211520303', '211511101'],
    featured: true,
    status: 'Published',
    publishedAt: '16 Dec 2026',
    updatedAt: '18 Dec 2026',
  },
  {
    id: 'post-winter-outerwear-edit',
    title: 'Autumn/Winter Outerwear Edit: Wool Overcoats vs Cropped Bombers',
    slug: 'autumn-winter-outerwear-edit-overcoats-bombers',
    excerpt:
      'Comparing structured wool coats and relaxed slate cropped bombers to help you invest in the right cold-weather staple.',
    content: `## Choosing Between Structure and Edge
Cold-weather dressing comes down to silhouette balance. Longline wool overcoats elongate tailored outfits and eveningwear, while cropped bombers inject everyday energy over heavyweight hoodies and cargo trousers.

## When to Reach for a Longline Wool Coat
- Over sharp office tailoring or knit turtlenecks where clean lapels frame the neckline.
- Paired with satin midi dresses to add effortless warmth without hiding fluid drape.

## Why Cropped Bombers Lead Casual Rotation
- Higher waist proportions highlight wide trousers, denim, and chunky court trainers.
- Water-resistant nylon shells handle unpredictable city weather with zero bulk.`,
    coverImage: EDITORIAL_IMAGES.menCoat,
    category: 'Trend Report',
    author: 'Daniel Okoro · Menswear Lead',
    readTimeMinutes: 5,
    tags: ['Outerwear', 'Wool Overcoat', 'Bomber Jacket', 'Winter'],
    focusKeyword: 'winter outerwear coats bombers',
    metaTitle: 'Winter Outerwear Edit: Overcoats vs Bombers | OVAII Journal',
    metaDescription:
      'Compare double-breasted wool overcoats and cropped bomber jackets for winter layering across womenswear and menswear at OVAII.',
    linkedProductIds: ['m-camel-coat', 'm-bomber-olive', 'w-wool-trench'],
    featured: false,
    status: 'Published',
    publishedAt: '14 Dec 2026',
    updatedAt: '16 Dec 2026',
  },
  {
    id: 'post-tailoring-fit-guide',
    title: 'The Complete Fit Guide: Choosing Regular, Tall, Petite & Curve Cuts',
    slug: 'complete-fit-guide-regular-tall-petite-curve',
    excerpt:
      'Confident sizing starts with garment proportions. Here is how OVAII adjusts sleeve lengths, rises, and shoulder seams across every fit range.',
    content: `## Proportion Over Guesswork
Two garments with the same chest measurement can feel completely different once shoulder drop, torso rise, and sleeve taper shift. That is why every product page lists exact model stats alongside Regular, Tall, Petite, and Curve options.

## Quick Measurements to Check Before Ordering
- Sleeve & Inseam Drop: Petite cuts shorten sleeves and trouser inseams by 2–3cm without tightening the hip. Tall options add 3–5cm so cuffs hit cleanly at the wrist or ankle.
- Waist-to-Hip Ratio: Curve tailoring maintains a contoured waist while adding comfort through the seat and thigh.

## Need an Alternative Size Fast?
Use our instant 28-day exchange workflow directly inside your Customer Dashboard if you want to swap between cuts.`,
    coverImage: EDITORIAL_IMAGES.womenBlazer,
    category: 'Care & Fit',
    author: 'Soraia Patel · Fit & Studio Director',
    readTimeMinutes: 4,
    tags: ['Sizing Guide', 'Tailoring', 'Petite', 'Tall', 'Curve'],
    focusKeyword: 'fashion fit sizing guide',
    metaTitle: 'Complete Fit & Sizing Guide: Regular, Tall, Petite | OVAII',
    metaDescription:
      'Understand how OVAII tailors Regular, Tall, Petite, and Curve garments for confident online sizing and zero-stress exchanges.',
    linkedProductIds: ['w-stone-blazer', 'w-wide-trouser'],
    featured: false,
    status: 'Published',
    publishedAt: '11 Dec 2026',
    updatedAt: '12 Dec 2026',
  },
  {
    id: 'post-footwear-rotation',
    title: '5 Iconic Trainers That Anchor Tailoring and Everyday Denim',
    slug: 'iconic-trainers-tailoring-everyday-denim',
    excerpt:
      'Low-profile court runners, chunky retro silhouettes, and checkerboard classics that elevate any outfit from morning coffee to late studio hours.',
    content: `## Footwear as the Outfit Foundation
Swapping heels or dress boots for architectural trainers instantly modernises wide-leg trousers and structured blazers. Look for textured suede overlays and tonal neutral palettes that pair smoothly with black, cream, and slate.

## Our Top Silhouettes This Season
- Retro sculpted runners bring athletic proportion to long wool coats.
- Classic canvas slip-ons keep oversized hoodies and skater tees sharp and grounded.`,
    coverImage: SNEAKER_IMAGES.nb2010,
    category: 'Lookbook',
    author: 'OVAII Studio Editorial',
    readTimeMinutes: 3,
    tags: ['Footwear', 'Trainers', 'Adidas', 'New Balance'],
    focusKeyword: 'everyday fashion trainers',
    metaTitle: '5 Iconic Trainers for Tailoring & Denim | OVAII Journal',
    metaDescription:
      'Discover the best Adidas, New Balance, and retro trainers to wear with tailoring and everyday denim this season at OVAII.',
    linkedProductIds: ['w-adidas-falcon', 'm-nb-2010', 'w-vans-checker'],
    featured: false,
    status: 'Published',
    publishedAt: '08 Dec 2026',
    updatedAt: '08 Dec 2026',
  },
  {
    id: 'post-atelier-capsule-preview',
    title: 'Inside the Tailored Atelier Drop: Relaxed Wool & Satin Coordinates',
    slug: 'inside-tailored-atelier-drop-wool-satin',
    excerpt:
      'A first look at our upcoming architectural tailoring edit built for crisp winter layering and evening transitions.',
    content: `## Architectural Cuts for Day-to-Evening
Softened shoulders and draped wool-blend trousers remove stiffness from formal tailoring while keeping every silhouette razor-sharp.

## Pieces Launching This Week
- Stone Studio Double-Breasted Blazer crafted for relaxed layering.
- Espresso Satin Bias Slip Dress designed to sit smoothly beneath tailored coats.`,
    coverImage: EDITORIAL_IMAGES.menCoat,
    category: 'Trend Report',
    author: 'OVAII Atelier Desk',
    readTimeMinutes: 3,
    tags: ['Tailoring', 'Atelier', 'New Season'],
    focusKeyword: 'tailored atelier wool satin',
    metaTitle: 'Inside the Tailored Atelier Drop | OVAII Journal',
    metaDescription:
      'Preview the upcoming OVAII Tailored Atelier edit featuring relaxed wool blazers, wide-leg trousers, and satin coordinates.',
    linkedProductIds: ['w-stone-blazer', 'm-charcoal-coat', 'w-satin-dress'],
    featuredCollectionName: 'Evening Atelier',
    featured: false,
    status: 'Scheduled',
    scheduledAt: '2026-12-22T09:00',
    publishedAt: '22 Dec 2026',
    updatedAt: '19 Dec 2026',
  },
];
