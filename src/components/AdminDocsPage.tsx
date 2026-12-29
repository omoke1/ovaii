import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  ArrowLeft,
  BookOpen,
  CheckSquare,
  Download,
  Edit3,
  Eye,
  Lock,
  LogOut,
  Menu,
  Printer,
  RefreshCw,
  Save,
  Search,
  Square,
  X,
} from 'lucide-react';
import type { AdminSession, RoutePath } from '../types';
import { api } from '../utils/api';
import { normalizeTeamRole } from '../utils/layout';
import { OvaiiSpinner } from './OvaiiSpinner';

interface AdminDocsPageProps {
  adminSession: AdminSession;
  onAdminSignOut: () => void;
  onNavigate: (route: RoutePath) => void;
}

interface DocSection {
  id: string;
  title: string;
  level: number;
  lines: string[];
}

function slugifyHeading(text: string): string {
  return text
    .toLowerCase()
    .replace(/[`*_~]/g, '')
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-');
}

function isSafeHref(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('#') || trimmed.startsWith('/') || trimmed.startsWith('./')) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function renderInline(text: string, keyPrefix: string): ReactNode[] {
  const tokens: ReactNode[] = [];
  const pattern = /(\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*|\[[^\]]+\]\([^)]+\))/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let idx = 0;

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      tokens.push(text.slice(lastIndex, match.index));
    }
    const raw = match[0];
    if (raw.startsWith('**') && raw.endsWith('**')) {
      tokens.push(
        <strong key={`${keyPrefix}-b-${idx++}`} className="font-bold text-neutral-950">
          {renderInline(raw.slice(2, -2), `${keyPrefix}-bi-${idx}`)}
        </strong>
      );
    } else if (raw.startsWith('`') && raw.endsWith('`')) {
      tokens.push(
        <code
          key={`${keyPrefix}-c-${idx++}`}
          className="px-1.5 py-0.5 bg-neutral-100 border border-neutral-200 text-[12px] font-mono text-neutral-900 rounded-[2px]"
        >
          {raw.slice(1, -1)}
        </code>
      );
    } else if (raw.startsWith('*') && raw.endsWith('*')) {
      tokens.push(
        <em key={`${keyPrefix}-i-${idx++}`} className="italic text-neutral-700">
          {raw.slice(1, -1)}
        </em>
      );
    } else if (raw.startsWith('[')) {
      const linkMatch = raw.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
      if (linkMatch) {
        const label = linkMatch[1];
        const href = linkMatch[2];
        if (href.startsWith('#')) {
          tokens.push(
            <a
              key={`${keyPrefix}-a-${idx++}`}
              href={href}
              className="font-semibold text-[#018849] underline underline-offset-2 hover:text-[#006d3a]"
            >
              {label}
            </a>
          );
        } else if (isSafeHref(href) && !href.startsWith('./')) {
          tokens.push(
            <a
              key={`${keyPrefix}-a-${idx++}`}
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-[#018849] underline underline-offset-2 hover:text-[#006d3a]"
            >
              {label}
            </a>
          );
        } else {
          tokens.push(
            <code
              key={`${keyPrefix}-fc-${idx++}`}
              className="px-1.5 py-0.5 bg-neutral-100 border border-neutral-200 text-[12px] font-mono text-neutral-900 rounded-[2px]"
            >
              {label}
            </code>
          );
        }
      } else {
        tokens.push(raw);
      }
    }
    lastIndex = pattern.lastIndex;
  }

  if (lastIndex < text.length) {
    tokens.push(text.slice(lastIndex));
  }
  return tokens;
}

function renderMarkdownBlocks(lines: string[], sectionKey: string): ReactNode[] {
  const blocks: ReactNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i++;
      continue;
    }

    if (/^---+$/.test(trimmed)) {
      blocks.push(<hr key={`${sectionKey}-hr-${i}`} className="border-neutral-200 my-6" />);
      i++;
      continue;
    }

    // Headings
    const headingMatch = trimmed.match(/^(#{1,4})\s+(.*)$/);
    if (headingMatch) {
      const level = headingMatch[1].length;
      const content = headingMatch[2];
      const id = slugifyHeading(content);
      if (level === 1) {
        blocks.push(
          <h1
            key={`${sectionKey}-h1-${i}`}
            id={id}
            className="text-2xl sm:text-3xl font-extrabold tracking-tight text-neutral-950 mb-4 scroll-mt-24"
          >
            {renderInline(content, `${sectionKey}-h1t-${i}`)}
          </h1>
        );
      } else if (level === 2) {
        blocks.push(
          <h2
            key={`${sectionKey}-h2-${i}`}
            id={id}
            className="text-lg sm:text-xl font-extrabold tracking-tight text-neutral-950 mt-8 mb-3 pb-2 border-b border-neutral-200 scroll-mt-24"
          >
            {renderInline(content, `${sectionKey}-h2t-${i}`)}
          </h2>
        );
      } else if (level === 3) {
        blocks.push(
          <h3
            key={`${sectionKey}-h3-${i}`}
            id={id}
            className="text-base font-extrabold text-neutral-950 mt-6 mb-2 scroll-mt-24"
          >
            {renderInline(content, `${sectionKey}-h3t-${i}`)}
          </h3>
        );
      } else {
        blocks.push(
          <h4
            key={`${sectionKey}-h4-${i}`}
            id={id}
            className="text-sm font-extrabold uppercase tracking-[0.04em] text-neutral-800 mt-4 mb-1.5 scroll-mt-24"
          >
            {renderInline(content, `${sectionKey}-h4t-${i}`)}
          </h4>
        );
      }
      i++;
      continue;
    }

    // Tables
    if (
      trimmed.startsWith('|') &&
      i + 1 < lines.length &&
      /^\s*\|[\s:-]+\|/.test(lines[i + 1])
    ) {
      const parseRow = (rowLine: string) =>
        rowLine
          .trim()
          .replace(/^\|/, '')
          .replace(/\|$/, '')
          .split('|')
          .map((cell) => cell.trim());

      const headers = parseRow(trimmed);
      const rows: string[][] = [];
      i += 2;
      while (i < lines.length && lines[i].trim().startsWith('|')) {
        rows.push(parseRow(lines[i]));
        i++;
      }

      blocks.push(
        <div
          key={`${sectionKey}-tbl-${i}`}
          className="my-4 overflow-x-auto border border-neutral-200 bg-white"
        >
          <table className="w-full text-left text-xs sm:text-[13px] border-collapse">
            <thead className="bg-neutral-50 border-b border-neutral-200">
              <tr>
                {headers.map((h, hi) => (
                  <th
                    key={hi}
                    className="px-3.5 py-2.5 text-[11px] font-extrabold uppercase tracking-[0.05em] text-neutral-700 whitespace-nowrap"
                  >
                    {renderInline(h, `${sectionKey}-th-${i}-${hi}`)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-200">
              {rows.map((r, ri) => (
                <tr key={ri} className="align-top hover:bg-neutral-50/70">
                  {r.map((cell, ci) => (
                    <td key={ci} className="px-3.5 py-2.5 text-neutral-700 leading-relaxed">
                      {renderInline(cell, `${sectionKey}-td-${i}-${ri}-${ci}`)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
      continue;
    }

    // Blockquote
    if (trimmed.startsWith('>')) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ''));
        i++;
      }
      blocks.push(
        <blockquote
          key={`${sectionKey}-bq-${i}`}
          className="my-4 border-l-4 border-[#018849] bg-[#f4f9f6] px-4 py-3 text-sm text-neutral-800 leading-relaxed"
        >
          {quoteLines.map((ql, qi) => (
            <p key={qi} className={qi > 0 ? 'mt-1.5' : ''}>
              {renderInline(ql, `${sectionKey}-bqt-${i}-${qi}`)}
            </p>
          ))}
        </blockquote>
      );
      continue;
    }

    // Checklist / Bullet list
    if (/^[-*]\s+/.test(trimmed)) {
      const listItems: string[] = [];
      while (i < lines.length && /^\s*[-*]\s+/.test(lines[i])) {
        listItems.push(lines[i].trim().replace(/^[-*]\s+/, ''));
        i++;
      }
      blocks.push(
        <ul key={`${sectionKey}-ul-${i}`} className="my-3 space-y-2 text-sm text-neutral-700">
          {listItems.map((item, li) => {
            const checkMatch = item.match(/^\[([ xX])\]\s+(.*)$/);
            if (checkMatch) {
              const checked = checkMatch[1].toLowerCase() === 'x';
              return (
                <li key={li} className="flex items-start gap-2.5 leading-relaxed">
                  {checked ? (
                    <CheckSquare className="w-4 h-4 text-[#018849] shrink-0 mt-0.5" />
                  ) : (
                    <Square className="w-4 h-4 text-neutral-400 shrink-0 mt-0.5" />
                  )}
                  <span>{renderInline(checkMatch[2], `${sectionKey}-chk-${i}-${li}`)}</span>
                </li>
              );
            }
            return (
              <li key={li} className="flex items-start gap-2.5 leading-relaxed">
                <span className="w-1.5 h-1.5 rounded-full bg-neutral-400 shrink-0 mt-2" />
                <span>{renderInline(item, `${sectionKey}-li-${i}-${li}`)}</span>
              </li>
            );
          })}
        </ul>
      );
      continue;
    }

    // Numbered list
    if (/^\d+\.\s+/.test(trimmed)) {
      const listItems: string[] = [];
      while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
        listItems.push(lines[i].trim().replace(/^\d+\.\s+/, ''));
        i++;
      }
      blocks.push(
        <ol
          key={`${sectionKey}-ol-${i}`}
          className="my-3 list-decimal list-inside space-y-2 text-sm text-neutral-700"
        >
          {listItems.map((item, li) => (
            <li key={li} className="leading-relaxed pl-1">
              {renderInline(item, `${sectionKey}-oli-${i}-${li}`)}
            </li>
          ))}
        </ol>
      );
      continue;
    }

    // Paragraph
    const paraLines: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() !== '' &&
      !/^(#{1,4}\s+|[-*]\s+|\d+\.\s+|>|\||---+$)/.test(lines[i].trim())
    ) {
      paraLines.push(lines[i].trim());
      i++;
    }
    blocks.push(
      <p key={`${sectionKey}-p-${i}`} className="my-3 text-sm text-neutral-700 leading-relaxed">
        {renderInline(paraLines.join(' '), `${sectionKey}-pt-${i}`)}
      </p>
    );
  }

  return blocks;
}

function parseDocSections(markdown: string): DocSection[] {
  const lines = markdown.split(/\r?\n/);
  const sections: DocSection[] = [];
  let current: DocSection = {
    id: 'overview',
    title: 'Overview',
    level: 1,
    lines: [],
  };

  for (const line of lines) {
    const h2 = line.match(/^##\s+(.*)$/);
    if (h2) {
      if (current.lines.length > 0 || current.title !== 'Overview') {
        sections.push(current);
      }
      current = {
        id: slugifyHeading(h2[1]),
        title: h2[1].trim(),
        level: 2,
        lines: [line],
      };
    } else {
      current.lines.push(line);
    }
  }
  if (current.lines.length > 0) {
    sections.push(current);
  }
  return sections;
}

export function AdminDocsPage({
  adminSession,
  onAdminSignOut,
  onNavigate,
}: AdminDocsPageProps) {
  const [markdown, setMarkdown] = useState('');
  const [updatedAt, setUpdatedAt] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [tocOpen, setTocOpen] = useState(false);
  const [editMode, setEditMode] = useState(false);
  const [editTab, setEditTab] = useState<'write' | 'preview'>('write');
  const [draft, setDraft] = useState('');
  const [saving, setSaving] = useState(false);
  const [saveFeedback, setSaveFeedback] = useState('');
  const canEdit = normalizeTeamRole(adminSession.role) === 'Admin';

  const loadDocs = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.getAdminDocs();
      setMarkdown(res.markdown);
      setUpdatedAt(res.updatedAt);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to load internal handover documentation.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadDocs();
  }, [loadDocs]);

  const sections = useMemo(() => parseDocSections(markdown), [markdown]);
  const tocItems = useMemo(
    () => sections.filter((s) => s.level === 2 && !/table of contents/i.test(s.title)),
    [sections]
  );

  const visibleSections = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return sections.filter((s) => !/table of contents/i.test(s.title));
    return sections.filter(
      (s) =>
        !/table of contents/i.test(s.title) &&
        (s.title.toLowerCase().includes(q) || s.lines.join('\n').toLowerCase().includes(q))
    );
  }, [query, sections]);

  const handleDownloadMd = () => {
    if (!markdown) return;
    const blob = new Blob([markdown], { type: 'text/markdown;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'OVAII-Owner-Handover-Guide.md';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleStartEdit = () => {
    setDraft(markdown);
    setEditTab('write');
    setSaveFeedback('');
    setEditMode(true);
  };

  const handleSaveHandbook = async () => {
    if (!draft.trim()) {
      setSaveFeedback('Handbook cannot be empty.');
      return;
    }
    setSaving(true);
    setSaveFeedback('');
    try {
      const res = await api.updateAdminDocs(draft);
      setMarkdown(res.markdown);
      setUpdatedAt(res.updatedAt);
      setEditMode(false);
      setSaveFeedback('Saved handbook changes.');
      window.setTimeout(() => setSaveFeedback(''), 3000);
    } catch (err) {
      setSaveFeedback(err instanceof Error ? err.message : 'Unable to save handbook.');
    } finally {
      setSaving(false);
    }
  };

  const previewSections = useMemo(() => parseDocSections(draft), [draft]);

  return (
    <div className="min-h-screen bg-[#f4f4f4] text-neutral-950">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 bg-black text-white border-b border-neutral-800 print:hidden">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setTocOpen((o) => !o)}
              aria-label="Toggle contents menu"
              className="lg:hidden p-1.5 text-neutral-300 hover:text-white"
            >
              {tocOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
            <BookOpen className="w-4 h-4 text-[#018849] shrink-0" />
            <span className="text-xs sm:text-sm font-extrabold uppercase tracking-[0.06em] truncate">
              OVAII Owner Docs
            </span>
            <span className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 bg-neutral-800 border border-neutral-700 text-[10px] font-bold uppercase tracking-[0.06em] text-emerald-400">
              <Lock className="w-3 h-3" />
              Team Only
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {canEdit && !editMode && !loading && !error && (
              <button
                type="button"
                onClick={handleStartEdit}
                className="h-8 px-3 bg-white text-neutral-950 hover:bg-neutral-200 text-[11px] font-extrabold inline-flex items-center gap-1.5 transition-colors"
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Edit Handbook</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => onNavigate('admin')}
              className="h-8 px-3 border border-neutral-700 hover:border-white text-[11px] font-bold inline-flex items-center gap-1.5 transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Back to Admin</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadMd}
              disabled={!markdown}
              className="h-8 px-3 border border-neutral-700 hover:border-white disabled:opacity-40 text-[11px] font-bold inline-flex items-center gap-1.5 transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Download .md</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              disabled={!markdown}
              className="h-8 px-3 bg-[#018849] hover:bg-[#006d3a] disabled:opacity-40 text-white text-[11px] font-bold inline-flex items-center gap-1.5 transition-colors"
            >
              <Printer className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Print / PDF</span>
            </button>
            <button
              type="button"
              onClick={onAdminSignOut}
              title={`Sign out (${adminSession.email})`}
              className="h-8 px-2.5 border border-neutral-700 hover:border-rose-400 hover:text-rose-300 text-[11px] font-bold inline-flex items-center gap-1 transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </header>

      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-6 lg:py-8 grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Sidebar TOC */}
        <aside
          className={`${
            tocOpen ? 'block' : 'hidden'
          } lg:block lg:col-span-3 print:hidden`}
        >
          <div className="lg:sticky lg:top-20 bg-white border border-neutral-200 p-4 space-y-4">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search docs..."
                className="w-full h-9 pl-8 pr-3 bg-neutral-50 border border-neutral-300 text-xs focus:border-neutral-950 focus:outline-none"
              />
            </div>

            <div className="space-y-1 max-h-[65vh] overflow-y-auto pr-1">
              <p className="text-[10px] font-extrabold uppercase tracking-[0.08em] text-neutral-400 px-2 pb-1">
                Contents
              </p>
              {tocItems.map((item) => (
                <a
                  key={item.id}
                  href={`#${item.id}`}
                  onClick={() => {
                    setQuery('');
                    setTocOpen(false);
                  }}
                  className="block px-2 py-1.5 text-xs font-medium text-neutral-700 hover:text-neutral-950 hover:bg-neutral-100 transition-colors"
                >
                  {item.title}
                </a>
              ))}
            </div>

            <div className="pt-3 border-t border-neutral-200 text-[11px] text-neutral-500 space-y-1">
              <p className="font-bold text-neutral-800 truncate">{adminSession.name}</p>
              <p className="truncate">{adminSession.role}</p>
              {updatedAt && (
                <p className="text-[10px] text-neutral-400">
                  Updated {new Date(updatedAt).toLocaleDateString()}
                </p>
              )}
            </div>
          </div>
        </aside>

        {/* Main Content */}
        <main className="lg:col-span-9 min-w-0">
          {loading ? (
            <div className="bg-white border border-neutral-200 py-24 flex flex-col items-center justify-center gap-3">
              <OvaiiSpinner size="md" />
              <p className="text-xs font-semibold text-neutral-500">
                Loading private team documentation...
              </p>
            </div>
          ) : error ? (
            <div className="bg-white border border-rose-200 p-8 text-center space-y-3">
              <p className="text-sm font-bold text-rose-700">{error}</p>
              <button
                type="button"
                onClick={() => void loadDocs()}
                className="h-9 px-4 bg-neutral-950 text-white text-xs font-bold inline-flex items-center gap-1.5"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Retry
              </button>
            </div>
          ) : editMode ? (
            <div className="bg-white border border-neutral-200 overflow-hidden">
              <div className="px-5 py-3 border-b border-neutral-200 bg-neutral-50 flex flex-wrap items-center justify-between gap-3">
                <div className="inline-flex border border-neutral-300">
                  <button
                    type="button"
                    onClick={() => setEditTab('write')}
                    className={`h-8 px-3.5 text-xs font-bold inline-flex items-center gap-1.5 ${
                      editTab === 'write'
                        ? 'bg-neutral-950 text-white'
                        : 'bg-white text-neutral-700 hover:bg-neutral-100'
                    }`}
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    Write
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditTab('preview')}
                    className={`h-8 px-3.5 text-xs font-bold inline-flex items-center gap-1.5 ${
                      editTab === 'preview'
                        ? 'bg-neutral-950 text-white'
                        : 'bg-white text-neutral-700 hover:bg-neutral-100'
                    }`}
                  >
                    <Eye className="w-3.5 h-3.5" />
                    Preview
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <span className="text-[11px] text-neutral-500 tabular-nums hidden sm:inline">
                    {draft.length.toLocaleString()} chars
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setEditMode(false);
                      setSaveFeedback('');
                    }}
                    disabled={saving}
                    className="h-8 px-3 border border-neutral-300 text-xs font-bold hover:border-neutral-950 disabled:opacity-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleSaveHandbook()}
                    disabled={saving}
                    className="h-8 px-4 bg-[#018849] hover:bg-[#006d3a] disabled:opacity-60 text-white text-xs font-extrabold uppercase tracking-[0.04em] inline-flex items-center gap-1.5"
                  >
                    <Save className="w-3.5 h-3.5" />
                    {saving ? 'Saving...' : 'Save Changes'}
                  </button>
                </div>
              </div>

              {saveFeedback && (
                <div className="px-5 py-2 text-xs font-semibold border-b border-neutral-200 bg-rose-50 text-rose-700">
                  {saveFeedback}
                </div>
              )}

              {editTab === 'write' ? (
                <textarea
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  rows={28}
                  spellCheck
                  className="w-full p-5 sm:p-6 font-mono text-xs sm:text-[13px] leading-relaxed text-neutral-900 focus:outline-none resize-y min-h-[60vh]"
                  placeholder="Write your team handbook here using simple headings (## Section), lists (- item), and bold text (**bold**)..."
                />
              ) : (
                <article className="p-6 sm:p-10">
                  {previewSections
                    .filter((s) => !/table of contents/i.test(s.title))
                    .map((sec) => (
                      <div key={sec.id}>{renderMarkdownBlocks(sec.lines, `preview-${sec.id}`)}</div>
                    ))}
                </article>
              )}
            </div>
          ) : (
            <article className="bg-white border border-neutral-200 p-6 sm:p-10 print:border-0 print:p-0">
              {saveFeedback && (
                <div className="mb-5 px-4 py-2.5 bg-emerald-50 border border-emerald-200 text-[#018849] text-xs font-bold">
                  {saveFeedback}
                </div>
              )}
              {query.trim() && (
                <div className="mb-6 pb-3 border-b border-neutral-200 flex items-center justify-between text-xs">
                  <span className="text-neutral-600">
                    Showing <strong className="text-neutral-950">{visibleSections.length}</strong>{' '}
                    matching section{visibleSections.length === 1 ? '' : 's'} for &ldquo;{query.trim()}&rdquo;
                  </span>
                  <button
                    type="button"
                    onClick={() => setQuery('')}
                    className="font-bold text-[#018849] hover:underline"
                  >
                    Clear search
                  </button>
                </div>
              )}

              {visibleSections.length === 0 ? (
                <p className="text-sm text-neutral-500 py-8 text-center">
                  No sections match &ldquo;{query.trim()}&rdquo;.
                </p>
              ) : (
                visibleSections.map((sec) => (
                  <div key={sec.id}>{renderMarkdownBlocks(sec.lines, sec.id)}</div>
                ))
              )}
            </article>
          )}
        </main>
      </div>
    </div>
  );
}
