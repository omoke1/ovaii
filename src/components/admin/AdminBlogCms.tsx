import { useMemo, useState, type FormEvent } from 'react';
import {
  CalendarClock,
  CheckCircle2,
  Copy,
  Eye,
  FileText,
  Globe,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { BlogCategory, BlogPost, CollectionItem, Product } from '../../types';
import { EDITORIAL_IMAGES } from '../../data/catalog';
import { DEFAULT_BLOG_CATEGORIES } from '../../data/cmsSeeds';
import { IMAGE_PRESETS } from './AdminShared';

interface AdminBlogCmsProps {
  posts: BlogPost[];
  categories?: string[];
  collections?: CollectionItem[];
  products: Product[];
  onAddCategory?: (name: string) => void;
  onDeleteCategory?: (name: string) => void;
  onAddPost: (post: BlogPost) => void;
  onUpdatePost: (id: string, patch: Partial<BlogPost>) => void;
  onDeletePost: (id: string) => void;
  onPreviewBlog: (slug?: string | null) => void;
  flashSaved: (msg: string) => void;
}

function slugify(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-');
}

function defaultScheduleValue(): string {
  const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${tomorrow.getFullYear()}-${pad(tomorrow.getMonth() + 1)}-${pad(tomorrow.getDate())}T09:00`;
}

function formatScheduledLabel(isoLocal?: string): string {
  if (!isoLocal) return 'Scheduled';
  const dt = new Date(isoLocal);
  if (Number.isNaN(dt.getTime())) return isoLocal;
  return dt.toLocaleString('en-GB', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function AdminBlogCms({
  posts,
  categories = DEFAULT_BLOG_CATEGORIES,
  collections = [],
  products,
  onAddCategory = () => {},
  onDeleteCategory = () => {},
  onAddPost,
  onUpdatePost,
  onDeletePost,
  onPreviewBlog,
  flashSaved,
}: AdminBlogCmsProps) {
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'All' | 'Published' | 'Scheduled' | 'Draft'>('All');
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [newCategoryName, setNewCategoryName] = useState('');
  const [inlineCategoryOpen, setInlineCategoryOpen] = useState(false);
  const [inlineCategoryInput, setInlineCategoryInput] = useState('');

  const availableCategories = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];
    [...categories, ...posts.map((p) => p.category)].forEach((raw) => {
      const clean = raw.trim();
      if (!clean) return;
      if (!seen.has(clean.toLowerCase())) {
        seen.add(clean.toLowerCase());
        list.push(clean);
      }
    });
    return list.length > 0 ? list : DEFAULT_BLOG_CATEGORIES;
  }, [categories, posts]);

  const handleCreateCategory = (rawName: string, selectInEditor = false) => {
    const clean = rawName.trim();
    if (!clean) return;
    const existing = availableCategories.find(
      (c) => c.toLowerCase() === clean.toLowerCase()
    );
    if (existing) {
      if (selectInEditor) setCategory(existing);
      flashSaved(`Category "${existing}" already exists`);
      return;
    }
    onAddCategory(clean);
    if (selectInEditor) setCategory(clean);
    flashSaved(`Added blog category "${clean}"`);
  };

  // Editor form state
  const [title, setTitle] = useState('');
  const [slug, setSlug] = useState('');
  const [category, setCategory] = useState<BlogCategory>(availableCategories[0] ?? 'Style Guide');
  const [author, setAuthor] = useState('OVAII Editorial Studio');
  const [coverImage, setCoverImage] = useState<string>(EDITORIAL_IMAGES.skaterTeeBlack);
  const [excerpt, setExcerpt] = useState('');
  const [content, setContent] = useState('');
  const [tagsText, setTagsText] = useState('');
  const [focusKeyword, setFocusKeyword] = useState('');
  const [metaTitle, setMetaTitle] = useState('');
  const [metaDescription, setMetaDescription] = useState('');
  const [linkedProductIds, setLinkedProductIds] = useState<string[]>([]);
  const [featuredCollectionName, setFeaturedCollectionName] = useState('');
  const [featured, setFeatured] = useState(false);
  const [status, setStatus] = useState<'Published' | 'Draft' | 'Scheduled'>('Published');
  const [scheduledAt, setScheduledAt] = useState(defaultScheduleValue());

  const filteredPosts = useMemo(() => {
    const q = query.trim().toLowerCase();
    return posts.filter((p) => {
      const statusOk = statusFilter === 'All' || p.status === statusFilter;
      const qOk =
        !q ||
        `${p.title} ${p.focusKeyword} ${p.category} ${p.tags.join(' ')}`.toLowerCase().includes(q);
      return statusOk && qOk;
    });
  }, [posts, query, statusFilter]);

  const openNew = () => {
    setEditingId(null);
    setTitle('');
    setSlug('');
    setCategory(availableCategories[0] ?? 'Style Guide');
    setInlineCategoryOpen(false);
    setInlineCategoryInput('');
    setAuthor('OVAII Editorial Studio');
    setCoverImage(EDITORIAL_IMAGES.skaterTeeBlack);
    setExcerpt('');
    setContent(
      '## Key Styling Takeaways\nShare outfit combinations, fabric highlights, or sizing insights here.\n\n## How to Wear It Now\n- Pair with relaxed tailoring for a sharp weekday look.\n- Add retro trainers for effortless weekend layering.'
    );
    setTagsText('Style Guide, Seasonal Edit');
    setFocusKeyword('');
    setMetaTitle('');
    setMetaDescription('');
    setLinkedProductIds([]);
    setFeaturedCollectionName('');
    setFeatured(false);
    setStatus('Published');
    setScheduledAt(defaultScheduleValue());
    setEditorOpen(true);
  };

  const openEdit = (post: BlogPost) => {
    setEditingId(post.id);
    setTitle(post.title);
    setSlug(post.slug);
    setCategory(post.category);
    setAuthor(post.author);
    setCoverImage(post.coverImage);
    setExcerpt(post.excerpt);
    setContent(post.content);
    setTagsText(post.tags.join(', '));
    setFocusKeyword(post.focusKeyword);
    setMetaTitle(post.metaTitle);
    setMetaDescription(post.metaDescription);
    setLinkedProductIds(post.linkedProductIds);
    setFeaturedCollectionName(post.featuredCollectionName ?? '');
    setFeatured(post.featured);
    setStatus(post.status);
    setScheduledAt(post.scheduledAt || defaultScheduleValue());
    setEditorOpen(true);
  };

  const duplicatePost = (post: BlogPost) => {
    const today = new Date().toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
    onAddPost({
      ...post,
      id: `post-${Date.now()}`,
      title: `${post.title} (Copy)`,
      slug: `${post.slug}-copy-${String(Date.now()).slice(-4)}`,
      featured: false,
      status: 'Draft',
      publishedAt: today,
      updatedAt: today,
    });
    flashSaved('Post duplicated as Draft');
  };

  const handleCoverUpload = (file: File | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') setCoverImage(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const effectiveSlug = slug.trim() || slugify(title) || 'untitled-story';
  const effectiveMetaTitle = metaTitle.trim() || (title ? `${title} | OVAII Journal` : '');
  const effectiveMetaDesc = metaDescription.trim() || excerpt.trim();
  const wordCount = content.trim().split(/\s+/).filter(Boolean).length;
  const estReadMins = Math.max(1, Math.round(wordCount / 180));

  // Live SEO audit indicators
  const seoChecks = [
    {
      label: 'Meta title length (30–68 chars)',
      ok: effectiveMetaTitle.length >= 30 && effectiveMetaTitle.length <= 68,
    },
    {
      label: 'Meta description length (110–160 chars)',
      ok: effectiveMetaDesc.length >= 110 && effectiveMetaDesc.length <= 160,
    },
    {
      label: 'Focus keyword appears in title & body',
      ok:
        focusKeyword.trim().length >= 3 &&
        title.toLowerCase().includes(focusKeyword.trim().toLowerCase()) &&
        content.toLowerCase().includes(focusKeyword.trim().toLowerCase()),
    },
    {
      label: 'Internal Shop-the-Story product linked',
      ok: linkedProductIds.length > 0,
    },
  ];

  const handleSave = (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const today = new Date().toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
    const tags = tagsText
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);

    const resolvedPubDate =
      status === 'Scheduled' && scheduledAt
        ? new Date(scheduledAt).toLocaleDateString('en-GB', {
            day: '2-digit',
            month: 'short',
            year: 'numeric',
          })
        : today;

    const payload: Omit<BlogPost, 'id'> = {
      title: title.trim(),
      slug: effectiveSlug,
      excerpt: excerpt.trim() || content.slice(0, 140),
      content: content.trim(),
      coverImage: coverImage.trim() || EDITORIAL_IMAGES.skaterTeeBlack,
      category,
      author: author.trim() || 'OVAII Editorial Studio',
      readTimeMinutes: estReadMins,
      tags,
      focusKeyword: focusKeyword.trim(),
      metaTitle: effectiveMetaTitle,
      metaDescription: effectiveMetaDesc.slice(0, 160),
      linkedProductIds,
      featuredCollectionName: featuredCollectionName.trim() || undefined,
      featured,
      status,
      scheduledAt: status === 'Scheduled' ? scheduledAt : undefined,
      publishedAt: resolvedPubDate,
      updatedAt: today,
    };

    if (editingId) {
      onUpdatePost(editingId, payload);
      flashSaved(
        status === 'Scheduled'
          ? `Scheduled "${payload.title}" for ${formatScheduledLabel(scheduledAt)}`
          : `Updated post "${payload.title}"`
      );
    } else {
      onAddPost({ id: `post-${Date.now()}`, ...payload });
      flashSaved(
        status === 'Scheduled'
          ? `Scheduled "${payload.title}" for ${formatScheduledLabel(scheduledAt)}`
          : `Created post "${payload.title}"`
      );
    }
    setEditorOpen(false);
  };

  return (
    <div className="space-y-6">
      {/* Header Bar */}
      <div className="bg-white border border-neutral-200 p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-extrabold uppercase tracking-[0.06em] text-neutral-950">
            Blog &amp; SEO Content Manager
          </h2>
          <p className="text-xs text-neutral-500 mt-0.5">
            Write SEO style guides with custom meta tags, focus keywords, Google snippet previews, and Shop-the-Story product links.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onPreviewBlog(null)}
            className="h-9 px-3.5 border border-neutral-300 hover:border-neutral-950 text-xs font-bold inline-flex items-center gap-1.5"
          >
            <Eye className="w-3.5 h-3.5" />
            View Live Blog
          </button>
          <button
            type="button"
            onClick={openNew}
            className="h-9 px-4 bg-neutral-950 hover:bg-neutral-800 text-white text-xs font-extrabold uppercase tracking-[0.05em] inline-flex items-center gap-1.5"
          >
            <Plus className="w-3.5 h-3.5" />
            New Blog Post
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex border border-neutral-300 bg-white">
          {(['All', 'Published', 'Scheduled', 'Draft'] as const).map((st) => {
            const count = st === 'All' ? posts.length : posts.filter((p) => p.status === st).length;
            return (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-3.5 py-2 text-xs font-bold inline-flex items-center gap-1.5 ${
                  statusFilter === st
                    ? 'bg-neutral-950 text-white'
                    : 'text-neutral-700 hover:bg-neutral-50'
                }`}
              >
                <span>{st}</span>
                <span className={`text-[10px] tabular-nums ${statusFilter === st ? 'text-neutral-300' : 'text-neutral-400'}`}>
                  ({count})
                </span>
              </button>
            );
          })}
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search posts or focus keywords..."
            className="w-full h-9 pl-9 pr-3 border border-neutral-300 bg-white text-xs focus:outline-none focus:border-neutral-950"
          />
        </div>
      </div>

      {/* Blog Categories Bar */}
      <div className="bg-white border border-neutral-200 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-[11px] font-extrabold uppercase tracking-[0.06em] text-neutral-950">
              Blog Categories ({availableCategories.length})
            </p>
            <p className="text-[11px] text-neutral-500">
              Create categories for editorial posts and storefront journal tabs.
            </p>
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleCreateCategory(newCategoryName, false);
              setNewCategoryName('');
            }}
            className="flex items-center gap-1.5"
          >
            <input
              type="text"
              value={newCategoryName}
              onChange={(e) => setNewCategoryName(e.target.value)}
              placeholder="New blog category name..."
              className="h-8 px-2.5 border border-neutral-300 text-xs w-48 focus:outline-none focus:border-neutral-950"
            />
            <button
              type="submit"
              className="h-8 px-3 bg-neutral-950 hover:bg-neutral-800 text-white text-[11px] font-extrabold uppercase tracking-[0.05em]"
            >
              + Add
            </button>
          </form>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {availableCategories.map((catName) => {
            const count = posts.filter(
              (p) => p.category.toLowerCase() === catName.toLowerCase()
            ).length;
            return (
              <span
                key={catName}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-neutral-100 border border-neutral-200 text-xs font-semibold text-neutral-800"
              >
                <span>{catName}</span>
                <span className="text-[10px] text-neutral-500 tabular-nums">({count})</span>
                {availableCategories.length > 1 && count === 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      onDeleteCategory(catName);
                      flashSaved(`Removed category "${catName}"`);
                    }}
                    aria-label={`Remove ${catName}`}
                    className="text-neutral-400 hover:text-rose-600"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </span>
            );
          })}
        </div>
      </div>

      {/* Posts Table */}
      <div className="bg-white border border-neutral-200 overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-neutral-200 bg-neutral-50 text-[10px] font-extrabold uppercase tracking-[0.08em] text-neutral-500">
              <th className="py-3 px-4">Article</th>
              <th className="py-3 px-3">Category</th>
              <th className="py-3 px-3">Focus Keyword</th>
              <th className="py-3 px-3">Linked Items</th>
              <th className="py-3 px-3">Status</th>
              <th className="py-3 px-4 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-neutral-200">
            {filteredPosts.map((post) => (
              <tr key={post.id} className="hover:bg-neutral-50">
                <td className="py-3 px-4">
                  <div className="flex items-center gap-3">
                    <img
                      src={post.coverImage}
                      alt={post.title}
                      className="w-12 h-9 object-cover bg-neutral-100 border border-neutral-200 shrink-0"
                    />
                    <div className="min-w-0 max-w-xs">
                      <p className="font-extrabold text-neutral-950 truncate">{post.title}</p>
                      <p className="text-[11px] text-neutral-500 truncate">/blog/{post.slug}</p>
                    </div>
                  </div>
                </td>
                <td className="py-3 px-3 font-semibold text-neutral-700">{post.category}</td>
                <td className="py-3 px-3 text-neutral-600">{post.focusKeyword || '—'}</td>
                <td className="py-3 px-3 tabular-nums font-bold">
                  {post.linkedProductIds.length} products
                </td>
                <td className="py-3 px-3">
                  <div className="space-y-1">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          const today = new Date().toLocaleDateString('en-GB', {
                            day: '2-digit',
                            month: 'short',
                            year: 'numeric',
                          });
                          const next = post.status === 'Published' ? 'Draft' : 'Published';
                          onUpdatePost(post.id, {
                            status: next,
                            ...(next === 'Published' ? { publishedAt: today, scheduledAt: undefined } : {}),
                          });
                          flashSaved(next === 'Published' ? 'Post published live' : 'Post moved to Draft');
                        }}
                        className={`px-2 py-0.5 text-[10px] font-extrabold uppercase ${
                          post.status === 'Published'
                            ? 'bg-[#e6f4ec] text-[#0c5d37]'
                            : post.status === 'Scheduled'
                              ? 'bg-sky-50 text-sky-800 border border-sky-200'
                              : 'bg-amber-50 text-amber-800'
                        }`}
                      >
                        {post.status}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onUpdatePost(post.id, { featured: !post.featured });
                          flashSaved(post.featured ? 'Unfeatured post' : 'Set as Featured Hero');
                        }}
                        className={`px-2 py-0.5 text-[10px] font-bold uppercase border ${
                          post.featured
                            ? 'border-neutral-950 bg-neutral-950 text-white'
                            : 'border-neutral-300 text-neutral-500'
                        }`}
                      >
                        {post.featured ? 'Featured' : 'Feature'}
                      </button>
                    </div>
                    {post.status === 'Scheduled' && post.scheduledAt && (
                      <p className="text-[10px] text-sky-700 font-semibold inline-flex items-center gap-1">
                        <CalendarClock className="w-3 h-3" />
                        Goes live {formatScheduledLabel(post.scheduledAt)}
                      </p>
                    )}
                  </div>
                </td>
                <td className="py-3 px-4 text-right whitespace-nowrap space-x-1">
                  <button
                    type="button"
                    onClick={() => onPreviewBlog(post.slug)}
                    title="View on storefront"
                    className="p-1.5 border border-neutral-300 hover:border-neutral-950 inline-flex items-center"
                  >
                    <Eye className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => openEdit(post)}
                    title="Edit article & SEO"
                    className="p-1.5 border border-neutral-300 hover:border-neutral-950 inline-flex items-center"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => duplicatePost(post)}
                    title="Duplicate post"
                    className="p-1.5 border border-neutral-300 hover:border-neutral-950 inline-flex items-center"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onDeletePost(post.id);
                      flashSaved('Blog post deleted');
                    }}
                    title="Delete post"
                    className="p-1.5 border border-neutral-300 hover:border-rose-500 text-rose-600 inline-flex items-center"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Blog & SEO Editor Modal */}
      {editorOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-3 sm:p-5"
          onClick={() => setEditorOpen(false)}
        >
          <form
            onSubmit={handleSave}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-5xl bg-white max-h-[92vh] flex flex-col overflow-hidden"
          >
            <div className="px-6 py-4 border-b border-neutral-200 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <FileText className="w-4 h-4 text-[#018849]" />
                <h3 className="text-base font-extrabold text-neutral-950">
                  {editingId ? 'Edit Blog Post & SEO' : 'Create SEO Blog Post'}
                </h3>
              </div>
              <button type="button" onClick={() => setEditorOpen(false)} className="p-1">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 grid grid-cols-1 lg:grid-cols-12 gap-6 text-xs">
              {/* Main Content Column */}
              <div className="lg:col-span-7 space-y-4">
                <label className="block">
                  <span className="font-bold text-neutral-700">Article Title *</span>
                  <input
                    required
                    type="text"
                    value={title}
                    onChange={(e) => {
                      const next = e.target.value;
                      setTitle(next);
                      if (!editingId && !slug) {
                        setSlug(slugify(next));
                      }
                    }}
                    placeholder="e.g. How to Style Wide-Leg Tailored Trousers for Winter"
                    className="mt-1 w-full h-10 px-3 border border-neutral-300 text-sm font-semibold"
                  />
                </label>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="block">
                    <span className="font-bold text-neutral-700">URL Slug</span>
                    <input
                      type="text"
                      value={slug}
                      onChange={(e) => setSlug(slugify(e.target.value))}
                      placeholder="auto-generated-from-title"
                      className="mt-1 w-full h-9 px-3 border border-neutral-300 font-mono text-[11px]"
                    />
                  </label>
                  <div className="block space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-neutral-700">Category</span>
                      <button
                        type="button"
                        onClick={() => setInlineCategoryOpen((v) => !v)}
                        className="text-[11px] font-extrabold text-[#018849] hover:underline"
                      >
                        {inlineCategoryOpen ? 'Close' : '+ Name new category'}
                      </button>
                    </div>
                    <select
                      value={category}
                      onChange={(e) => setCategory(e.target.value as BlogCategory)}
                      className="w-full h-9 px-3 border border-neutral-300 bg-white"
                    >
                      {availableCategories.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                    {inlineCategoryOpen && (
                      <div className="flex items-center gap-1.5 pt-1">
                        <input
                          type="text"
                          value={inlineCategoryInput}
                          onChange={(e) => setInlineCategoryInput(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              e.stopPropagation();
                              handleCreateCategory(inlineCategoryInput, true);
                              setInlineCategoryInput('');
                              setInlineCategoryOpen(false);
                            }
                          }}
                          placeholder="Type new category name..."
                          className="flex-1 min-w-0 h-8 px-2.5 border border-neutral-950 bg-white text-xs"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            handleCreateCategory(inlineCategoryInput, true);
                            setInlineCategoryInput('');
                            setInlineCategoryOpen(false);
                          }}
                          className="h-8 px-3 bg-neutral-950 text-white text-[11px] font-bold"
                        >
                          Add
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                <label className="block">
                  <span className="font-bold text-neutral-700">Excerpt / Lead Summary</span>
                  <textarea
                    rows={2}
                    value={excerpt}
                    onChange={(e) => setExcerpt(e.target.value)}
                    placeholder="Short 1–2 sentence hook shown on blog cards and social previews..."
                    className="mt-1 w-full p-3 border border-neutral-300"
                  />
                </label>

                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold text-neutral-700">
                      Article Body ({wordCount} words · ~{estReadMins} min read)
                    </span>
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        onClick={() => setContent((c) => `${c.trim()}\n\n## New Section Heading\n`)}
                        className="px-2 py-1 border border-neutral-300 hover:border-neutral-950 font-bold"
                      >
                        + Heading
                      </button>
                      <button
                        type="button"
                        onClick={() => setContent((c) => `${c.trim()}\n- Styling Tip: `)}
                        className="px-2 py-1 border border-neutral-300 hover:border-neutral-950 font-bold"
                      >
                        + Bullet
                      </button>
                    </div>
                  </div>
                  <textarea
                    required
                    rows={9}
                    value={content}
                    onChange={(e) => setContent(e.target.value)}
                    placeholder="Use '## Heading' for subheadings and '- Point' for bullet lists..."
                    className="w-full p-3 border border-neutral-300 font-sans leading-relaxed"
                  />
                </div>

                {/* Cover Image Picker */}
                <div className="border border-neutral-200 p-3 bg-neutral-50/50 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-neutral-700">Cover Image</span>
                    <label className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-white border border-neutral-300 hover:border-neutral-950 font-bold cursor-pointer">
                      <Upload className="w-3 h-3" />
                      Upload image
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => handleCoverUpload(e.target.files?.[0])}
                      />
                    </label>
                  </div>
                  <input
                    type="text"
                    value={coverImage}
                    onChange={(e) => setCoverImage(e.target.value)}
                    placeholder="Image URL or select preset below"
                    className="w-full h-9 px-2.5 border border-neutral-300 bg-white"
                  />
                  <div className="flex gap-1.5 overflow-x-auto pt-1">
                    {IMAGE_PRESETS.map((preset) => (
                      <button
                        key={preset.label}
                        type="button"
                        onClick={() => setCoverImage(preset.src)}
                        className={`shrink-0 border p-0.5 ${
                          coverImage === preset.src ? 'border-neutral-950' : 'border-neutral-200'
                        }`}
                      >
                        <img src={preset.src} alt={preset.label} className="w-11 h-11 object-cover" />
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Right Column: SEO Optimizer + Shop-the-Story */}
              <div className="lg:col-span-5 space-y-4">
                {/* Live Google Search Snippet Preview */}
                <div className="border border-neutral-200 p-4 bg-[#fafafa] space-y-2">
                  <p className="text-[10px] font-extrabold uppercase tracking-[0.08em] text-neutral-500 inline-flex items-center gap-1">
                    <Globe className="w-3.5 h-3.5 text-[#018849]" />
                    Google Search Preview
                  </p>
                  <div className="bg-white border border-neutral-200 p-3 space-y-1">
                    <p className="text-[11px] text-neutral-500 truncate">
                      ovaii.com › blog › {effectiveSlug}
                    </p>
                    <p className="text-sm font-bold text-[#1a0dab] leading-snug line-clamp-1">
                      {effectiveMetaTitle || 'Your SEO Meta Title appears here'}
                    </p>
                    <p className="text-[11px] text-neutral-600 leading-snug line-clamp-2">
                      {effectiveMetaDesc || 'Add a compelling 120–160 character meta description to improve organic click-through rate.'}
                    </p>
                  </div>
                </div>

                {/* SEO Inputs & Live Checklist */}
                <div className="border border-neutral-200 p-4 space-y-3">
                  <p className="text-[10px] font-extrabold uppercase tracking-[0.08em] text-neutral-950 inline-flex items-center gap-1">
                    <Sparkles className="w-3.5 h-3.5 text-[#018849]" />
                    SEO Metadata &amp; Checklist
                  </p>

                  <label className="block">
                    <span className="font-bold text-neutral-700">Focus Keyword</span>
                    <input
                      type="text"
                      value={focusKeyword}
                      onChange={(e) => setFocusKeyword(e.target.value)}
                      placeholder="e.g. oversized skater tee"
                      className="mt-1 w-full h-9 px-2.5 border border-neutral-300"
                    />
                  </label>

                  <label className="block">
                    <span className="font-bold text-neutral-700">
                      SEO Meta Title ({effectiveMetaTitle.length}/68)
                    </span>
                    <input
                      type="text"
                      value={metaTitle}
                      onChange={(e) => setMetaTitle(e.target.value)}
                      placeholder={`${title || 'Article Title'} | OVAII Journal`}
                      className="mt-1 w-full h-9 px-2.5 border border-neutral-300"
                    />
                  </label>

                  <label className="block">
                    <span className="font-bold text-neutral-700">
                      SEO Meta Description ({effectiveMetaDesc.length}/160)
                    </span>
                    <textarea
                      rows={2}
                      value={metaDescription}
                      onChange={(e) => setMetaDescription(e.target.value)}
                      placeholder="Summarize what shoppers learn and include the focus keyword..."
                      className="mt-1 w-full p-2.5 border border-neutral-300"
                    />
                  </label>

                  <label className="block">
                    <span className="font-bold text-neutral-700">SEO Tags (comma separated)</span>
                    <input
                      type="text"
                      value={tagsText}
                      onChange={(e) => setTagsText(e.target.value)}
                      className="mt-1 w-full h-9 px-2.5 border border-neutral-300"
                    />
                  </label>

                  <div className="pt-2 border-t border-neutral-100 space-y-1.5">
                    {seoChecks.map((chk) => (
                      <div key={chk.label} className="flex items-center gap-2 text-[11px]">
                        <CheckCircle2
                          className={`w-3.5 h-3.5 shrink-0 ${
                            chk.ok ? 'text-[#018849]' : 'text-neutral-300'
                          }`}
                        />
                        <span className={chk.ok ? 'text-neutral-900 font-semibold' : 'text-neutral-500'}>
                          {chk.label}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Shop-the-Story Product Linker */}
                <div className="border border-neutral-200 p-4 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-extrabold uppercase tracking-[0.08em] text-neutral-950">
                      Shop-the-Story Linked Products ({linkedProductIds.length})
                    </span>
                    {linkedProductIds.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setLinkedProductIds([])}
                        className="text-[11px] font-bold text-neutral-500 hover:text-neutral-950 underline"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                  <div className="max-h-36 overflow-y-auto space-y-1 pr-1">
                    {products.map((prod) => {
                      const checked = linkedProductIds.includes(prod.id);
                      return (
                        <label
                          key={prod.id}
                          className={`flex items-center gap-2 px-2.5 py-1.5 border cursor-pointer text-[11px] ${
                            checked
                              ? 'border-neutral-950 bg-neutral-950 text-white'
                              : 'border-neutral-200 bg-white text-neutral-800'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() =>
                              setLinkedProductIds((prev) =>
                                prev.includes(prod.id)
                                  ? prev.filter((id) => id !== prod.id)
                                  : [...prev, prod.id]
                              )
                            }
                            className="w-3.5 h-3.5 accent-neutral-950 shrink-0"
                          />
                          <span className="truncate flex-1">{prod.title}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>

                {/* Publishing Meta & Schedule */}
                <div className="grid grid-cols-2 gap-3 border border-neutral-200 p-3 bg-neutral-50/50">
                  <label className="block">
                    <span className="font-bold text-neutral-700">Author</span>
                    <input
                      type="text"
                      value={author}
                      onChange={(e) => setAuthor(e.target.value)}
                      className="mt-1 w-full h-9 px-2.5 border border-neutral-300 bg-white"
                    />
                  </label>
                  <label className="block">
                    <span className="font-bold text-neutral-700">Publishing Status</span>
                    <select
                      value={status}
                      onChange={(e) =>
                        setStatus(e.target.value as 'Published' | 'Draft' | 'Scheduled')
                      }
                      className="mt-1 w-full h-9 px-2.5 border border-neutral-300 bg-white"
                    >
                      <option value="Published">Published (Live now)</option>
                      <option value="Scheduled">Scheduled (Auto-publish)</option>
                      <option value="Draft">Draft (Hidden)</option>
                    </select>
                  </label>
                  {status === 'Scheduled' && (
                    <label className="col-span-2 block bg-sky-50 border border-sky-200 p-2.5 space-y-1">
                      <span className="font-bold text-sky-900 inline-flex items-center gap-1.5">
                        <CalendarClock className="w-3.5 h-3.5" />
                        Schedule Publish Date &amp; Time
                      </span>
                      <input
                        required
                        type="datetime-local"
                        value={scheduledAt}
                        onChange={(e) => setScheduledAt(e.target.value)}
                        className="w-full h-9 px-2.5 border border-sky-300 bg-white text-xs font-semibold"
                      />
                      <p className="text-[10px] text-sky-800">
                        Hidden on the storefront until this time is reached, then published automatically.
                      </p>
                    </label>
                  )}
                  {collections.length > 0 && (
                    <label className="col-span-2 block">
                      <span className="font-bold text-neutral-700">
                        Highlight Collection Banner (Optional)
                      </span>
                      <select
                        value={featuredCollectionName}
                        onChange={(e) => setFeaturedCollectionName(e.target.value)}
                        className="mt-1 w-full h-9 px-2.5 border border-neutral-300 bg-white"
                      >
                        <option value="">None</option>
                        {collections.map((col) => (
                          <option key={col.id} value={col.name}>
                            {col.name}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                  <label className="col-span-2 flex items-center gap-2 font-bold">
                    <input
                      type="checkbox"
                      checked={featured}
                      onChange={(e) => setFeatured(e.target.checked)}
                      className="w-4 h-4 accent-neutral-950"
                    />
                    Feature as hero story on Blog homepage
                  </label>
                </div>
              </div>
            </div>

            <div className="px-6 py-3.5 border-t border-neutral-200 bg-neutral-50 flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setEditorOpen(false)}
                className="h-9 px-4 border border-neutral-300 bg-white text-xs font-bold"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="h-9 px-5 bg-neutral-950 hover:bg-neutral-800 text-white text-xs font-extrabold uppercase tracking-[0.06em]"
              >
                {status === 'Scheduled'
                  ? 'Schedule Post'
                  : editingId
                    ? 'Save Article'
                    : 'Publish Article'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
