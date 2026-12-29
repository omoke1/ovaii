import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Heart,
  LayoutDashboard,
  Menu,
  Package,
  Plus,
  Search,
  ShoppingBag,
  Smartphone,
  Trash2,
  User,
  X,
} from 'lucide-react';
import { EDITORIAL_IMAGES, LABEL_IMAGES } from '../data/catalog';
import { DEFAULT_TOP_UTILITY_BAR } from '../data/cmsSeeds';
import { containerWidthClass, formatMoney } from '../utils/layout';
import { getComplementaryMatches } from '../utils/pairing';
import type {
  CartItem,
  Category,
  CategoryRecord,
  CmsLinkType,
  CollectionItem,
  Department,
  FitRange,
  Product,
  RoutePath,
  StoreCurrency,
  StoreSettings,
  TopUtilityBarConfig,
} from '../types';
import { PWAInstallButton } from './PWAInstallButton';
import { SmartImage } from './SmartImage';

function FestiveUserIcon({ className = 'w-[22px] h-[22px]' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 26 26"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={className}
    >
      <path
        d="M5.5 22.5C5.5 18.6 8.85 16 13 16C17.15 16 20.5 18.6 20.5 22.5"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
      />
      <circle cx="13" cy="10.2" r="3.7" stroke="currentColor" strokeWidth="1.9" />
      <path
        d="M8.7 7.6C9.3 4.2 12.1 2.2 15.6 2.8C17.6 3.1 19 4.3 19.7 5.7C18.3 5.3 17.3 5.9 16.9 7.2L8.7 7.6Z"
        fill="#d91b3c"
      />
      <rect x="8.1" y="6.7" width="9.4" height="2.1" rx="1.05" fill="#ffffff" />
      <circle cx="19.9" cy="6.2" r="1.45" fill="#ffffff" />
    </svg>
  );
}

interface HeaderProps {
  route: RoutePath;
  products: Product[];
  settings: StoreSettings;
  categories?: CategoryRecord[];
  collections?: CollectionItem[];
  activeDept: Department;
  onDeptChange: (dept: Department) => void;
  onNavigate: (route: RoutePath, presetCategory?: Category, presetFit?: FitRange | 'All') => void;
  bagItems: CartItem[];
  bagCount: number;
  savedCount: number;
  miniBagOpen: boolean;
  miniBagAddedBanner: boolean;
  onToggleMiniBag: () => void;
  onCloseMiniBag: () => void;
  onRemoveBagItem: (key: string) => void;
  onQuickAdd?: (product: Product, size: string) => void;
  onOpenProductById: (productId: string) => void;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  onSearchSubmit: () => void;
  isSignedIn?: boolean;
  adminSignedIn?: boolean;
  customerName?: string;
  onSetSignedIn?: (signedIn: boolean) => void;
  topUtilityBar?: TopUtilityBarConfig;
  onCurrencyChange?: (currency: StoreCurrency) => void;
  onOpenCmsLink?: (linkType: CmsLinkType, target: string) => void;
  onOpenImageSearch?: () => void;
}

const TOP_BAR_BG_CLASSES: Record<string, string> = {
  '#0b2f76': 'bg-[#0b2f76] hover:bg-[#08245c]',
  '#111111': 'bg-neutral-950 hover:bg-neutral-800',
  '#018849': 'bg-[#018849] hover:bg-[#006d3a]',
  '#d01345': 'bg-[#d01345] hover:bg-[#aa0f38]',
};

const CURRENCY_BADGES: Array<{ code: StoreCurrency; flag: string; label: string }> = [
  { code: 'USD', flag: '🇺🇸', label: 'United States (USD $)' },
  { code: 'GBP', flag: '🇬🇧', label: 'United Kingdom (GBP £)' },
  { code: 'NGN', flag: '🇳🇬', label: 'Nigeria (NGN ₦)' },
];

interface SubnavItem {
  label: string;
  route: RoutePath;
  category?: Category;
  accent?: boolean;
  dropdown: {
    products: Array<{ label: string; route: RoutePath; category?: Category; fit?: FitRange }>;
    edits: Array<{ label: string; route: RoutePath; category?: Category; fit?: FitRange }>;
    tiles: Array<{ label: string; image: string; route: RoutePath; category?: Category }>;
  };
}

const WOMEN_SUBNAV: SubnavItem[] = [
  {
    label: 'New in',
    route: 'new',
    dropdown: {
      products: [
        { label: 'View all new arrivals', route: 'new' },
        { label: 'Outerwear & Coats', route: 'women', category: 'Outerwear' },
        { label: 'Dresses & Slips', route: 'women', category: 'Dresses' },
        { label: 'Tailoring & Blazers', route: 'women', category: 'Tailoring' },
        { label: 'Tops & Knitwear', route: 'women', category: 'Tops & Knitwear' },
        { label: 'Shoes & Heels', route: 'women', category: 'Footwear' },
      ],
      edits: [
        { label: 'ovaii design drop', route: 'women', category: 'Tops & Knitwear' },
        { label: 'Winter coats edit', route: 'women', category: 'Outerwear' },
        { label: 'Curve & Tall', route: 'women', fit: 'Curve' },
        { label: 'Petite', route: 'women', fit: 'Petite' },
      ],
      tiles: [
        { label: 'New Outerwear', image: EDITORIAL_IMAGES.womenHero, route: 'women', category: 'Outerwear' },
        { label: 'Skater Tee Drop', image: EDITORIAL_IMAGES.skaterTeeBlack, route: 'product' },
      ],
    },
  },
  {
    label: 'Clothing',
    route: 'women',
    category: 'All',
    dropdown: {
      products: [
        { label: 'All clothing', route: 'women', category: 'All' },
        { label: 'Coats & Jackets', route: 'women', category: 'Outerwear' },
        { label: 'Dresses', route: 'women', category: 'Dresses' },
        { label: 'Suits & Blazers', route: 'women', category: 'Tailoring' },
        { label: 'Tops & Knitwear', route: 'women', category: 'Tops & Knitwear' },
        { label: 'Trousers & Denim', route: 'women', category: 'Trousers & Denim' },
      ],
      edits: [
        { label: 'Regular fit', route: 'women', fit: 'Regular' },
        { label: 'Tall', route: 'women', fit: 'Tall' },
        { label: 'Petite', route: 'women', fit: 'Petite' },
        { label: 'Curve', route: 'women', fit: 'Curve' },
      ],
      tiles: [
        { label: 'Stone Tailoring', image: EDITORIAL_IMAGES.womenBlazer, route: 'women', category: 'Tailoring' },
        { label: 'Evening Satin', image: EDITORIAL_IMAGES.womenDress, route: 'women', category: 'Dresses' },
      ],
    },
  },
  {
    label: 'Dresses',
    route: 'women',
    category: 'Dresses',
    dropdown: {
      products: [
        { label: 'All dresses', route: 'women', category: 'Dresses' },
        { label: 'Satin slip dresses', route: 'women', category: 'Dresses' },
        { label: 'Midi dresses', route: 'women', category: 'Dresses' },
        { label: 'Evening & party', route: 'women', category: 'Dresses' },
      ],
      edits: [
        { label: 'Curve dresses', route: 'women', category: 'Dresses', fit: 'Curve' },
        { label: 'Sale dresses', route: 'sale', category: 'Dresses' },
      ],
      tiles: [
        { label: 'Espresso Satin', image: EDITORIAL_IMAGES.womenDress, route: 'women', category: 'Dresses' },
        { label: 'Pair with Heels', image: EDITORIAL_IMAGES.womenHero, route: 'women', category: 'Footwear' },
      ],
    },
  },
  {
    label: 'Outerwear',
    route: 'women',
    category: 'Outerwear',
    dropdown: {
      products: [
        { label: 'All coats & jackets', route: 'women', category: 'Outerwear' },
        { label: 'Wool trench coats', route: 'women', category: 'Outerwear' },
        { label: 'Tailored blazers', route: 'women', category: 'Tailoring' },
      ],
      edits: [
        { label: 'Autumn / Winter edit', route: 'women', category: 'Outerwear' },
        { label: 'Sale coats', route: 'sale', category: 'Outerwear' },
      ],
      tiles: [
        { label: 'Maxi Trench', image: EDITORIAL_IMAGES.womenHero, route: 'women', category: 'Outerwear' },
        { label: 'MANGO Edit', image: LABEL_IMAGES.mango, route: 'women', category: 'Outerwear' },
      ],
    },
  },
  {
    label: 'Tailoring',
    route: 'women',
    category: 'Tailoring',
    dropdown: {
      products: [
        { label: 'Double-breasted blazers', route: 'women', category: 'Tailoring' },
        { label: 'Wide-leg trousers', route: 'women', category: 'Tailoring' },
        { label: 'Pleated wool trousers', route: 'women', category: 'Trousers & Denim' },
      ],
      edits: [
        { label: 'Tall tailoring', route: 'women', category: 'Tailoring', fit: 'Tall' },
        { label: 'TOPSHOP edit', route: 'women', category: 'Tailoring' },
      ],
      tiles: [
        { label: 'Stone Suiting', image: EDITORIAL_IMAGES.womenBlazer, route: 'women', category: 'Tailoring' },
        { label: 'TOPSHOP', image: LABEL_IMAGES.topshop, route: 'women', category: 'Tailoring' },
      ],
    },
  },
  {
    label: 'Tops',
    route: 'women',
    category: 'Tops & Knitwear',
    dropdown: {
      products: [
        { label: 'All tops & knitwear', route: 'women', category: 'Tops & Knitwear' },
        { label: 'Oversized skater tees', route: 'product' },
        { label: 'Ribbed turtlenecks', route: 'women', category: 'Tops & Knitwear' },
      ],
      edits: [
        { label: 'ovaii design essentials', route: 'women', category: 'Tops & Knitwear' },
        { label: 'Petite tops', route: 'women', category: 'Tops & Knitwear', fit: 'Petite' },
      ],
      tiles: [
        { label: 'Skater Tee Drop', image: EDITORIAL_IMAGES.skaterTeeBlack, route: 'product' },
        { label: 'ovaii design', image: LABEL_IMAGES.ovaii, route: 'women', category: 'Tops & Knitwear' },
      ],
    },
  },
  {
    label: 'Shoes',
    route: 'women',
    category: 'Footwear',
    dropdown: {
      products: [
        { label: 'All footwear', route: 'women', category: 'Footwear' },
        { label: 'Strappy heeled sandals', route: 'women', category: 'Footwear' },
        { label: 'Trainers & sneakers', route: 'men', category: 'Footwear' },
      ],
      edits: [
        { label: 'Evening shoes', route: 'women', category: 'Footwear' },
        { label: 'Sale footwear', route: 'sale', category: 'Footwear' },
      ],
      tiles: [
        { label: 'Occasion Heels', image: EDITORIAL_IMAGES.womenDress, route: 'women', category: 'Footwear' },
        { label: 'Court Classics', image: LABEL_IMAGES.adidas, route: 'women', category: 'Footwear' },
      ],
    },
  },
  {
    label: 'Accessories',
    route: 'women',
    category: 'Accessories',
    dropdown: {
      products: [
        { label: 'All accessories', route: 'women', category: 'Accessories' },
        { label: 'Leather shoulder bags', route: 'women', category: 'Accessories' },
      ],
      edits: [
        { label: 'Sale accessories', route: 'sale', category: 'Accessories' },
        { label: 'Minimalist leather', route: 'women', category: 'Accessories' },
      ],
      tiles: [
        { label: 'Leather Bags', image: EDITORIAL_IMAGES.womenHero, route: 'women', category: 'Accessories' },
        { label: 'New Arrivals', image: EDITORIAL_IMAGES.womenBlazer, route: 'new' },
      ],
    },
  },
  {
    label: 'Sale',
    route: 'sale',
    accent: true,
    dropdown: {
      products: [
        { label: 'View all sale', route: 'sale' },
        { label: 'Sale coats & jackets', route: 'sale', category: 'Outerwear' },
        { label: 'Sale dresses', route: 'sale', category: 'Dresses' },
        { label: 'Sale tops & tees', route: 'sale', category: 'Tops & Knitwear' },
        { label: 'Sale accessories', route: 'sale', category: 'Accessories' },
      ],
      edits: [
        { label: 'Skater Tee Sale', route: 'product' },
        { label: 'Last chance footwear', route: 'sale', category: 'Footwear' },
      ],
      tiles: [
        { label: 'Up to 30% Off', image: EDITORIAL_IMAGES.skaterTeeBlack, route: 'product' },
        { label: 'Outlet Coats', image: EDITORIAL_IMAGES.menCoat, route: 'sale', category: 'Outerwear' },
      ],
    },
  },
];

