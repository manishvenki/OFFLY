import React, { useCallback, useEffect, useRef, useState } from 'react';
import { EditorContent, useEditor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import TextAlign from '@tiptap/extension-text-align';
import { TextStyle } from '@tiptap/extension-text-style';
import Color from '@tiptap/extension-color';
import Highlight from '@tiptap/extension-highlight';
import FontFamily from '@tiptap/extension-font-family';
import Image from '@tiptap/extension-image';
import { Table, TableCell, TableHeader, TableRow } from '@tiptap/extension-table';
import { CharacterCount, Placeholder } from '@tiptap/extensions';
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  Bold,
  Download,
  FileUp,
  Heading1,
  Heading2,
  Heading3,
  Highlighter,
  Image as ImageIcon,
  Italic,
  Link2,
  List,
  ListOrdered,
  Minus,
  Printer,
  Redo2,
  Save,
  Search,
  Strikethrough,
  Table as TableIcon,
  Underline as UnderlineIcon,
  Undo2,
  X,
} from 'lucide-react';
import { backend } from '@/lib/backend';
import { exportHtmlToDocxBytes, importDocxBytesToHtml } from '@/lib/docxCodec';
import { base64ToBytes, baseName, countWords, triggerDownload } from '@/lib/utils';
import { useOffly } from '@/store/useOfflyStore';
import type { DocumentTab } from '@/types/offly';

interface WordStudioProps {
  tab: DocumentTab;
  isActive: boolean;
}