const MEN_SUBNAV: SubnavItem[] = [
  {
    label: 'New in',
    route: 'new',
    dropdown: {
      products: [
        { label: 'View all new arrivals', route: 'new' },
        { label: 'Outerwear & Bombers', route: 'men', category: 'Outerwear' },
        { label: 'Heavyweight Hoodies', route: 'men', category: 'Tops & Knitwear' },
        { label: 'Pleated Tailoring', route: 'men', category: 'Tailoring' },
        { label: 'Low-top Sneakers', route: 'men', category: 'Footwear' },
      ],
      edits: [
        { label: 'ovaii design drop', route: 'men', category: 'Outerwear' },
        { label: 'Tall & Plus fits', route: 'men', fit: 'Tall' },
      ],
      tiles: [
        { label: 'Technical Bomber', image: EDITORIAL_IMAGES.menHero, route: 'men', category: 'Outerwear' },
        { label: 'Washed Fleece', image: EDITORIAL_IMAGES.menHoodie, route: 'men', category: 'Tops & Knitwear' },
      ],
    },
  },
  {
    label: 'Clothing',
    route: 'men',
    category: 'All',
    dropdown: {
      products: [
        { label: 'All menswear', route: 'men', category: 'All' },
        { label: 'Coats & Bombers', route: 'men', category: 'Outerwear' },
        { label: 'Tailoring', route: 'men', category: 'Tailoring' },
        { label: 'Hoodies & Knitwear', route: 'men', category: 'Tops & Knitwear' },
        { label: 'Trousers & Denim', route: 'men', category: 'Trousers & Denim' },
      ],
      edits: [
        { label: 'Regular fit', route: 'men', fit: 'Regular' },
        { label: 'Tall', route: 'men', fit: 'Tall' },
        { label: 'Plus', route: 'men', fit: 'Plus' },
      ],
      tiles: [
        { label: 'Camel Overcoat', image: EDITORIAL_IMAGES.menCoat, route: 'men', category: 'Outerwear' },
        { label: 'Streetwear Fleece', image: EDITORIAL_IMAGES.menHoodie, route: 'men', category: 'Tops & Knitwear' },
      ],
    },
  },
  {
    label: 'Outerwear',
    route: 'men',
    category: 'Outerwear',
    dropdown: {
      products: [
        { label: 'Wool overcoats', route: 'men', category: 'Outerwear' },
        { label: 'Bomber jackets', route: 'men', category: 'Outerwear' },
      ],
      edits: [
        { label: 'Sale outerwear', route: 'sale', category: 'Outerwear' },
        { label: 'New coats', route: 'new', category: 'Outerwear' },
      ],
      tiles: [
        { label: 'AllSaints Overcoat', image: EDITORIAL_IMAGES.menCoat, route: 'men', category: 'Outerwear' },
        { label: 'Slate Bomber', image: EDITORIAL_IMAGES.menHero, route: 'men', category: 'Outerwear' },
      ],
    },
  },
  {
    label: 'Tailoring',
    route: 'men',
    category: 'Tailoring',
    dropdown: {
      products: [
        { label: 'Pleated wool trousers', route: 'men', category: 'Tailoring' },
        { label: 'Smart-casual layers', route: 'men', category: 'Tops & Knitwear' },
      ],
      edits: [
        { label: 'Tall trousers', route: 'men', category: 'Tailoring', fit: 'Tall' },
        { label: 'Leather derbies', route: 'men', category: 'Footwear' },
      ],
      tiles: [
        { label: 'Pleated Trousers', image: EDITORIAL_IMAGES.menHero, route: 'men', category: 'Tailoring' },
        { label: 'Wool Overcoats', image: EDITORIAL_IMAGES.menCoat, route: 'men', category: 'Outerwear' },
      ],
    },
  },
  {
    label: 'Tops & Knitwear',
    route: 'men',
    category: 'Tops & Knitwear',
    dropdown: {
      products: [
        { label: 'Boxy hoodies', route: 'men', category: 'Tops & Knitwear' },
        { label: 'Merino crewnecks', route: 'men', category: 'Tops & Knitwear' },
      ],
      edits: [
        { label: 'Plus sizing', route: 'men', category: 'Tops & Knitwear', fit: 'Plus' },
        { label: 'New knits', route: 'new', category: 'Tops & Knitwear' },
      ],
      tiles: [
        { label: '480gsm Hoodie', image: EDITORIAL_IMAGES.menHoodie, route: 'men', category: 'Tops & Knitwear' },
        { label: 'Merino Layers', image: EDITORIAL_IMAGES.menCoat, route: 'men', category: 'Tops & Knitwear' },
      ],
    },
  },
  {
    label: 'Trousers & Denim',
    route: 'men',
    category: 'Trousers & Denim',
    dropdown: {
      products: [
        { label: 'Raw indigo denim', route: 'men', category: 'Trousers & Denim' },
        { label: 'Utility cargo trousers', route: 'men', category: 'Trousers & Denim' },
      ],
      edits: [
        { label: 'Sale denim & cargos', route: 'sale', category: 'Trousers & Denim' },
        { label: 'Carhartt WIP', route: 'men', category: 'Trousers & Denim' },
      ],
      tiles: [
        { label: 'Indigo Denim', image: EDITORIAL_IMAGES.menCoat, route: 'men', category: 'Trousers & Denim' },
        { label: 'Utility Cargos', image: EDITORIAL_IMAGES.menHoodie, route: 'men', category: 'Trousers & Denim' },
      ],
    },
  },
  {
    label: 'Shoes',
    route: 'men',
    category: 'Footwear',
    dropdown: {
      products: [
        { label: 'All footwear', route: 'men', category: 'Footwear' },
        { label: 'Court sneakers', route: 'men', category: 'Footwear' },
        { label: 'Leather derby shoes', route: 'men', category: 'Footwear' },
      ],
      edits: [
        { label: 'Sale footwear', route: 'sale', category: 'Footwear' },
        { label: 'New Balance', route: 'men', category: 'Footwear' },
      ],
      tiles: [
        { label: 'Court Sneakers', image: EDITORIAL_IMAGES.menHoodie, route: 'men', category: 'Footwear' },
        { label: 'Leather Derbies', image: EDITORIAL_IMAGES.menHero, route: 'men', category: 'Footwear' },
      ],
    },
  },
  {
    label: 'Sale',
    route: 'sale',
    accent: true,
    dropdown: {
      products: [
        { label: 'View all sale', route: 'sale' },
        { label: 'Sale overcoats', route: 'sale', category: 'Outerwear' },
        { label: 'Sale cargos & denim', route: 'sale', category: 'Trousers & Denim' },
        { label: 'Sale shoes', route: 'sale', category: 'Footwear' },
      ],
      edits: [
        { label: 'Up to 30% off', route: 'sale' },
        { label: 'Extra 15% off', route: 'sale' },
      ],
      tiles: [
        { label: 'Camel Coat Sale', image: EDITORIAL_IMAGES.menCoat, route: 'sale', category: 'Outerwear' },
        { label: 'Derby Sale', image: EDITORIAL_IMAGES.menHero, route: 'sale', category: 'Footwear' },
      ],
    },
  },
];

export function Header({
  route,
  products,
  settings,
  categories = [],
  collections = [],
  activeDept,
  onDeptChange,
  onNavigate,
  bagItems,
  bagCount,
  savedCount,
  miniBagOpen,
  miniBagAddedBanner,
  onToggleMiniBag,
  onCloseMiniBag,
  onRemoveBagItem,
  onQuickAdd,
  onOpenProductById,
  searchQuery,
  onSearchChange,
  onSearchSubmit,
  isSignedIn = false,
  adminSignedIn = false,
  customerName = '',
  onSetSignedIn,
  topUtilityBar = DEFAULT_TOP_UTILITY_BAR,
  onCurrencyChange,
  onOpenCmsLink,
  onOpenImageSearch,
}: HeaderProps) {
  const miniBagRef = useRef<HTMLDivElement>(null);
  const userMenuRef = useRef<HTMLDivElement>(null);
  const mobileCurrencyMenuRef = useRef<HTMLDivElement>(null);
  const desktopCurrencyMenuRef = useRef<HTMLDivElement>(null);
  const searchWrapRef = useRef<HTMLFormElement>(null);
  const mobileSearchInputRef = useRef<HTMLInputElement>(null);
  const [openMenu, setOpenMenu] = useState<string | null>(null);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [currencyMenuOpen, setCurrencyMenuOpen] = useState(false);
  const [searchDropdownOpen, setSearchDropdownOpen] = useState(false);
  const [appModalOpen, setAppModalOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [expandedMobileCat, setExpandedMobileCat] = useState<string | null>('New in');

  const searchSuggestions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (q.length < 2) return { products: [] as Product[], brands: [] as string[], categories: [] as string[] };
    const matchedProducts = products
      .filter(
        (p) =>
          p.status !== 'Draft' &&
          p.status !== 'Archived' &&
          (p.title.toLowerCase().includes(q) ||
            p.brand.toLowerCase().includes(q) ||
            p.category.toLowerCase().includes(q) ||
            p.color.toLowerCase().includes(q))
      )
      .slice(0, 5);
    const matchedBrands = Array.from(
      new Set(
        products
          .filter((p) => p.status !== 'Draft' && p.status !== 'Archived' && p.brand.toLowerCase().includes(q))
          .map((p) => p.brand)
      )
    ).slice(0, 4);
    const matchedCats = Array.from(
      new Set(
        products
          .filter((p) => p.status !== 'Draft' && p.status !== 'Archived' && p.category.toLowerCase().includes(q))
          .map((p) => p.category)
      )
    ).slice(0, 4);
    return { products: matchedProducts, brands: matchedBrands, categories: matchedCats };
  }, [products, searchQuery]);

  useEffect(() => {
    if (mobileSearchOpen) {
      mobileSearchInputRef.current?.focus();
    }
  }, [mobileSearchOpen]);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [mobileMenuOpen]);

  useEffect(() => {
    if (!miniBagOpen && !mobileMenuOpen && !userMenuOpen && !currencyMenuOpen && !appModalOpen && !searchDropdownOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (miniBagOpen && miniBagRef.current && !miniBagRef.current.contains(e.target as Node)) {
        onCloseMiniBag();
      }
      if (userMenuOpen && userMenuRef.current && !userMenuRef.current.contains(e.target as Node)) {
        setUserMenuOpen(false);
      }
      if (
        currencyMenuOpen &&
        !mobileCurrencyMenuRef.current?.contains(e.target as Node) &&
        !desktopCurrencyMenuRef.current?.contains(e.target as Node)
      ) {
        setCurrencyMenuOpen(false);
      }
      if (searchDropdownOpen && searchWrapRef.current && !searchWrapRef.current.contains(e.target as Node)) {
        setSearchDropdownOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onCloseMiniBag();
        setOpenMenu(null);
        setUserMenuOpen(false);
        setCurrencyMenuOpen(false);
        setSearchDropdownOpen(false);
        setAppModalOpen(false);
        setMobileMenuOpen(false);
        setMobileSearchOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleKey);
    };
  }, [miniBagOpen, mobileMenuOpen, userMenuOpen, currencyMenuOpen, appModalOpen, searchDropdownOpen, onCloseMiniBag]);

  const baseSubnav = activeDept === 'women' ? WOMEN_SUBNAV : MEN_SUBNAV;
  const activeCustomCategories = categories.filter(
    (c) => c.status === 'Active' && (c.department === 'all' || c.department === activeDept)
  );
  const existingLabels = new Set(
    baseSubnav.flatMap((s) => [s.label.toLowerCase(), (s.category ?? '').toLowerCase()])
  );
  const extraCatNavItems: SubnavItem[] = activeCustomCategories
    .filter((c) => !existingLabels.has(c.name.toLowerCase()))
    .map((c) => ({
      label: c.name,
      route: activeDept,
      category: c.name,
      dropdown: {
        products: [
          { label: `All ${c.name}`, route: activeDept, category: c.name },
          { label: `New in ${c.name}`, route: 'new', category: c.name },
          { label: `${c.name} on Sale`, route: 'sale', category: c.name },
        ],
        edits: [
          { label: 'Shop all Collections', route: 'collections' },
          { label: 'Shop by Brand', route: 'brands' },
        ],
        tiles: [
          {
            label: c.name,
            image: activeDept === 'women' ? EDITORIAL_IMAGES.womenHero : EDITORIAL_IMAGES.menHero,
            route: activeDept,
            category: c.name,
          },
          {
            label: 'Collections',
            image: EDITORIAL_IMAGES.skaterTeeBlack,
            route: 'collections',
          },
        ],
      },
    }));

  const saleIdx = baseSubnav.findIndex((i) => i.accent);
  const enrichedBase = baseSubnav.map((item) => {
    if (item.label === 'Clothing' && activeCustomCategories.length > 0) {
      const mergedProducts = [...item.dropdown.products];
      activeCustomCategories.forEach((cat) => {
        if (!mergedProducts.some((p) => p.label.toLowerCase() === cat.name.toLowerCase())) {
          mergedProducts.push({ label: cat.name, route: activeDept, category: cat.name });
        }
      });
      return {
        ...item,
        dropdown: {
          ...item.dropdown,
          products: mergedProducts,
          edits: [
            ...item.dropdown.edits.slice(0, 3),
            ...collections
              .filter((c) => c.status === 'Active')
              .slice(0, 2)
              .map((c) => ({ label: c.name, route: 'collections' as RoutePath })),
          ],
        },
      };
    }
    if (item.label === 'New in') {
      return {
        ...item,
        dropdown: {
          ...item.dropdown,
          edits: [
            ...item.dropdown.edits,
            { label: 'All Collections', route: 'collections' as RoutePath },
            { label: 'Shop by Brand', route: 'brands' as RoutePath },
          ],
        },
      };
    }
    return item;
  });

  const subnav: SubnavItem[] =
    saleIdx >= 0
      ? [
          ...enrichedBase.slice(0, saleIdx),
          ...extraCatNavItems,
          ...enrichedBase.slice(saleIdx),
        ]
      : [...enrichedBase, ...extraCatNavItems];

  const activeMenuData = subnav.find((item) => item.label === openMenu);

  const detailedBag = bagItems
    .map((item) => {
      const product = products.find((p) => p.id === item.productId);
      if (!product) return null;
      const cw = product.colourways?.find((c) => c.id === item.colourId);
      return { ...item, product, image: cw?.image ?? product.image };
    })
    .filter((entry): entry is NonNullable<typeof entry> => entry !== null);

  const bagSubtotal = detailedBag.reduce(
    (sum, entry) => sum + entry.product.price * entry.quantity,
    0
  );

  const miniBagFits = useMemo(() => {
    if (!(settings.enableFitPairing ?? true) || detailedBag.length === 0) return [];
    return getComplementaryMatches({
      anchorProducts: detailedBag.map((e) => e.product),
      allProducts: products,
      excludeIds: bagItems.map((i) => i.productId),
      anchorSizes: bagItems.map((i) => i.size),
      limit: Math.min(2, settings.fitPairingCount ?? 4),
    });
  }, [settings.enableFitPairing, settings.fitPairingCount, detailedBag, products, bagItems]);

  const activeCurrencyBadge =
    CURRENCY_BADGES.find((b) => b.code === settings.currency) ?? CURRENCY_BADGES[0];

  const handleUtilityAction = (linkType: CmsLinkType | 'app-modal', target: string) => {
    if (linkType === 'app-modal') {
      setAppModalOpen(true);
      return;
    }
    if (onOpenCmsLink) {
      onOpenCmsLink(linkType, target);
      return;
    }
    if (linkType === 'blog') {
      onNavigate('blog');
    } else if (linkType === 'url' && /^https?:\/\//i.test(target)) {
      window.location.assign(target);
    } else if (linkType === 'route') {
      onNavigate((target as RoutePath) || 'home');
    }
  };

  const mobilePromoHeadline =
    settings.promoBannerText.split('·')[0]?.trim() || 'UP TO 30% OFF SELECTED STYLES';
  const mobilePromoCode = settings.promoCode?.trim() || '';

  return (
    <>
      <div className="sticky top-0 z-40" onMouseLeave={() => setOpenMenu(null)}>
      {/* Mobile Top Utility Strip (Notice + Download App + Links + Currency selector) */}
      {topUtilityBar.enabled && (
        <div className="bg-white border-b border-neutral-200 text-[11px] text-neutral-700 md:hidden">
          {topUtilityBar.leftNotice && (
            <div className="bg-neutral-50 border-b border-neutral-200 px-3 py-1 text-center">
              <p className="text-[10.5px] leading-tight text-neutral-600 font-medium truncate">
                {topUtilityBar.leftNotice}
              </p>
            </div>
          )}
          <div className="h-[34px] flex items-stretch justify-between">
            <div className="flex-1 min-w-0 flex items-stretch overflow-x-auto no-scrollbar">
              {topUtilityBar.highlightEnabled &&
                topUtilityBar.highlightLabel &&
                !(
                  topUtilityBar.highlightAction === 'app-modal' &&
                  settings.enablePwaBanner === false
                ) && (
                  <button
                    type="button"
                    onClick={() =>
                      handleUtilityAction(topUtilityBar.highlightAction, topUtilityBar.highlightTarget)
                    }
                    className={`h-full px-3 text-white text-[11px] font-bold tracking-[0.01em] transition-colors whitespace-nowrap shrink-0 flex items-center ${
                      TOP_BAR_BG_CLASSES[topUtilityBar.highlightBg] ?? 'bg-[#0b2f76] hover:bg-[#08245c]'
                    }`}
                  >
                    {topUtilityBar.highlightLabel}
                  </button>
                )}

              {topUtilityBar.links
                .filter((item) => item.active && item.label.trim())
                .map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleUtilityAction(item.linkType, item.target)}
                    className="h-full px-3 border-l border-neutral-200 text-[11px] font-medium text-neutral-700 hover:text-neutral-950 active:bg-neutral-100 transition-colors whitespace-nowrap shrink-0 flex items-center"
                  >
                    {item.label}
                  </button>
                ))}
            </div>

            {topUtilityBar.showCurrencySelector && (
              <div
                className="relative shrink-0 h-full border-l border-neutral-200 bg-white z-[60]"
                ref={mobileCurrencyMenuRef}
              >
                <button
                  type="button"
                  onClick={() => setCurrencyMenuOpen((o) => !o)}
                  aria-label="Change shipping region and currency"
                  aria-expanded={currencyMenuOpen}
                  className="h-full px-2.5 flex items-center gap-1.5 text-[11px] font-bold text-neutral-900 active:bg-neutral-100 transition-colors whitespace-nowrap"
                >
                  <span className="text-sm leading-none" aria-hidden="true">
                    {activeCurrencyBadge.flag}
                  </span>
                  <span>{activeCurrencyBadge.code}</span>
                  <ChevronDown className="w-3 h-3 text-neutral-500" />
                </button>

                {currencyMenuOpen && (
                  <div className="absolute right-0 top-[calc(100%+2px)] w-52 bg-white border border-neutral-200 shadow-xl z-[70] py-1">
                    <p className="px-3 py-1.5 text-[10px] font-extrabold uppercase tracking-[0.06em] text-neutral-400">
                      Region &amp; Currency
                    </p>
                    {CURRENCY_BADGES.map((c) => (
                      <button
                        key={c.code}
                        type="button"
                        onClick={() => {
                          onCurrencyChange?.(c.code);
                          setCurrencyMenuOpen(false);
                        }}
                        className={`w-full px-3 py-2.5 text-left text-xs flex items-center justify-between hover:bg-neutral-100 active:bg-neutral-200 ${
                          c.code === settings.currency
                            ? 'font-extrabold text-neutral-950 bg-neutral-50'
                            : 'font-medium text-neutral-700'
                        }`}
                      >
                        <span className="inline-flex items-center gap-2">
                          <span>{c.flag}</span>
                          <span>{c.label}</span>
                        </span>
                        {c.code === settings.currency && (
                          <span className="text-[#018849] font-bold">✓</span>
                        )}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Tier 0: Slim White Top Utility Strip (Admin Controlled) */}
      {topUtilityBar.enabled && (
        <div className="bg-white border-b border-neutral-200 text-[11px] text-neutral-700 hidden md:block">
          <div
            className={`${containerWidthClass(
              settings.pageWidths?.header ?? 'contained',
              'max-w-[1260px]'
            )} h-[30px] flex items-center justify-between gap-4`}
          >
            <p className="text-[11px] text-neutral-500 font-medium truncate">
              {topUtilityBar.leftNotice}
            </p>
            <div className="flex items-center h-full shrink-0">
              {topUtilityBar.highlightEnabled &&
                topUtilityBar.highlightLabel &&
                !(
                  topUtilityBar.highlightAction === 'app-modal' &&
                  settings.enablePwaBanner === false
                ) && (
                  <button
                    type="button"
                    onClick={() =>
                      handleUtilityAction(topUtilityBar.highlightAction, topUtilityBar.highlightTarget)
                    }
                    className={`h-full px-3.5 text-white text-[11px] font-bold tracking-[0.01em] transition-colors whitespace-nowrap ${
                      TOP_BAR_BG_CLASSES[topUtilityBar.highlightBg] ?? 'bg-[#0b2f76] hover:bg-[#08245c]'
                    }`}
                  >
                    {topUtilityBar.highlightLabel}
                  </button>
                )}

              {topUtilityBar.links
                .filter((item) => item.active && item.label.trim())
                .map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleUtilityAction(item.linkType, item.target)}
                    className="h-full px-3 border-l border-neutral-200 text-[11px] font-medium text-neutral-700 hover:text-neutral-950 hover:bg-neutral-50 transition-colors whitespace-nowrap"
                  >
                    {item.label}
                  </button>
                ))}

              {topUtilityBar.showCurrencySelector && (
                <div className="relative h-full border-l border-neutral-200" ref={desktopCurrencyMenuRef}>
                  <button
                    type="button"
                    onClick={() => setCurrencyMenuOpen((o) => !o)}
                    aria-label="Change shipping region and currency"
                    aria-expanded={currencyMenuOpen}
                    className="h-full pl-3 pr-2.5 flex items-center gap-1.5 hover:bg-neutral-50 text-[11px] font-semibold text-neutral-800 transition-colors"
                  >
                    <span className="text-sm leading-none" aria-hidden="true">
                      {activeCurrencyBadge.flag}
                    </span>
                    <span>{activeCurrencyBadge.code}</span>
                    <ChevronDown className="w-3 h-3 text-neutral-500" />
                  </button>

                  {currencyMenuOpen && (
                    <div className="absolute right-0 top-[calc(100%+2px)] w-52 bg-white border border-neutral-200 shadow-lg z-50 py-1">
                      <p className="px-3 py-1.5 text-[10px] font-extrabold uppercase tracking-[0.06em] text-neutral-400">
                        Region &amp; Currency
                      </p>
                      {CURRENCY_BADGES.map((c) => (
                        <button
                          key={c.code}
                          type="button"
                          onClick={() => {
                            onCurrencyChange?.(c.code);
                            setCurrencyMenuOpen(false);
                          }}
                          className={`w-full px-3 py-2 text-left text-xs flex items-center justify-between hover:bg-neutral-100 ${
                            c.code === settings.currency
                              ? 'font-extrabold text-neutral-950 bg-neutral-50'
                              : 'font-medium text-neutral-700'
                          }`}
                        >
                          <span className="inline-flex items-center gap-2">
                            <span>{c.flag}</span>
                            <span>{c.label}</span>
                          </span>
                          {c.code === settings.currency && (
                            <span className="w-1.5 h-1.5 rounded-full bg-[#018849]" />
                          )}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Tier 1: Mobile pure black bar (matching screenshot) / Desktop #2d2d2d */}
      <header className="bg-black md:bg-[#2d2d2d] text-white">
        <div
          className={`${containerWidthClass(
            settings.pageWidths?.header ?? 'contained',
            'max-w-[1260px]'
          )} h-14 sm:h-[60px] flex items-center gap-2 sm:gap-4 md:gap-5`}
        >
          {/* Mobile Hamburger Trigger */}
          <button
            type="button"
            onClick={() => {
              onCloseMiniBag();
              setMobileMenuOpen(true);
            }}
            aria-label="Open menu"
            aria-expanded={mobileMenuOpen}
            className="md:hidden w-10 h-10 -ml-1 flex items-center justify-center text-white hover:bg-white/10 rounded-sm shrink-0"
          >
            <Menu className="w-6 h-6 stroke-[2]" />
          </button>

          {/* ovaii Wordmark */}
          <button
            type="button"
            onClick={() => {
              setOpenMenu(null);
              setMobileMenuOpen(false);
              onNavigate('home');
            }}
            aria-label="OVAII Home"
            className="text-[28px] sm:text-[32px] font-extrabold tracking-[-0.07em] leading-none text-white hover:opacity-85 transition-opacity whitespace-nowrap shrink-0 md:pr-1"
          >
            ovaii
          </button>

          {/* Desktop WOMEN / MEN Master Toggle */}
          <div className="hidden md:flex items-stretch h-full shrink-0 border-l border-white/10">
            <button
              type="button"
              onClick={() => {
                onDeptChange('women');
                setOpenMenu(null);
                onNavigate('women');
              }}
              className={`px-6 text-[13px] font-extrabold tracking-[0.1em] uppercase transition-colors border-r border-white/10 whitespace-nowrap ${
                activeDept === 'women' && route !== 'home' && route !== 'admin'
                  ? 'bg-[#525050] text-white'
                  : 'text-white hover:bg-[#3f3f3f]'
              }`}
            >
              Women
            </button>
            <button
              type="button"
              onClick={() => {
                onDeptChange('men');
                setOpenMenu(null);
                onNavigate('men');
              }}
              className={`px-6 text-[13px] font-extrabold tracking-[0.1em] uppercase transition-colors border-r border-white/10 whitespace-nowrap ${
                activeDept === 'men' && route !== 'home' && route !== 'admin'
                  ? 'bg-[#525050] text-white'
                  : 'text-white hover:bg-[#3f3f3f]'
              }`}
            >
              Men
            </button>
          </div>

          {/* Desktop Search input */}
          <form
            ref={searchWrapRef}
            onSubmit={(e) => {
              e.preventDefault();
              setSearchDropdownOpen(false);
              onSearchSubmit();
            }}
            className="hidden md:block flex-1 min-w-0 max-w-[560px] mx-auto relative"
          >
            <div className="relative flex items-center">
              <label htmlFor="ovaii-global-search" className="sr-only">
                Search for items and brands
              </label>
              <input
                id="ovaii-global-search"
                type="search"
                autoComplete="off"
                value={searchQuery}
                onFocus={() => setSearchDropdownOpen(true)}
                onChange={(e) => {
                  onSearchChange(e.target.value);
                  setSearchDropdownOpen(true);
                }}
                placeholder="Search for items and brands"
                className={`w-full h-10 rounded-full bg-white text-neutral-950 placeholder:text-neutral-500 pl-4 ${
                  settings.enableImageSearch !== false && onOpenImageSearch ? 'pr-20' : 'pr-11'
                } text-sm focus:outline-2 focus:outline-sky-500`}
              />
              {settings.enableImageSearch !== false && onOpenImageSearch && (
                <button
                  type="button"
                  onClick={onOpenImageSearch}
                  aria-label="Search by image"
                  title="Search by photo"
                  className="absolute right-10 w-8 h-8 rounded-full flex items-center justify-center text-neutral-600 hover:text-neutral-950 hover:bg-neutral-100 transition-colors cursor-pointer"
                >
                  <Camera className="w-4 h-4 stroke-[2]" />
                </button>
              )}
              <button
                type="submit"
                aria-label="Search"
                className="absolute right-1.5 w-8 h-8 rounded-full flex items-center justify-center text-neutral-800 hover:bg-neutral-100 transition-colors"
              >
                <Search className="w-4 h-4 stroke-[2.2]" />
              </button>
            </div>

            {searchDropdownOpen &&
              searchQuery.trim().length >= 2 &&
              (searchSuggestions.products.length > 0 ||
                searchSuggestions.brands.length > 0 ||
                searchSuggestions.categories.length > 0) && (
                <div className="absolute left-0 right-0 top-[calc(100%+6px)] bg-white text-neutral-950 border border-neutral-200 shadow-2xl z-50 max-h-[70vh] overflow-y-auto">
                  {(searchSuggestions.brands.length > 0 || searchSuggestions.categories.length > 0) && (
                    <div className="p-3 border-b border-neutral-100 flex flex-wrap gap-2">
                      {searchSuggestions.brands.map((brand) => (
                        <button
                          key={`br-${brand}`}
                          type="button"
                          onClick={() => {
                            onSearchChange(brand);
                            setSearchDropdownOpen(false);
                            onSearchSubmit();
                          }}
                          className="px-2.5 py-1 bg-neutral-100 hover:bg-neutral-950 hover:text-white text-[11px] font-bold transition-colors"
                        >
                          Brand: {brand}
                        </button>
                      ))}
                      {searchSuggestions.categories.map((cat) => (
                        <button
                          key={`ct-${cat}`}
                          type="button"
                          onClick={() => {
                            setSearchDropdownOpen(false);
                            onSearchChange('');
                            onNavigate(activeDept, cat);
                          }}
                          className="px-2.5 py-1 bg-neutral-100 hover:bg-neutral-950 hover:text-white text-[11px] font-bold transition-colors"
                        >
                          {cat}
                        </button>
                      ))}
                    </div>
                  )}

                  {searchSuggestions.products.length > 0 && (
                    <div className="divide-y divide-neutral-100">
                      {searchSuggestions.products.map((prod) => (
                        <button
                          key={prod.id}
                          type="button"
                          onClick={() => {
                            setSearchDropdownOpen(false);
                            onOpenProductById(prod.id);
                          }}
                          className="w-full px-3.5 py-2.5 flex items-center gap-3 hover:bg-neutral-50 text-left transition-colors"
                        >
                          <div className="w-10 h-12 bg-neutral-100 shrink-0 overflow-hidden">
                            <SmartImage crop={prod.image} alt={prod.alt} className="w-full h-full" />
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-bold text-neutral-950 truncate">{prod.title}</p>
                            <p className="text-[11px] text-neutral-500 truncate">
                              {prod.brand} · {prod.category}
                            </p>
                          </div>
                          <span className="text-xs font-extrabold tabular-nums text-neutral-950 shrink-0">
                            {formatMoney(prod.price, settings.currency)}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}

                  <button
                    type="submit"
                    className="w-full py-2.5 bg-neutral-50 hover:bg-neutral-100 border-t border-neutral-200 text-[11px] font-extrabold uppercase tracking-[0.06em] text-neutral-950"
                  >
                    See all results for &ldquo;{searchQuery.trim()}&rdquo;
                  </button>
                </div>
              )}
          </form>

          {/* Utility Icons: Mobile Search, Desktop Admin, Account, Saved, Bag */}
          <div className="flex items-center gap-0.5 sm:gap-1.5 shrink-0 ml-auto" ref={miniBagRef}>
            {/* Mobile Search Icon Toggle */}
            <button
              type="button"
              onClick={() => {
                onCloseMiniBag();
                setMobileSearchOpen((o) => !o);
              }}
              aria-label="Toggle search"
              aria-expanded={mobileSearchOpen}
              className="md:hidden w-10 h-10 flex items-center justify-center text-white hover:bg-white/10 rounded-sm"
            >
              {mobileSearchOpen ? (
                <X className="w-5 h-5 stroke-[2]" />
              ) : (
                <Search className="w-5 h-5 stroke-[2]" />
              )}
            </button>

            {adminSignedIn && (
              <button
                type="button"
                onClick={() => {
                  setOpenMenu(null);
                  onNavigate('admin');
                }}
                aria-label="Admin dashboard"
                title="Admin Dashboard"
                className={`hidden md:flex items-center gap-1.5 h-9 px-2.5 text-[11px] font-bold uppercase tracking-[0.06em] transition-colors rounded-sm ${
                  route === 'admin'
                    ? 'bg-white text-neutral-950'
                    : 'text-white/90 hover:bg-white/15 hover:text-white'
                }`}
              >
                <LayoutDashboard className="w-4 h-4" />
                <span>Admin</span>
              </button>
            )}

            {/* User Icon & Dropdown Popover matching reference style */}
            <div
              className="relative"
              ref={userMenuRef}
              onMouseEnter={() => {
                if (window.innerWidth >= 768) {
                  setOpenMenu(null);
                  setUserMenuOpen(true);
                }
              }}
              onMouseLeave={() => {
                if (window.innerWidth >= 768) {
                  setUserMenuOpen(false);
                }
              }}
            >
              <button
                type="button"
                onClick={() => {
                  onCloseMiniBag();
                  setOpenMenu(null);
                  setUserMenuOpen((o) => !o);
                }}
                aria-label="User account menu"
                aria-expanded={userMenuOpen}
                aria-haspopup="true"
                title="My Account"
                className={`w-10 h-10 flex items-center justify-center transition-colors border ${
                  userMenuOpen
                    ? 'border-white text-white bg-black'
                    : route === 'account'
                      ? 'border-transparent text-white bg-white/15'
                      : 'border-transparent text-white hover:bg-white/10'
                }`}
              >
                <FestiveUserIcon className="w-[22px] h-[22px]" />
              </button>

              {userMenuOpen && (
                <div
                  role="menu"
                  aria-label="Account menu"
                  className="fixed md:absolute right-3 md:-right-10 top-[62px] md:top-[calc(100%+10px)] w-[285px] bg-white text-neutral-950 shadow-2xl border border-neutral-200 z-50"
                >
                  {/* Upward White Pointer Triangle */}
                  <div
                    className="hidden md:block absolute -top-[7px] right-[52px] w-3.5 h-3.5 bg-white border-l border-t border-neutral-200 rotate-45"
                    aria-hidden="true"
                  />

                  <div className="p-5 space-y-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-[15px] font-extrabold text-neutral-950">
                        {isSignedIn ? `Hi ${customerName.split(' ')[0]}` : 'Welcome to OVAII'}
                      </p>
                      {isSignedIn && onSetSignedIn && (
                        <button
                          type="button"
                          onClick={() => {
                            onSetSignedIn(false);
                            setUserMenuOpen(false);
                          }}
                          className="text-xs font-semibold text-neutral-500 hover:text-neutral-950 underline underline-offset-2"
                        >
                          Sign out
                        </button>
                      )}
                    </div>

                    {!isSignedIn && (
                      <div className="grid grid-cols-2 gap-2.5">
                        <button
                          type="button"
                          onClick={() => {
                            onSetSignedIn?.(true);
                            setUserMenuOpen(false);
                            onNavigate('account');
                          }}
                          className="h-9 bg-[#2d2d2d] hover:bg-black text-white text-[11px] font-extrabold uppercase tracking-[0.08em] transition-colors"
                        >
                          Sign In
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            onSetSignedIn?.(true);
                            setUserMenuOpen(false);
                            onNavigate('account');
                          }}
                          className="h-9 bg-white border border-neutral-300 hover:border-neutral-950 text-neutral-950 text-[11px] font-extrabold uppercase tracking-[0.08em] transition-colors"
                        >
                          Join
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="border-t border-neutral-200 py-2">
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setUserMenuOpen(false);
                        onNavigate('account');
                      }}
                      className="w-full px-5 py-3 flex items-center gap-3.5 text-sm text-neutral-800 hover:bg-neutral-50 hover:text-neutral-950 transition-colors text-left"
                    >
                      <User className="w-[18px] h-[18px] text-neutral-900 stroke-[1.7]" />
                      <span>My Account</span>
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setUserMenuOpen(false);
                        onNavigate('account');
                      }}
                      className="w-full px-5 py-3 flex items-center gap-3.5 text-sm text-neutral-800 hover:bg-neutral-50 hover:text-neutral-950 transition-colors text-left"
                    >
                      <Package className="w-[18px] h-[18px] text-neutral-900 stroke-[1.7]" />
                      <span>My Orders</span>
                    </button>
                  </div>
                </div>
              )}
            </div>

            <button
              type="button"
              data-fly-target="saved"
              onClick={() => {
                setOpenMenu(null);
                onNavigate('saved');
              }}
              aria-label={`Saved items (${savedCount})`}
              className={`relative w-10 h-10 flex items-center justify-center transition-colors hover:bg-white/10 rounded-sm ${
                route === 'saved' ? 'text-white bg-white/15' : 'text-white'
              }`}
            >
              <Heart className={`w-5 h-5 stroke-[1.9] ${savedCount > 0 ? 'fill-white' : ''}`} />
              {savedCount > 0 && (
                <span
                  key={`saved-badge-${savedCount}`}
                  className="absolute top-1.5 right-1 min-w-[16px] h-4 px-1 rounded-full bg-[#018849] text-white text-[10px] font-bold flex items-center justify-center tabular-nums leading-none anim-badge-bump"
                >
                  {savedCount}
                </span>
              )}
            </button>

            {/* Bag Button & Mini-Bag Popover */}
            <div className="relative">
              <button
                type="button"
                data-fly-target="bag"
                onClick={onToggleMiniBag}
                aria-label={`Shopping bag (${bagCount} items)`}
                aria-expanded={miniBagOpen}
                className="relative w-10 h-10 flex items-center justify-center transition-colors hover:bg-white/10 rounded-sm text-white"
              >
                <ShoppingBag className={`w-5 h-5 stroke-[1.9] ${bagCount > 0 ? 'fill-white text-white' : ''}`} />
                <span
                  key={`bag-badge-${bagCount}`}
                  className={`absolute top-[15px] inset-x-0 text-center text-[10px] font-extrabold tabular-nums leading-none pointer-events-none ${
                    bagCount > 0 ? 'text-black anim-badge-bump' : 'text-white'
                  }`}
                >
                  {bagCount > 0 ? bagCount : ''}
                </span>
              </button>

              {miniBagOpen && (
                <div
                  role="dialog"
                  aria-label="My Bag preview"
                  className="fixed md:absolute inset-x-3 md:inset-x-auto md:right-0 top-[62px] md:top-[calc(100%+6px)] md:w-[360px] bg-white text-neutral-950 shadow-2xl border border-neutral-200 z-50 anim-popover"
                >
                  <div className="px-4 py-3.5 bg-[#eeeeee] flex items-center justify-between">
                    <p className="text-sm font-bold text-neutral-950 tabular-nums">
                      My Bag,{' '}
                      <span className="font-normal text-neutral-700">
                        {bagCount} {bagCount === 1 ? 'item' : 'items'}
                      </span>
                    </p>
                    <button
                      type="button"
                      onClick={onCloseMiniBag}
                      aria-label="Close bag preview"
                      className="text-neutral-700 hover:text-neutral-950 p-1"
                    >
                      <X className="w-4 h-4 stroke-[2.2]" />
                    </button>
                  </div>

                  {miniBagAddedBanner && bagCount > 0 && (
                    <div className="px-4 py-2.5 bg-[#e6f4ec] border-b border-[#cde8d8] flex items-center gap-2 text-xs font-medium text-[#0c5d37]">
                      <CheckCircle2 className="w-4 h-4 shrink-0 text-[#018849]" />
                      <span>It&apos;s in the bag - We&apos;ll hold it for an hour</span>
                    </div>
                  )}

                  {detailedBag.length > 0 && settings.showFreeShippingBar !== false && (() => {
                    const threshold = Math.max(1, settings.freeDeliveryThreshold || 50);
                    const remaining = Math.max(0, threshold - bagSubtotal);
                    const pct = Math.min(100, (bagSubtotal / threshold) * 100);
                    return (
                      <div
                        className={`px-4 py-2.5 bg-neutral-50 border-b border-neutral-200 text-[11px] ${
                          remaining === 0 ? 'anim-shipping-done' : ''
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 font-semibold text-neutral-800 tabular-nums">
                          <span>
                            {remaining === 0
                              ? 'Free standard delivery unlocked'
                              : `${formatMoney(remaining, settings.currency)} away from free delivery`}
                          </span>
                          <span className="text-[10px] font-bold text-[#018849]">
                            {Math.round(pct)}%
                          </span>
                        </div>
                        <div className="mt-1.5 h-1.5 w-full bg-neutral-200 overflow-hidden">
                          <div
                            className="h-full bg-[#018849] transition-all duration-300"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })()}

                  {detailedBag.length === 0 ? (
                    <div className="p-8 text-center">
                      <ShoppingBag className="w-8 h-8 mx-auto text-neutral-300 mb-2 stroke-[1.3]" />
                      <p className="text-sm font-semibold text-neutral-900">Your bag is empty</p>
                      <p className="mt-1 text-xs text-neutral-500">
                        Add styles from Women or Men to see them here.
                      </p>
                    </div>
                  ) : (
                    <>
                      <div className={`${miniBagFits.length > 0 ? 'max-h-[210px]' : 'max-h-[260px]'} overflow-y-auto divide-y divide-neutral-200`}>
                        {detailedBag.map((entry) => {
                          const isSale = typeof entry.product.originalPrice === 'number';
                          return (
                            <div key={entry.key} className="p-4 flex gap-3">
                              <button
                                type="button"
                                onClick={() => {
                                  onCloseMiniBag();
                                  onOpenProductById(entry.product.id);
                                }}
                                className="w-[74px] h-[96px] bg-[#f2f2f2] shrink-0 overflow-hidden"
                              >
                                <SmartImage crop={entry.image} alt={entry.product.alt} className="w-full h-full" />
                              </button>
                              <div className="flex-1 min-w-0 flex flex-col justify-between">
                                <div>
                                  <p className={`text-sm font-extrabold tabular-nums ${isSale ? 'text-[#d01345]' : 'text-neutral-950'}`}>
                                    {formatMoney(entry.product.price, settings.currency)}
                                  </p>
                                  {isSale && (
                                    <p className="text-[11px] text-neutral-500 line-through tabular-nums">
                                      {formatMoney(entry.product.originalPrice!, settings.currency)}
                                    </p>
                                  )}
                                  <p className="mt-1 text-xs text-neutral-800 leading-snug line-clamp-2">
                                    {entry.product.title}
                                  </p>
                                </div>
                                <div className="flex items-end justify-between gap-2 pt-2">
                                  <p className="text-[11px] text-neutral-600 font-medium uppercase truncate">
                                    {entry.colourName} · {entry.size.split(' - ')[0]} · Qty: {entry.quantity}
                                  </p>
                                  <button
                                    type="button"
                                    onClick={() => onRemoveBagItem(entry.key)}
                                    aria-label={`Remove ${entry.product.title}`}
                                    className="text-neutral-500 hover:text-neutral-950 p-0.5 shrink-0"
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      {miniBagFits.length > 0 && (
                        <div className="border-t border-neutral-200 bg-[#fafafa] px-4 py-3">
                          <div className="flex items-center justify-between mb-2">
                            <p className="text-[10px] font-extrabold uppercase tracking-[0.07em] text-neutral-950">
                              Fits with your bag
                            </p>
                            <span className="text-[10px] text-neutral-500">
                              Matched to your style
                            </span>
                          </div>
                          <div className="space-y-2">
                            {miniBagFits.map((match) => (
                              <div
                                key={match.product.id}
                                className="flex items-center gap-2.5 bg-white border border-neutral-200 p-2"
                              >
                                <button
                                  type="button"
                                  onClick={() => {
                                    onCloseMiniBag();
                                    onOpenProductById(match.product.id);
                                  }}
                                  className="w-11 h-14 bg-[#f2f2f2] shrink-0 overflow-hidden"
                                >
                                  <SmartImage
                                    crop={match.product.image}
                                    alt={match.product.alt}
                                    className="w-full h-full"
                                  />
                                </button>
                                <div className="flex-1 min-w-0">
                                  <p className="text-[10px] font-bold text-[#018849] truncate">
                                    {match.reason}
                                  </p>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      onCloseMiniBag();
                                      onOpenProductById(match.product.id);
                                    }}
                                    className="text-left text-[11px] font-semibold text-neutral-900 hover:underline line-clamp-1"
                                  >
                                    {match.product.title}
                                  </button>
                                  <p className="text-[11px] font-extrabold text-neutral-950 tabular-nums">
                                    {formatMoney(match.product.price, settings.currency)}
                                  </p>
                                </div>
                                {onQuickAdd && (
                                  <button
                                    type="button"
                                    onClick={() => onQuickAdd(match.product, match.suggestedSize)}
                                    className="shrink-0 h-7 px-2.5 bg-neutral-950 hover:bg-neutral-800 text-white text-[10px] font-extrabold uppercase tracking-[0.05em] inline-flex items-center gap-1 transition-colors"
                                  >
                                    <Plus className="w-3 h-3" />
                                    {match.suggestedSize.split(' - ')[0]}
                                  </button>
                                )}
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      <div className="bg-[#f8f8f8] border-t border-neutral-200 p-4 space-y-3">
                        <div className="flex items-center justify-between text-sm">
                          <span className="text-neutral-700 font-medium">Sub-Total</span>
                          <span className="font-extrabold text-neutral-950 tabular-nums">
                            {formatMoney(bagSubtotal, settings.currency)}
                          </span>
                        </div>
                        <div className="grid grid-cols-2 gap-2.5">
                          <button
                            type="button"
                            onClick={() => {
                              onCloseMiniBag();
                              onNavigate('bag');
                            }}
                            className="h-10 bg-white border border-neutral-950 text-neutral-950 text-xs font-extrabold tracking-[0.06em] uppercase hover:bg-neutral-100 transition-colors"
                          >
                            View Bag
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              onCloseMiniBag();
                              onNavigate('checkout');
                            }}
                            className="h-10 bg-[#018849] hover:bg-[#006d3a] text-white text-xs font-extrabold tracking-[0.06em] uppercase transition-colors"
                          >
                            Checkout
                          </button>
                        </div>
                        <p className="text-[11px] text-center text-neutral-600 pt-1">
                          Free Delivery Worldwide*
                        </p>
                      </div>
                    </>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Collapsible Mobile Search Bar */}
        {mobileSearchOpen && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              onSearchSubmit();
              setMobileSearchOpen(false);
            }}
            className="md:hidden px-3 pb-3 pt-1 bg-black border-t border-white/10"
          >
            <div className="relative flex items-center">
              <label htmlFor="ovaii-mobile-search" className="sr-only">
                Search for items and brands
              </label>
              <input
                ref={mobileSearchInputRef}
                id="ovaii-mobile-search"
                type="search"
                value={searchQuery}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder="Search for items and brands"
                className={`w-full h-10 rounded-full bg-white text-neutral-950 placeholder:text-neutral-500 pl-4 ${
                  settings.enableImageSearch !== false && onOpenImageSearch ? 'pr-20' : 'pr-11'
                } text-sm focus:outline-2 focus:outline-sky-500`}
              />
              {settings.enableImageSearch !== false && onOpenImageSearch && (
                <button
                  type="button"
                  onClick={() => {
                    setMobileSearchOpen(false);
                    onOpenImageSearch();
                  }}
                  aria-label="Search by image"
                  title="Search by photo"
                  className="absolute right-10 w-8 h-8 rounded-full flex items-center justify-center text-neutral-600 hover:text-neutral-950 cursor-pointer"
                >
                  <Camera className="w-4 h-4 stroke-[2]" />
                </button>
              )}
              <button
                type="submit"
                aria-label="Search"
                className="absolute right-1.5 w-8 h-8 rounded-full flex items-center justify-center text-neutral-800"
              >
                <Search className="w-4 h-4 stroke-[2.2]" />
              </button>
            </div>
          </form>
        )}
      </header>

      {/* Tier 2: Desktop #525050 Category Navigation Strip with Mega-Menu Dropdowns */}
      <nav aria-label="Categories" className="hidden md:block relative bg-[#525050] text-white border-t border-white/10">
        <div className="w-full px-4 sm:px-6 lg:px-8 h-11 flex items-center justify-center gap-1 overflow-x-auto no-scrollbar">
          {subnav.map((item) => {
            const isMenuOpen = openMenu === item.label;
            return (
              <button
                key={item.label}
                type="button"
                onMouseEnter={() => setOpenMenu(item.label)}
                onFocus={() => setOpenMenu(item.label)}
                onClick={() => {
                  setOpenMenu(null);
                  onNavigate(item.route, item.category);
                }}
                aria-expanded={isMenuOpen}
                aria-haspopup="true"
                className={`h-full px-3.5 text-[13px] font-semibold whitespace-nowrap shrink-0 transition-colors ${
                  item.accent
                    ? isMenuOpen
                      ? 'bg-white text-[#d01345]'
                      : 'bg-[#d01345] text-white hover:bg-[#b5103b]'
                    : isMenuOpen
                      ? 'bg-[#eeeeee] text-neutral-950'
                      : 'text-white/95 hover:bg-[#eeeeee] hover:text-neutral-950'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>

        {/* Full-Width Mega Menu Dropdown Panel */}
        {activeMenuData && (
          <div className="hidden md:block absolute left-0 right-0 top-full bg-[#eeeeee] text-neutral-950 shadow-2xl border-t border-neutral-200 z-40">
            <div className="w-full px-8 py-8 grid grid-cols-12 gap-8">
              <div className="col-span-3 border-r border-neutral-300 pr-6">
                <p className="text-[11px] font-extrabold tracking-[0.1em] uppercase text-neutral-950 mb-4">
                  Shop by product
                </p>
                <ul className="space-y-2.5 text-sm">
                  {activeMenuData.dropdown.products.map((link) => (
                    <li key={link.label}>
                      <button
                        type="button"
                        onClick={() => {
                          setOpenMenu(null);
                          onNavigate(link.route, link.category, link.fit);
                        }}
                        className="text-neutral-700 hover:text-neutral-950 hover:font-semibold transition-colors text-left"
                      >
                        {link.label}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="col-span-3 border-r border-neutral-300 pr-6">
                <p className="text-[11px] font-extrabold tracking-[0.1em] uppercase text-neutral-950 mb-4">
                  Shop by edit &amp; fit
                </p>
                <ul className="space-y-2.5 text-sm">
                  {activeMenuData.dropdown.edits.map((link) => (
                    <li key={link.label}>
                      <button
                        type="button"
                        onClick={() => {
                          setOpenMenu(null);
                          onNavigate(link.route, link.category, link.fit);
                        }}
                        className="text-neutral-700 hover:text-neutral-950 hover:font-semibold transition-colors text-left"
                      >
                        {link.label}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="col-span-6 grid grid-cols-2 gap-5">
                {activeMenuData.dropdown.tiles.map((tile) => (
                  <button
                    key={tile.label}
                    type="button"
                    onClick={() => {
                      setOpenMenu(null);
                      onNavigate(tile.route, tile.category);
                    }}
                    className="group relative aspect-[16/10] bg-neutral-200 overflow-hidden text-left"
                  >
                    <img
                      src={tile.image}
                      alt={tile.label}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover object-top group-hover:scale-[1.04] transition-transform duration-500"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/15 to-transparent" />
                    <span className="absolute bottom-3 left-4 text-xs font-extrabold uppercase tracking-[0.06em] text-white">
                      {tile.label}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </nav>

      {/* Tier 3 Desktop: Live Admin-Controlled Slim Promo Bar */}
      {settings.storefrontAnnouncementEnabled && (
        <div className="hidden md:block bg-black text-white min-h-[46px] py-1.5 px-6 lg:px-8">
          <div className="w-full h-full flex items-center justify-between gap-4">
            <button
              type="button"
              onClick={() => onNavigate('women')}
              className="inline-flex items-center justify-center border border-white px-4 py-1 text-[11px] font-extrabold tracking-[0.08em] uppercase hover:bg-white hover:text-black transition-colors whitespace-nowrap shrink-0"
            >
              Women
            </button>
            <div className="mx-auto flex flex-col items-center justify-center text-center min-w-0 gap-0.5">
              <button
                type="button"
                onClick={() => onNavigate('sale')}
                className="text-xs font-extrabold tracking-[0.1em] uppercase hover:underline underline-offset-4 leading-tight"
              >
                {settings.promoBannerText}
              </button>
              <button
                type="button"
                onClick={() => onNavigate('product')}
                className="text-[11px] font-bold tracking-[0.08em] uppercase text-white/90 hover:text-white underline underline-offset-4 leading-tight whitespace-nowrap"
              >
                Skater Tee Drop
              </button>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('men')}
              className="inline-flex items-center justify-center border border-white px-5 py-1 text-[11px] font-extrabold tracking-[0.08em] uppercase hover:bg-white hover:text-black transition-colors whitespace-nowrap shrink-0"
            >
              Men
            </button>
          </div>
        </div>
      )}
      </div>

      {/* Tier 3 Mobile: Charcoal Promo Block matching reference mobile layout (scrolls naturally under sticky bar) */}
      {settings.storefrontAnnouncementEnabled && route === 'home' && (
        <div className="md:hidden bg-[#2d2d2d] text-white px-4 py-5 text-center">
          <button
            type="button"
            onClick={() => onNavigate('sale')}
            className="w-full flex flex-col items-center justify-center"
          >
            <span className="text-[15px] font-extrabold uppercase tracking-[0.04em] leading-snug">
              {mobilePromoHeadline}
            </span>
            {mobilePromoCode && (
              <span className="mt-1.5 inline-flex items-center justify-center gap-2">
                <span className="text-[15px] font-extrabold uppercase tracking-[0.04em]">
                  WITH CODE:
                </span>
                <span className="inline-block border-[1.5px] border-white px-2.5 py-0.5 text-[15px] font-extrabold uppercase tracking-[0.06em] leading-none">
                  {mobilePromoCode}
                </span>
              </span>
            )}
            <span className="mt-3 text-[10px] font-medium text-white/90 leading-snug">
              Valid on selected seasonal styles. Extra {settings.promoDiscountPercent}% off at checkout. Ts&amp;Cs apply.
            </span>
          </button>
        </div>
      )}

      {/* Mobile Slide-Out Hamburger Drawer */}
      {mobileMenuOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Mobile navigation menu"
          className="md:hidden fixed inset-0 z-50 flex bg-black/55 anim-backdrop"
          onClick={() => setMobileMenuOpen(false)}
        >
          <aside
            className="w-[86%] max-w-[340px] bg-white h-full flex flex-col shadow-2xl overflow-hidden anim-drawer-left"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Top Women / Men Tabs + Close */}
            <div className="flex items-stretch h-14 border-b border-neutral-200 bg-white shrink-0">
              <button
                type="button"
                onClick={() => {
                  onDeptChange('women');
                  setExpandedMobileCat(WOMEN_SUBNAV[0].label);
                }}
                className={`flex-1 text-xs font-extrabold uppercase tracking-[0.1em] border-b-2 transition-colors ${
                  activeDept === 'women'
                    ? 'border-neutral-950 text-neutral-950'
                    : 'border-transparent text-neutral-500'
                }`}
              >
                Women
              </button>
              <button
                type="button"
                onClick={() => {
                  onDeptChange('men');
                  setExpandedMobileCat(MEN_SUBNAV[0].label);
                }}
                className={`flex-1 text-xs font-extrabold uppercase tracking-[0.1em] border-b-2 transition-colors ${
                  activeDept === 'men'
                    ? 'border-neutral-950 text-neutral-950'
                    : 'border-transparent text-neutral-500'
                }`}
              >
                Men
              </button>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close menu"
                className="w-12 flex items-center justify-center border-l border-neutral-200 text-neutral-800 hover:bg-neutral-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Scrollable Drawer Content */}
            <div className="flex-1 overflow-y-auto divide-y divide-neutral-200">
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onNavigate(activeDept);
                }}
                className="w-full px-5 py-4 flex items-center justify-between bg-[#f4f4f4] text-left"
              >
                <span className="text-xs font-extrabold uppercase tracking-[0.08em] text-neutral-950">
                  {activeDept === 'women' ? "Women's Home" : "Men's Home"}
                </span>
                <ChevronRight className="w-4 h-4 text-neutral-600" />
              </button>

              {subnav.map((item) => {
                const isExpanded = expandedMobileCat === item.label;
                return (
                  <div key={item.label}>
                    <button
                      type="button"
                      onClick={() => setExpandedMobileCat(isExpanded ? null : item.label)}
                      className={`w-full px-5 py-4 flex items-center justify-between text-left ${
                        item.accent ? 'bg-[#fff5f7] text-[#d01345]' : 'text-neutral-950'
                      }`}
                    >
                      <span className="text-sm font-bold">{item.label}</span>
                      <ChevronDown
                        className={`w-4 h-4 transition-transform ${
                          isExpanded ? 'rotate-180' : ''
                        }`}
                      />
                    </button>

                    {isExpanded && (
                      <div className="bg-neutral-50 px-5 pb-4 pt-1 space-y-4">
                        <ul className="space-y-2.5 text-sm">
                          {item.dropdown.products.map((link) => (
                            <li key={link.label}>
                              <button
                                type="button"
                                onClick={() => {
                                  setMobileMenuOpen(false);
                                  onNavigate(link.route, link.category, link.fit);
                                }}
                                className="text-neutral-700 hover:text-neutral-950 text-left w-full py-0.5"
                              >
                                {link.label}
                              </button>
                            </li>
                          ))}
                        </ul>
                        <div className="pt-2 border-t border-neutral-200 flex flex-wrap gap-2">
                          {item.dropdown.edits.map((link) => (
                            <button
                              key={link.label}
                              type="button"
                              onClick={() => {
                                setMobileMenuOpen(false);
                                onNavigate(link.route, link.category, link.fit);
                              }}
                              className="px-2.5 py-1.5 bg-white border border-neutral-300 text-[11px] font-semibold text-neutral-800"
                            >
                              {link.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Bottom Utility Links */}
            <div className="border-t border-neutral-200 bg-[#f4f4f4] p-4 space-y-2.5 shrink-0">
              {topUtilityBar.enabled &&
                topUtilityBar.highlightEnabled &&
                topUtilityBar.highlightLabel &&
                !(
                  topUtilityBar.highlightAction === 'app-modal' &&
                  settings.enablePwaBanner === false
                ) && (
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      handleUtilityAction(topUtilityBar.highlightAction, topUtilityBar.highlightTarget);
                    }}
                    className={`w-full h-10 text-white text-xs font-extrabold tracking-[0.03em] flex items-center justify-center gap-2 transition-colors ${
                      TOP_BAR_BG_CLASSES[topUtilityBar.highlightBg] ?? 'bg-[#0b2f76] hover:bg-[#08245c]'
                    }`}
                  >
                    <Smartphone className="w-4 h-4" />
                    {topUtilityBar.highlightLabel}
                  </button>
                )}
              {topUtilityBar.enabled && (
                <div className="flex flex-wrap gap-1.5 pb-1">
                  {topUtilityBar.links
                    .filter((l) => l.active && l.label.trim())
                    .map((l) => (
                      <button
                        key={l.id}
                        type="button"
                        onClick={() => {
                          setMobileMenuOpen(false);
                          handleUtilityAction(l.linkType, l.target);
                        }}
                        className="px-2.5 py-1 bg-white border border-neutral-300 text-[11px] font-semibold text-neutral-700"
                      >
                        {l.label}
                      </button>
                    ))}
                </div>
              )}
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onNavigate('account');
                  }}
                  className="h-10 bg-white border border-neutral-300 text-xs font-bold text-neutral-900 flex items-center justify-center gap-1.5"
                >
                  <User className="w-3.5 h-3.5" />
                  My Account
                </button>
                {adminSignedIn ? (
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      onNavigate('admin');
                    }}
                    className="h-10 bg-neutral-950 text-white text-xs font-bold flex items-center justify-center gap-1.5"
                  >
                    <LayoutDashboard className="w-3.5 h-3.5" />
                    Admin
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      onNavigate('saved');
                    }}
                    className="h-10 bg-white border border-neutral-300 text-xs font-bold text-neutral-900 flex items-center justify-center gap-1.5"
                  >
                    <Heart className="w-3.5 h-3.5" />
                    Saved ({savedCount})
                  </button>
                )}
              </div>
            </div>
          </aside>
        </div>
      )}

      {appModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4 anim-backdrop"
          onClick={() => setAppModalOpen(false)}
        >
          <div
            className="w-full max-w-md bg-white p-7 space-y-4 relative text-neutral-950 anim-modal"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setAppModalOpen(false)}
              aria-label="Close modal"
              className="absolute top-4 right-4 p-1 text-neutral-500 hover:text-neutral-950"
            >
              <X className="w-5 h-5" />
            </button>
            <div className="w-12 h-12 bg-[#0b2f76] text-white flex items-center justify-center">
              <Smartphone className="w-6 h-6" />
            </div>
            <h3 className="text-xl font-extrabold">
              {settings.pwaPromptHeadline || `${settings.storeName} Mobile App`}
            </h3>
            <p className="text-sm text-neutral-600 leading-relaxed">
              {settings.pwaPromptSubtext ||
                'Shop new drops early, save boards offline, and launch OVAII straight from your home screen.'}
            </p>
            <div className="space-y-2.5 pt-2">
              <PWAInstallButton label="Install app now" className="w-full" />
              <button
                type="button"
                onClick={() => setAppModalOpen(false)}
                className="w-full h-9 border border-neutral-300 text-xs font-bold text-neutral-700 hover:border-neutral-950 hover:text-neutral-950 transition-colors"
              >
                Continue shopping
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