export function WordStudio({ tab, isActive }: WordStudioProps) {
  const {
    settings,
    updateTabState,
    refreshRecovery,
    refreshWorkspaceFiles,
    showError,
    toast,
    saveTriggerCounter,
  } = useOffly();

  const [loading, setLoading] = useState(true);
  const [findOpen, setFindOpen] = useState(false);
  const [findTerm, setFindTerm] = useState('');
  const [replaceTerm, setReplaceTerm] = useState('');
  const [fontSize, setFontSize] = useState('14');
  const [pageZoom, setPageZoom] = useState(100);
  const [showHeaderFooter, setShowHeaderFooter] = useState(true);

  const hashRef = useRef<string | null>(null);
  const dirtyRef = useRef(false);
  const autosaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastSavedTrigger = useRef(saveTriggerCounter);
  const importInputRef = useRef<HTMLInputElement>(null);

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: { levels: [1, 2, 3] },
        link: { openOnClick: false },
      }),
      TextAlign.configure({ types: ['heading', 'paragraph'] }),
      TextStyle,
      Color,
      Highlight.configure({ multicolor: true }),
      FontFamily,
      Image.configure({ allowBase64: true }),
      Table.configure({ resizable: true }),
      TableRow,
      TableHeader,
      TableCell,
      CharacterCount,
      Placeholder.configure({ placeholder: 'Start writing in OFFLY Word Studio…' }),
    ],
    editorProps: {
      attributes: {
        class: 'offly-prose min-h-[780px] focus:outline-none',
      },
    },
    onUpdate: ({ editor: ed }) => {
      if (loading) return;
      dirtyRef.current = true;
      const html = ed.getHTML();
      const words = countWords(html);
      updateTabState(tab.id, {
        dirty: true,
        saveStatus: 'editing',
        meta: { ...tab.meta, wordCount: words, charCount: html.length },
      });
      void backend.saveRecoveryCheckpoint(tab.relativePath, 'word', html, hashRef.current);

      if (settings.autoSaveEnabled) {
        if (autosaveTimer.current) clearTimeout(autosaveTimer.current);
        autosaveTimer.current = setTimeout(() => {
          void saveDocument(html);
        }, settings.autoSaveIntervalMs);
      }
    },
  });

  const saveDocument = useCallback(
    async (explicitHtml?: string) => {
      if (!editor) return;
      const html = explicitHtml ?? editor.getHTML();
      updateTabState(tab.id, { saveStatus: 'saving' });
      try {
        const res = await backend.writeTextFileAtomic(
          tab.relativePath,
          html,
          hashRef.current,
        );
        hashRef.current = res.contentHash;
        dirtyRef.current = false;
        updateTabState(tab.id, {
          dirty: false,
          saveStatus: 'saved',
          contentHash: res.contentHash,
          meta: { ...tab.meta, wordCount: countWords(html) },
        });
        await refreshRecovery();
      } catch (err) {
        const payload = (err as { code?: string })?.code;
        updateTabState(tab.id, {
          saveStatus: payload === 'EXTERNAL_CONFLICT' ? 'conflict' : 'failed',
        });
        showError(err);
      }
    },
    [editor, refreshRecovery, showError, tab.id, tab.meta, tab.relativePath, updateTabState],
  );

  // Load document on mount
  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      try {
        const isDocx = tab.relativePath.toLowerCase().endsWith('.docx');
        let htmlContent = '<p></p>';
        if (isDocx) {
          const bin = await backend.readBinaryFile(tab.relativePath);
          hashRef.current = bin.contentHash;
          const imported = await importDocxBytesToHtml(base64ToBytes(bin.content));
          htmlContent = imported.html;
          if (imported.warnings.length > 0) {
            toast('DOCX imported', `${imported.warnings.length} formatting note(s).`, 'warning');
          }
        } else {
          const file = await backend.readTextFile(tab.relativePath);
          hashRef.current = file.contentHash;
          htmlContent = tab.relativePath.toLowerCase().endsWith('.txt')
            ? `<p>${escapeHtml(file.content).replace(/\n/g, '<br/>')}</p>`
            : file.content || '<p></p>';
        }
        if (!cancelled && editor) {
          editor.commands.setContent(htmlContent, { emitUpdate: false });
          dirtyRef.current = false;
          updateTabState(tab.id, {
            dirty: false,
            saveStatus: 'saved',
            contentHash: hashRef.current,
            meta: { wordCount: countWords(htmlContent), charCount: htmlContent.length },
          });
        }
      } catch (err) {
        if (!cancelled) {
          updateTabState(tab.id, { saveStatus: 'failed' });
          showError(err);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
      if (autosaveTimer.current) clearTimeout(autosaveTimer.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab.relativePath, editor]);

  // Manual save via Ctrl+S
  useEffect(() => {
    if (isActive && saveTriggerCounter !== lastSavedTrigger.current) {
      lastSavedTrigger.current = saveTriggerCounter;
      void saveDocument();
    }
  }, [isActive, saveDocument, saveTriggerCounter]);

  const handleFindReplace = (replaceAll: boolean) => {
    if (!editor || !findTerm) return;
    const html = editor.getHTML();
    if (!html.toLowerCase().includes(findTerm.toLowerCase())) {
      toast('Not found', `"${findTerm}" does not appear in this document.`, 'warning');
      return;
    }
    const escaped = findTerm.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(escaped, replaceAll ? 'gi' : 'i');
    const next = html.replace(regex, replaceTerm);
    editor.commands.setContent(next, { emitUpdate: true });
    toast(replaceAll ? 'Replaced all' : 'Replaced', `Updated "${findTerm}".`, 'success');
  };

  const handleExportDocx = async () => {
    if (!editor) return;
    try {
      const title = baseName(tab.relativePath).replace(/\.[^.]+$/, '');
      const bytes = await exportHtmlToDocxBytes(editor.getHTML(), title);
      triggerDownload(
        new Blob([bytes.slice()], {
          type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        }),
        `${title}.docx`,
      );
      toast('DOCX exported', `${title}.docx saved.`, 'success');
    } catch (err) {
      showError(err);
    }
  };

  const handleExportHtml = () => {
    if (!editor) return;
    const title = baseName(tab.relativePath).replace(/\.[^.]+$/, '');
    const full = `<!doctype html><html><head><meta charset="utf-8"><title>${escapeHtml(title)}</title></head><body>${editor.getHTML()}</body></html>`;
    triggerDownload(new Blob([full], { type: 'text/html' }), `${title}.html`);
    toast('HTML exported', `${title}.html saved.`, 'success');
  };

  const handleImportDocx = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !editor) return;
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const { html, warnings } = await importDocxBytesToHtml(bytes);
      editor.commands.setContent(html, { emitUpdate: true });
      await refreshWorkspaceFiles();
      toast(
        'DOCX imported',
        warnings.length > 0 ? `${file.name} (${warnings.length} note(s))` : file.name,
        'success',
      );
    } catch (err) {
      showError(err);
    } finally {
      e.target.value = '';
    }
  };

  const handleInsertLink = () => {
    if (!editor) return;
    const prev = editor.getAttributes('link').href as string | undefined;
    const url = window.prompt('Enter hyperlink URL:', prev ?? 'https://');
    if (url === null) return;
    if (url === '') {
      editor.chain().focus().unsetLink().run();
      return;
    }
    editor.chain().focus().setLink({ href: url }).run();
  };

  const handleInsertImage = () => {
    if (!editor) return;
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.onchange = () => {
      const file = input.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          editor.chain().focus().setImage({ src: reader.result }).run();
        }
      };
      reader.readAsDataURL(file);
    };
    input.click();
  };

  const wordCount = editor ? countWords(editor.getHTML()) : 0;

  return (
    <div className={`flex h-full flex-col bg-bg-primary ${isActive ? '' : 'hidden'}`}>
      {/* Word Studio Formatting Toolbar */}
      <div className="flex flex-wrap items-center gap-0.5 border-b border-border bg-bg-secondary px-2 py-1.5">
        <TBtn
          title="Save (Ctrl+S)"
          onClick={() => void saveDocument()}
        >
          <Save className="h-3.5 w-3.5" />
        </TBtn>
        <TBtn title="Undo" onClick={() => editor?.chain().focus().undo().run()}>
          <Undo2 className="h-3.5 w-3.5" />
        </TBtn>
        <TBtn title="Redo" onClick={() => editor?.chain().focus().redo().run()}>
          <Redo2 className="h-3.5 w-3.5" />
        </TBtn>

        <Sep />

        <select
          aria-label="Font family"
          onChange={(e) => editor?.chain().focus().setFontFamily(e.target.value).run()}
          className="h-6 rounded border border-border bg-bg-primary px-1 text-[10px] text-text-primary outline-none"
          defaultValue="Segoe UI"
        >
          <option value="Segoe UI">Sans</option>
          <option value="Georgia">Serif</option>
          <option value="Inter">Inter</option>
          <option value="Consolas">Mono</option>
        </select>

        <select
          aria-label="Font size"
          value={fontSize}
          onChange={(e) => setFontSize(e.target.value)}
          className="h-6 rounded border border-border bg-bg-primary px-1 text-[10px] text-text-primary outline-none"
        >
          {['12', '13', '14', '15', '16', '18'].map((sz) => (
            <option key={sz} value={sz}>
              {sz}px
            </option>
          ))}
        </select>

        <Sep />

        <TBtn
          active={editor?.isActive('heading', { level: 1 })}
          title="Heading 1"
          onClick={() => editor?.chain().focus().toggleHeading({ level: 1 }).run()}
        >
          <Heading1 className="h-3.5 w-3.5" />
        </TBtn>
        <TBtn
          active={editor?.isActive('heading', { level: 2 })}
          title="Heading 2"
          onClick={() => editor?.chain().focus().toggleHeading({ level: 2 }).run()}
        >
          <Heading2 className="h-3.5 w-3.5" />
        </TBtn>
        <TBtn
          active={editor?.isActive('heading', { level: 3 })}
          title="Heading 3"
          onClick={() => editor?.chain().focus().toggleHeading({ level: 3 }).run()}
        >
          <Heading3 className="h-3.5 w-3.5" />
        </TBtn>

        <Sep />

        <TBtn
          active={editor?.isActive('bold')}
          title="Bold (Ctrl+B)"
          onClick={() => editor?.chain().focus().toggleBold().run()}
        >
          <Bold className="h-3.5 w-3.5" />
        </TBtn>
        <TBtn
          active={editor?.isActive('italic')}
          title="Italic (Ctrl+I)"
          onClick={() => editor?.chain().focus().toggleItalic().run()}
        >
          <Italic className="h-3.5 w-3.5" />
        </TBtn>
        <TBtn
          active={editor?.isActive('underline')}
          title="Underline (Ctrl+U)"
          onClick={() => editor?.chain().focus().toggleUnderline().run()}
        >
          <UnderlineIcon className="h-3.5 w-3.5" />
        </TBtn>
        <TBtn
          active={editor?.isActive('strike')}
          title="Strikethrough"
          onClick={() => editor?.chain().focus().toggleStrike().run()}
        >
          <Strikethrough className="h-3.5 w-3.5" />
        </TBtn>
        <TBtn
          active={editor?.isActive('highlight')}
          title="Highlight"
          onClick={() => editor?.chain().focus().toggleHighlight({ color: '#e5e5e5' }).run()}
        >
          <Highlighter className="h-3.5 w-3.5" />
        </TBtn>
        <input
          type="color"
          title="Text color"
          aria-label="Text color"
          onChange={(e) => editor?.chain().focus().setColor(e.target.value).run()}
          className="h-6 w-6 cursor-pointer rounded border border-border bg-transparent p-0.5"
        />

        <Sep />

        <TBtn
          active={editor?.isActive({ textAlign: 'left' })}
          title="Align Left"
          onClick={() => editor?.chain().focus().setTextAlign('left').run()}
        >
          <AlignLeft className="h-3.5 w-3.5" />
        </TBtn>
        <TBtn
          active={editor?.isActive({ textAlign: 'center' })}
          title="Align Center"
          onClick={() => editor?.chain().focus().setTextAlign('center').run()}
        >
          <AlignCenter className="h-3.5 w-3.5" />
        </TBtn>
        <TBtn
          active={editor?.isActive({ textAlign: 'right' })}
          title="Align Right"
          onClick={() => editor?.chain().focus().setTextAlign('right').run()}
        >
          <AlignRight className="h-3.5 w-3.5" />
        </TBtn>
        <TBtn
          active={editor?.isActive({ textAlign: 'justify' })}
          title="Justify"
          onClick={() => editor?.chain().focus().setTextAlign('justify').run()}
        >
          <AlignJustify className="h-3.5 w-3.5" />
        </TBtn>

        <Sep />

        <TBtn
          active={editor?.isActive('bulletList')}
          title="Bullet List"
          onClick={() => editor?.chain().focus().toggleBulletList().run()}
        >
          <List className="h-3.5 w-3.5" />
        </TBtn>
        <TBtn
          active={editor?.isActive('orderedList')}
          title="Numbered List"
          onClick={() => editor?.chain().focus().toggleOrderedList().run()}
        >
          <ListOrdered className="h-3.5 w-3.5" />
        </TBtn>
        <TBtn
          title="Insert Table"
          onClick={() =>
            editor?.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()
          }
        >
          <TableIcon className="h-3.5 w-3.5" />
        </TBtn>
        <TBtn title="Insert Image" onClick={handleInsertImage}>
          <ImageIcon className="h-3.5 w-3.5" />
        </TBtn>
        <TBtn title="Insert Link" onClick={handleInsertLink}>
          <Link2 className="h-3.5 w-3.5" />
        </TBtn>
        <TBtn
          title="Insert Page Break"
          onClick={() => editor?.chain().focus().setHorizontalRule().run()}
        >
          <Minus className="h-3.5 w-3.5" />
        </TBtn>

        <div className="flex-1" />

        <TBtn active={findOpen} title="Find & Replace" onClick={() => setFindOpen((o) => !o)}>
          <Search className="h-3.5 w-3.5" />
        </TBtn>
        <input
          ref={importInputRef}
          type="file"
          accept=".docx"
          className="hidden"
          onChange={(e) => void handleImportDocx(e)}
        />
        <button
          type="button"
          onClick={() => importInputRef.current?.click()}
          title="Import DOCX"
          className="inline-flex h-6 items-center gap-1 rounded border border-border px-1.5 text-[10px] text-text-secondary hover:bg-bg-elevated hover:text-text-primary"
        >
          <FileUp className="h-3 w-3" />
          Import
        </button>
        <button
          type="button"
          onClick={() => void handleExportDocx()}
          title="Export DOCX"
          className="inline-flex h-6 items-center gap-1 rounded border border-border px-1.5 text-[10px] text-text-primary hover:bg-bg-elevated"
        >
          <Download className="h-3 w-3" />
          DOCX
        </button>
        <button
          type="button"
          onClick={handleExportHtml}
          title="Export HTML"
          className="inline-flex h-6 items-center gap-1 rounded border border-border px-1.5 text-[10px] text-text-secondary hover:bg-bg-elevated hover:text-text-primary"
        >
          HTML
        </button>
        <TBtn title="Print / Export PDF" onClick={() => window.print()}>
          <Printer className="h-3.5 w-3.5" />
        </TBtn>
      </div>

      {/* Find & Replace Bar */}
      {findOpen && (
        <div className="flex flex-wrap items-center gap-2 border-b border-border bg-bg-card px-4 py-2 text-xs">
          <input
            type="text"
            value={findTerm}
            onChange={(e) => setFindTerm(e.target.value)}
            placeholder="Find text..."
            className="w-44 rounded border border-border bg-bg-primary px-2 py-1 text-xs text-text-primary outline-none focus:border-text-primary"
          />
          <input
            type="text"
            value={replaceTerm}
            onChange={(e) => setReplaceTerm(e.target.value)}
            placeholder="Replace with..."
            className="w-44 rounded border border-border bg-bg-primary px-2 py-1 text-xs text-text-primary outline-none focus:border-text-primary"
          />
          <button
            type="button"
            onClick={() => handleFindReplace(false)}
            className="rounded border border-border px-2.5 py-1 text-[11px] text-text-primary hover:bg-bg-elevated"
          >
            Replace
          </button>
          <button
            type="button"
            onClick={() => handleFindReplace(true)}
            className="rounded bg-accent px-2.5 py-1 text-[11px] font-medium text-accent-fg hover:opacity-90"
          >
            Replace All
          </button>
          <button
            type="button"
            onClick={() => setFindOpen(false)}
            className="ml-auto text-text-muted hover:text-text-primary"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* A4 Page Canvas */}
      <div className="flex-1 overflow-auto bg-bg-primary px-4 py-8">
        {loading ? (
          <div className="mx-auto w-[794px] max-w-full rounded border border-border bg-bg-card p-12">
            <div className="h-7 w-1/3 animate-pulse rounded bg-bg-elevated" />
            <div className="mt-6 h-4 w-full animate-pulse rounded bg-bg-elevated" />
            <div className="mt-3 h-4 w-5/6 animate-pulse rounded bg-bg-elevated" />
            <div className="mt-3 h-4 w-4/6 animate-pulse rounded bg-bg-elevated" />
          </div>
        ) : (
          <div
            className="offly-print-area mx-auto flex min-h-[1040px] w-[794px] max-w-full flex-col rounded-sm border border-border bg-white shadow-xl"
            style={{
              transform: pageZoom === 100 ? undefined : `scale(${pageZoom / 100})`,
              transformOrigin: 'top center',
              fontSize: `${fontSize}px`,
            }}
          >
            {showHeaderFooter && (
              <div className="flex items-center justify-between border-b border-neutral-200 px-16 py-4 text-[10px] text-neutral-400 select-none">
                <span>{baseName(tab.relativePath).replace(/\.[^.]+$/, '')}</span>
                <span>OFFLY</span>
              </div>
            )}
            <div className="flex-1 px-16 py-12">
              <EditorContent editor={editor} />
            </div>
            {showHeaderFooter && (
              <div className="flex items-center justify-between border-t border-neutral-200 px-16 py-4 text-[10px] text-neutral-400 select-none">
                <span>{wordCount} words</span>
                <span>Page 1 · A4</span>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Bottom local toolbar strip */}
      <div className="flex h-7 shrink-0 items-center justify-between border-t border-border bg-bg-secondary px-4 text-[11px] text-text-muted">
        <div className="flex items-center gap-3">
          <span>{wordCount} words</span>
          <label className="flex items-center gap-1.5">
            <input
              type="checkbox"
              checked={showHeaderFooter}
              onChange={(e) => setShowHeaderFooter(e.target.checked)}
              className="accent-white"
            />
            Headers &amp; Footers
          </label>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setPageZoom((z) => Math.max(70, z - 10))}
            className="hover:text-text-primary"
          >
            -
          </button>
          <span className="font-mono text-[10px]">{pageZoom}%</span>
          <button
            type="button"
            onClick={() => setPageZoom((z) => Math.min(140, z + 10))}
            className="hover:text-text-primary"
          >
            +
          </button>
        </div>
      </div>
    </div>
  );
}

function TBtn({
  active,
  title,
  onClick,
  children,
}: {
  active?: boolean;
  title: string;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      onClick={onClick}
      className={`flex h-6 w-6 items-center justify-center rounded transition ${
        active
          ? 'bg-accent text-accent-fg'
          : 'text-text-secondary hover:bg-bg-elevated hover:text-text-primary'
      }`}
    >
      {children}
    </button>
  );
}

function Sep() {
  return <span className="mx-0.5 h-3.5 w-px bg-border" />;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}
