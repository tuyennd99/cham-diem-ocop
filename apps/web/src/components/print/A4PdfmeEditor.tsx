import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { Font, Schema, Template } from '@pdfme/common';
import type { Designer } from '@pdfme/ui';
import { Plus, Printer } from 'lucide-react';
import { ColumnResizeHandle, useResizableColumns } from '@/components/resizable-columns';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import type { AdminProductSearch } from '../../lib/admin-search';
import { errorText } from '../../lib/api-error';
import {
  assertPdfmeTextFits,
  printedSchemaText,
  REGISTRATION_FONT_NAMES,
  validateA4PdfmeLayout,
} from '../../lib/pdfme-a4';
import { buildPdfmePrintHtml } from '../../lib/pdfme-print-html';
import {
  getAttachmentCacheGeneration,
  isAttachmentSessionCurrent,
} from '../../lib/private-attachment-cache';
import { getSessionScope } from '../../lib/session-contract';
import { usePrintFonts } from '../../queries/print-fonts';
import { sessionStore, useSession } from '../../stores/session-store';
import { PrintPageToolbar } from './PrintPageToolbar';

type Field = Schema & {
  fontName?: string;
  fontSize?: number;
  lineHeight?: number;
  alignment?: string;
};

const clone = <T,>(value: T): T => structuredClone(value);
const A4_WORKSPACE_STORAGE_KEY = 'ocop.registration-pdfme.workspace-widths.v1';
const A4_WORKSPACE_COLUMNS = {
  left: { defaultWidth: 236, minWidth: 180, maxWidth: 360 },
  right: { defaultWidth: 280, minWidth: 240, maxWidth: 440 },
};
const A4_WORKSPACE_LABELS = {
  left: 'Kéo để chỉnh độ rộng cột trang và tùy chọn (nhấp đúp để đặt lại)',
  right: 'Kéo để chỉnh độ rộng cột cài đặt bố cục (nhấp đúp để đặt lại)',
};
const labels = {
  cancel: 'Hủy',
  close: 'Đóng',
  set: 'Đặt',
  clear: 'Xóa',
  field: 'Khối',
  fieldName: 'Tên khối',
  align: 'Căn chỉnh',
  width: 'Rộng',
  height: 'Cao',
  rotate: 'Xoay',
  edit: 'Chỉnh',
  required: 'Bắt buộc',
  editable: 'Cho sửa nội dung',
  fieldsList: 'Danh sách khối',
  editField: 'Trình bày khối',
  type: 'Loại',
  addPageAfter: 'Thêm trang phía sau',
  removePage: 'Xóa trang',
  removePageConfirm: 'Xóa trang đang chọn khỏi bản in này?',
  zoomIn: 'Phóng to',
  zoomOut: 'Thu nhỏ',
  fitWidth: 'Vừa chiều rộng',
  fitHeight: 'Vừa chiều cao',
};

export interface A4LayoutTransformHelpers {
  designer: Designer;
  baseline: Template;
  current: Template;
  applySyncedTemplates: (nextCurrent: Template, nextBaseline: Template) => void;
}

export interface A4PdfmeEditorProps {
  templateKey: string;
  buildTemplate: (font: Font, ownerGeneration: number) => Promise<Template | null>;
  rebuildKey?: string;
  mergeOnRebuild?: (current: Template, nextBaseline: Template) => Template;
  validateLayout?: (candidate: unknown, baseline: Template) => Template;
  onCanvasChange?: (candidate: Template, previous: Template) => Template;
  onUpdateField?: (next: Template, field: Schema, key: string, value: string | number) => boolean;
  onMoveFieldToPage?: (
    next: Template,
    selected: string,
    fromPage: number,
    toPage: number,
  ) => boolean;
  describeField?: (field: Schema) => { optionLabel?: string; lockedText?: string };
  backTo: string;
  backSearch?: AdminProductSearch;
  backLabel?: string;
  title: string;
  canvasAriaLabel: string;
  exportFilename: string;
  toolbarChildren?: ReactNode;
  warningBanner?: string;
  renderExtraOptions?: (ctx: {
    busy: boolean;
    ready: boolean;
    getHelpers: () => A4LayoutTransformHelpers | null;
  }) => ReactNode;
}

export function A4PdfmeEditor({
  templateKey,
  buildTemplate,
  rebuildKey = '',
  mergeOnRebuild,
  validateLayout = validateA4PdfmeLayout,
  onCanvasChange,
  onUpdateField,
  onMoveFieldToPage,
  describeField,
  backTo,
  backSearch,
  backLabel = 'Quay lại hồ sơ',
  title,
  canvasAriaLabel,
  exportFilename,
  toolbarChildren,
  warningBanner,
  renderExtraOptions,
}: A4PdfmeEditorProps) {
  const session = useSession();
  const dataScope = useRef(getSessionScope(sessionStore.getState().session));
  const fonts = usePrintFonts(Boolean(session));
  const workspaceRef = useRef<HTMLDivElement | null>(null);
  const { containerStyle, ghostRef, getHandleProps } = useResizableColumns({
    storageKey: A4_WORKSPACE_STORAGE_KEY,
    containerRef: workspaceRef,
    columns: A4_WORKSPACE_COLUMNS,
    centerMinWidth: 320,
    handleSize: 8,
    labels: A4_WORKSPACE_LABELS,
  });
  const canvas = useRef<HTMLDivElement>(null);
  const designer = useRef<Designer | null>(null);
  const baseline = useRef<Template | null>(null);
  const current = useRef<Template | null>(null);
  const generation = useRef(0);
  const busyRef = useRef(false);
  const syncingRef = useRef(false);
  const selectedRef = useRef('');
  const pageRef = useRef(0);
  const pdfUrl = useRef('');
  const buildTemplateRef = useRef(buildTemplate);
  const mergeOnRebuildRef = useRef(mergeOnRebuild);
  const validateLayoutRef = useRef(validateLayout);
  const onCanvasChangeRef = useRef(onCanvasChange);
  buildTemplateRef.current = buildTemplate;
  mergeOnRebuildRef.current = mergeOnRebuild;
  validateLayoutRef.current = validateLayout;
  onCanvasChangeRef.current = onCanvasChange;

  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [notice, setNotice] = useState('');
  const [busyAction, setBusyAction] = useState<'download' | 'print' | null>(null);
  const busy = busyAction !== null;
  const [download, setDownload] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [retrying, setRetrying] = useState(false);
  const [revision, setRevision] = useState(0);
  const [selected, setSelected] = useState('');
  const [page, setPage] = useState(0);
  const [confirmReset, setConfirmReset] = useState(false);

  function clearDownload() {
    if (pdfUrl.current) URL.revokeObjectURL(pdfUrl.current);
    pdfUrl.current = '';
    setDownload('');
  }

  function select(name: string, index = pageRef.current) {
    selectedRef.current = name;
    pageRef.current = index;
    setSelected(name);
    setPage(index);
  }

  useEffect(() => {
    const scope = getSessionScope(sessionStore.getState().session);
    return sessionStore.subscribe((state) => {
      if (getSessionScope(state.session) === scope) return;
      designer.current?.destroy();
      designer.current = null;
      baseline.current = null;
      current.current = null;
      canvas.current?.replaceChildren();
      clearDownload();
      setStatus('error');
      setRetrying(false);
      setNotice('Phiên làm việc đã thay đổi. Hãy mở lại phiếu từ hồ sơ.');
    });
  }, []);

  useEffect(() => {
    let active = true;
    const faces: FontFace[] = [];
    const ownerGeneration = getAttachmentCacheGeneration();
    generation.current = ownerGeneration;
    const alive = () => active && isAttachmentSessionCurrent(ownerGeneration);
    if (getSessionScope(session) !== dataScope.current) {
      setStatus('error');
      setRetrying(false);
      setNotice('Phiên làm việc đã thay đổi. Hãy mở lại phiếu từ hồ sơ.');
      return () => {
        active = false;
      };
    }
    if (!fonts.data || !session) {
      setStatus(fonts.isError ? 'error' : 'loading');
      if (fonts.isError) setRetrying(false);
      return () => {
        active = false;
      };
    }
    const font: Font = fonts.data;
    setStatus('loading');
    setNotice('');
    clearDownload();
    select('', 0);

    void (async () => {
      for (const [name, config] of Object.entries(font)) {
        if (!(config.data instanceof Uint8Array))
          throw new Error('Dữ liệu phông chữ in không hợp lệ.');
        const face = await new FontFace(name, new Uint8Array(config.data).buffer).load();
        if (!alive()) return;
        document.fonts.add(face);
        faces.push(face);
      }
      const [{ Designer: PdfDesigner }, plugins] = await Promise.all([
        import('@pdfme/ui'),
        import('@pdfme/schemas'),
      ]);
      const prepared = await buildTemplateRef.current(font, ownerGeneration);
      if (!alive() || !prepared || !canvas.current) return;
      baseline.current = prepared;
      current.current = clone(prepared);
      const lockedImage: typeof plugins.image = {
        ...plugins.image,
        ui: (props) =>
          plugins.image.ui({ ...props, mode: props.mode === 'designer' ? 'viewer' : props.mode }),
      };
      const lockedSvg: typeof plugins.svg = {
        ...plugins.svg,
        ui: (props) =>
          plugins.svg.ui({ ...props, mode: props.mode === 'designer' ? 'viewer' : props.mode }),
      };
      const instance = new PdfDesigner({
        domContainer: canvas.current,
        template: clone(prepared),
        plugins: {
          text: plugins.text,
          image: lockedImage,
          svg: lockedSvg,
          line: plugins.line,
          rectangle: plugins.rectangle,
        },
        options: {
          font,
          lang: 'en',
          labels,
          sidebarOpen: false,
          zoomLevel: 0.85,
          maxZoom: 200,
          theme: { token: { colorPrimary: '#145c49', borderRadius: 4 } },
        },
      });
      if (!alive()) {
        instance.destroy();
        return;
      }
      designer.current = instance;
      instance.onChangeTemplate((candidate) => {
        if (!alive() || !baseline.current || !current.current || designer.current !== instance)
          return;
        try {
          if (busyRef.current || syncingRef.current) {
            if (!syncingRef.current)
              instance.updateTemplate(clone(current.current), { page: pageRef.current });
            return;
          }
          const adjusted = onCanvasChangeRef.current
            ? onCanvasChangeRef.current(candidate, current.current)
            : candidate;
          const validated = validateLayoutRef.current(adjusted, baseline.current);
          current.current = validated;
          if (adjusted !== candidate) {
            syncingRef.current = true;
            try {
              instance.updateTemplate(clone(validated), { page: pageRef.current });
            } finally {
              syncingRef.current = false;
            }
          }
          clearDownload();
          setRevision((value) => value + 1);
          setNotice('');
        } catch (error) {
          instance.updateTemplate(clone(current.current), { page: pageRef.current });
          setNotice(`Đã giữ bản hợp lệ. ${errorText(error)}`);
        }
      });
      instance.onChangeSelection((selection) => {
        if (!alive()) return;
        const name =
          selection.schemas[0]?.name ??
          (current.current?.schemas[selection.pageIndex]?.some(
            (item) => item.name === selectedRef.current,
          )
            ? selectedRef.current
            : '');
        select(name, selection.pageIndex);
      });
      instance.onPageChange(({ currentPage }) => {
        if (alive() && pageRef.current !== currentPage) select('', currentPage);
      });
      setRevision((value) => value + 1);
      setStatus('ready');
      setRetrying(false);
    })().catch((error: unknown) => {
      if (alive()) {
        setNotice(errorText(error));
        setStatus('error');
        setRetrying(false);
      }
    });

    return () => {
      active = false;
      designer.current?.destroy();
      designer.current = null;
      canvas.current?.replaceChildren();
      faces.forEach((face) => document.fonts.delete(face));
      current.current = null;
      baseline.current = null;
      if (pdfUrl.current) URL.revokeObjectURL(pdfUrl.current);
      pdfUrl.current = '';
    };
  }, [templateKey, fonts.data, fonts.isError, attempt, session?.user.id]);

  useEffect(() => {
    if (!rebuildKey || !designer.current || !current.current || !fonts.data || !session) return;
    let active = true;
    const ownerGeneration = generation.current;
    const activeDesigner = designer.current;
    const font = fonts.data;
    const alive = () =>
      active && designer.current === activeDesigner && isAttachmentSessionCurrent(ownerGeneration);

    void (async () => {
      setStatus('loading');
      const prepared = await buildTemplateRef.current(font, ownerGeneration);
      if (!alive() || !prepared || !current.current) return;
      const merged = mergeOnRebuildRef.current
        ? mergeOnRebuildRef.current(current.current, prepared)
        : clone(prepared);
      baseline.current = prepared;
      current.current = merged;
      clearDownload();
      const targetPage = Math.min(pageRef.current, merged.schemas.length - 1);
      const stillVisible = merged.schemas[targetPage]?.some(
        (item) => item.name === selectedRef.current,
      );
      syncingRef.current = true;
      try {
        activeDesigner.updateTemplate(clone(merged), { page: targetPage });
      } finally {
        syncingRef.current = false;
      }
      await new Promise((resolve) => requestAnimationFrame(resolve));
      if (!alive()) return;
      select(stillVisible ? selectedRef.current : '', targetPage);
      setRevision((value) => value + 1);
      setNotice('');
      setStatus('ready');
    })().catch((error: unknown) => {
      if (alive()) {
        setNotice(errorText(error));
        setStatus('ready');
      }
    });

    return () => {
      active = false;
    };
  }, [rebuildKey]);

  function getHelpers(): A4LayoutTransformHelpers | null {
    if (!designer.current || !baseline.current || !current.current) return null;
    const activeDesigner = designer.current;
    return {
      designer: activeDesigner,
      baseline: baseline.current,
      current: current.current,
      applySyncedTemplates(nextCurrent: Template, nextBaseline: Template) {
        baseline.current = nextBaseline;
        current.current = nextCurrent;
        clearDownload();
        const targetPage = Math.min(pageRef.current, nextCurrent.schemas.length - 1);
        const stillVisible = nextCurrent.schemas[targetPage]?.some(
          (item) => item.name === selectedRef.current,
        );
        syncingRef.current = true;
        try {
          activeDesigner.updateTemplate(clone(nextCurrent), { page: targetPage });
        } finally {
          syncingRef.current = false;
        }
        select(stillVisible ? selectedRef.current : '', targetPage);
        setRevision((value) => value + 1);
        setNotice('');
      },
    };
  }

  function apply(next: Template, name = selectedRef.current, index = pageRef.current) {
    try {
      if (!baseline.current || !isAttachmentSessionCurrent(generation.current)) return;
      const safe = validateLayoutRef.current(next, baseline.current);
      current.current = safe;
      clearDownload();
      syncingRef.current = true;
      try {
        designer.current?.updateTemplate(clone(safe), { page: index });
      } finally {
        syncingRef.current = false;
      }
      select(name, index);
      setRevision((value) => value + 1);
      setNotice('');
      if (name)
        requestAnimationFrame(() =>
          designer.current?.selectSchemas({ name, pageIndex: index }, { scroll: true }),
        );
    } catch (error) {
      setNotice(errorText(error));
      setRevision((value) => value + 1);
    }
  }

  function update(key: string, value: string | number) {
    if (!current.current) return;
    const next = clone(current.current);
    const field = next.schemas.flat().find((item) => item.name === selectedRef.current) as
      Field | undefined;
    if (!field) return;
    if ((key === 'x' || key === 'y' ? field.position[key] : field[key as keyof Field]) === value)
      return;
    const handled = onUpdateField?.(next, field, key, value) ?? false;
    if (!handled) {
      if (key === 'x' || key === 'y') {
        field.position[key] = Number(value);
      } else {
        Object.assign(field, { [key]: value });
      }
    }
    apply(next);
  }

  function printTemplateHtml(html: string, suggestedName: string) {
    const iframe = window.document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '1px';
    iframe.style.height = '1px';
    iframe.style.border = '0';
    iframe.style.opacity = '0';
    iframe.style.pointerEvents = 'none';
    iframe.setAttribute('aria-hidden', 'true');
    const previousTitle = window.document.title;
    let cleaned = false;
    const cleanup = () => {
      if (cleaned) return;
      cleaned = true;
      window.document.title = previousTitle;
      iframe.remove();
    };
    iframe.onload = () => {
      const frameWin = iframe.contentWindow;
      if (!frameWin) {
        cleanup();
        return;
      }
      frameWin.addEventListener('afterprint', cleanup, { once: true });
      void (async () => {
        try {
          await (frameWin.document.fonts?.ready ?? Promise.resolve()).catch(() => undefined);
          await new Promise((resolve) => window.setTimeout(resolve, 100));
          if (cleaned) return;
          window.document.title = suggestedName;
          frameWin.focus();
          frameWin.print();
        } catch {
          cleanup();
        }
      })();
      window.setTimeout(cleanup, 60_000);
    };
    iframe.srcdoc = html;
    window.document.body.appendChild(iframe);
  }

  async function exportPdf(action: 'download' | 'print' = 'download') {
    if (!designer.current || !baseline.current || !fonts.data || busyRef.current) return;
    const ownerGeneration = generation.current;
    const exportingDesigner = designer.current;
    const exportingBaseline = baseline.current;
    if (!isAttachmentSessionCurrent(ownerGeneration)) return;
    busyRef.current = true;
    setBusyAction(action);
    setNotice('');
    try {
      const template = validateLayoutRef.current(designer.current.getTemplate(), baseline.current);
      await assertPdfmeTextFits(template, fonts.data);
      if (action === 'print') {
        if (
          !isAttachmentSessionCurrent(ownerGeneration) ||
          designer.current !== exportingDesigner ||
          baseline.current !== exportingBaseline
        )
          return;
        const suggestedName = exportFilename.replace(/\.pdf$/iu, '') || title;
        printTemplateHtml(buildPdfmePrintHtml(template, suggestedName, fonts.data), suggestedName);
        setNotice(`Đã mở hộp thoại in ${template.schemas.length} trang A4 từ bố cục đang xem.`);
        return;
      }
      const [{ generate }, plugins, { PDFDocument }] = await Promise.all([
        import('@pdfme/generator'),
        import('@pdfme/schemas'),
        import('@pdfme/pdf-lib'),
      ]);
      const bytes = await generate({
        template,
        inputs: [{}],
        options: { font: fonts.data },
        plugins: {
          text: plugins.text,
          line: plugins.line,
          rectangle: plugins.rectangle,
          image: plugins.image,
          svg: plugins.svg,
        },
      });
      const document = await PDFDocument.load(bytes);
      document.getPages().forEach((item) => item.setSize((210 * 72) / 25.4, (297 * 72) / 25.4));
      const output = await document.save();
      if (
        !isAttachmentSessionCurrent(ownerGeneration) ||
        designer.current !== exportingDesigner ||
        baseline.current !== exportingBaseline
      )
        return;
      const url = URL.createObjectURL(
        new Blob([new Uint8Array(output).buffer], { type: 'application/pdf' }),
      );
      clearDownload();
      pdfUrl.current = url;
      setDownload(url);
      const link = window.document.createElement('a');
      link.href = url;
      link.download = exportFilename;
      link.click();
      setNotice(`Đã xuất PDF ${template.schemas.length} trang A4 từ bố cục đang xem.`);
    } catch (error) {
      if (isAttachmentSessionCurrent(ownerGeneration)) setNotice(errorText(error));
    } finally {
      busyRef.current = false;
      setBusyAction(null);
    }
  }

  const template = current.current;
  const fields = template?.schemas[page] ?? [];
  const field = template?.schemas.flat().find((item) => item.name === selected) as
    Field | undefined;
  const isText = field?.type === 'text';
  const fontError = errorText(fonts.error);
  const ready = status === 'ready' && Boolean(session);
  const described = field ? describeField?.(field) : undefined;

  return (
    <div className='registration-pdfme-root' data-template-key={templateKey}>
      <PrintPageToolbar
        backTo={backTo}
        backSearch={backSearch}
        backLabel={backLabel}
        title={title}
        printAction={null}
      />
      <div
        ref={workspaceRef}
        className='registration-pdfme-workspace no-print'
        style={containerStyle}
      >
        <div className='registration-pdfme-rail'>
          <section className='registration-pdfme-export' aria-label='Mẫu biểu và xuất PDF A4'>
            {toolbarChildren && <div className='registration-pdfme-forms'>{toolbarChildren}</div>}
            <div className='registration-pdfme-export-bar'>
              <span
                role='status'
                data-print-readiness={ready && !busy ? 'ready' : busy ? 'loading' : status}
              >
                {ready
                  ? 'A4 · 210 × 297 mm · Times New Roman'
                  : status === 'error'
                    ? 'Chưa chuẩn bị được mẫu'
                    : 'Đang tải mẫu và phông chữ…'}
              </span>
              <Button
                type='button'
                className='registration-pdfme-rail-action'
                disabled={!ready || busy}
                onClick={() => void exportPdf('download')}
              >
                {busyAction === 'download' ? 'Đang tạo PDF…' : 'Xuất PDF (A4)'}
              </Button>
              <Button
                type='button'
                variant='secondary'
                className='registration-pdfme-rail-action'
                disabled={!ready || busy}
                onClick={() => void exportPdf('print')}
              >
                <Printer size={15} aria-hidden='true' />
                {busyAction === 'print' ? 'Đang chuẩn bị in…' : 'In PDF (A4)'}
              </Button>
              {(notice || fontError) && (
                <p role='status' className='registration-pdfme-notice'>
                  {notice || fontError}
                </p>
              )}
            </div>
          </section>
          <nav className='registration-pdfme-pages' aria-label='Chọn trang A4'>
            <div className='registration-pdfme-rail-head'>
              <h2>Trang A4</h2>
              {template && (
                <span className='registration-pdfme-count'>{template.schemas.length} trang</span>
              )}
            </div>
            <div className='registration-pdfme-page-list'>
              {template?.schemas.map((_, index) => (
                <Button
                  key={index}
                  variant={page === index ? 'default' : 'secondary'}
                  className='registration-pdfme-page-btn'
                  disabled={!ready || busy}
                  aria-current={page === index ? 'page' : undefined}
                  onClick={() => {
                    const first = template.schemas[index][0];
                    select(first?.name ?? '', index);
                    if (first)
                      designer.current?.selectSchemas(
                        { name: first.name, pageIndex: index },
                        { scroll: true },
                      );
                    else designer.current?.updateTemplate(clone(template), { page: index });
                  }}
                >
                  Trang {index + 1}
                </Button>
              ))}
            </div>
            <Button
              variant='secondary'
              className='registration-pdfme-rail-action registration-pdfme-add-page'
              disabled={!ready || busy}
              onClick={() => {
                if (current.current) {
                  const next = clone(current.current);
                  next.schemas.push([]);
                  apply(next, '', next.schemas.length - 1);
                }
              }}
            >
              <Plus size={15} aria-hidden='true' />
              Thêm trang A4
            </Button>
          </nav>
          <section className='registration-pdfme-options' aria-label='Tùy chọn bản in'>
            <h2>Tùy chọn bản in</h2>
            <p>
              Chỉnh bố cục của bản in này; thông tin hồ sơ đã khóa. Xuất PDF để in theo đúng bố cục
              đang xem.
            </p>
            {warningBanner && <p className='print-warning-banner'>{warningBanner}</p>}
            {renderExtraOptions?.({ busy, ready, getHelpers })}
            <div className='registration-pdfme-actions'>
              <Button
                variant='secondary'
                className='registration-pdfme-rail-action'
                disabled={!ready || busy}
                onClick={() => setConfirmReset(true)}
              >
                Đặt lại bố cục
              </Button>
              {download && (
                <a href={download} download={exportFilename}>
                  Tải PDF vừa xuất
                </a>
              )}
            </div>
            {confirmReset && (
              <div
                className='registration-pdfme-reset'
                role='group'
                aria-label='Xác nhận đặt lại bố cục'
              >
                <span>Khôi phục bố cục ban đầu của bản in?</span>
                <div className='registration-pdfme-reset-actions'>
                  <Button variant='secondary' onClick={() => setConfirmReset(false)}>
                    Giữ bản chỉnh
                  </Button>
                  <Button
                    onClick={() => {
                      if (baseline.current) apply(clone(baseline.current), '', 0);
                      setConfirmReset(false);
                    }}
                  >
                    Đặt lại
                  </Button>
                </div>
              </div>
            )}
            {(status === 'error' || fonts.isError || retrying) && (
              <Button
                variant='secondary'
                className='registration-pdfme-rail-action'
                loading={retrying}
                onClick={() => {
                  setRetrying(true);
                  setAttempt((value) => value + 1);
                  if (fonts.isError) void fonts.refetch();
                }}
              >
                Thử lại
              </Button>
            )}
          </section>
        </div>
        <ColumnResizeHandle
          {...getHandleProps('left')}
          className='registration-pdfme-resize-handle is-left'
        />
        <div
          ref={canvas}
          className='registration-pdfme-canvas'
          aria-label={canvasAriaLabel}
          inert={busy || !ready}
        />
        <ColumnResizeHandle
          {...getHandleProps('right')}
          className='registration-pdfme-resize-handle is-right'
        />
        <aside
          className='registration-pdfme-inspector'
          aria-label='Cài đặt bố cục A4'
          inert={busy || !ready}
        >
          <h2>Cài đặt bố cục A4</h2>
          <p>
            Chọn khối trên giấy để kéo thả hoặc chỉnh vị trí. Thay đổi chỉ áp dụng cho bản in đang
            mở.
          </p>
          <Label htmlFor='registration-pdfme-block'>Chọn khối trên trang</Label>
          <select
            id='registration-pdfme-block'
            value={selected}
            onChange={(event) => {
              select(event.target.value);
              designer.current?.selectSchemas(
                event.target.value ? { name: event.target.value, pageIndex: page } : [],
              );
            }}
          >
            <option value=''>Chọn một khối…</option>
            {fields.map((item) => {
              const info = describeField?.(item);
              const fallbackLabel =
                item.type === 'image'
                  ? 'Ảnh phụ lục'
                  : item.type === 'svg'
                    ? `Dấu tích (${item.name})`
                    : item.type === 'rectangle'
                      ? `Ô vuông (${item.name})`
                      : item.type === 'line'
                        ? `Đường kẻ (${item.name})`
                        : (printedSchemaText(item) || item.name).split('\n')[0].slice(0, 72);
              return (
                <option key={item.name} value={item.name}>
                  {info?.optionLabel ?? fallbackLabel}
                </option>
              );
            })}
          </select>
          <fieldset disabled={!field || busy}>
            <legend>Vị trí và kích thước</legend>
            <div className='registration-pdfme-field-grid'>
              {(['x', 'y', 'width', 'height'] as const).map((key, index) => (
                <label
                  key={`${selected}-${key}-${field ? (key === 'x' || key === 'y' ? field.position[key] : field[key]) : ''}-${revision}-${notice}`}
                >
                  {['Ngang (mm)', 'Dọc (mm)', 'Rộng (mm)', 'Cao (mm)'][index]}
                  <input
                    type='number'
                    min={0}
                    max={key === 'x' || key === 'width' ? 210 : 297}
                    step='.1'
                    defaultValue={
                      field
                        ? Number(
                            (key === 'x' || key === 'y' ? field.position[key] : field[key]).toFixed(
                              2,
                            ),
                          )
                        : ''
                    }
                    onBlur={(event) => {
                      const raw = event.currentTarget.value.trim();
                      if (!raw) return;
                      update(key, Number(raw));
                    }}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter') event.currentTarget.blur();
                    }}
                  />
                </label>
              ))}
            </div>
            <label>
              Kiểu chữ
              <select
                value={field?.fontName ?? 'Times New Roman'}
                disabled={!isText}
                onChange={(event) => update('fontName', event.target.value)}
              >
                {REGISTRATION_FONT_NAMES.map((name) => (
                  <option key={name}>{name}</option>
                ))}
              </select>
            </label>
            <div className='registration-pdfme-field-grid'>
              <label key={`size-${selected}-${field?.fontSize}-${revision}-${notice}`}>
                Cỡ chữ (pt)
                <input
                  type='number'
                  min={1}
                  max={28}
                  step='.5'
                  disabled={!isText}
                  defaultValue={field?.fontSize ?? ''}
                  onBlur={(event) => {
                    const raw = event.currentTarget.value.trim();
                    if (!raw) return;
                    update('fontSize', Number(raw));
                  }}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') event.currentTarget.blur();
                  }}
                />
              </label>
              <label key={`line-${selected}-${field?.lineHeight}-${revision}-${notice}`}>
                Giãn dòng
                <input
                  type='number'
                  min={1}
                  max={2}
                  step='.05'
                  disabled={!isText}
                  defaultValue={field?.lineHeight ?? ''}
                  onBlur={(event) => {
                    const raw = event.currentTarget.value.trim();
                    if (!raw) return;
                    update('lineHeight', Number(raw));
                  }}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') event.currentTarget.blur();
                  }}
                />
              </label>
            </div>
            <label>
              Căn chữ
              <select
                disabled={!isText}
                value={field?.alignment ?? 'left'}
                onChange={(event) => update('alignment', event.target.value)}
              >
                <option value='left'>Trái</option>
                <option value='center'>Giữa</option>
                <option value='right'>Phải</option>
                <option value='justify'>Đều hai bên</option>
              </select>
            </label>
            <label>
              Chuyển khối sang trang
              <select
                defaultValue=''
                key={`move-${selected}-${revision}`}
                onChange={(event) => {
                  const target = Number(event.target.value);
                  if (!current.current || !selected || target === page) return;
                  const next = clone(current.current);
                  const item = next.schemas[page].find((entry) => entry.name === selected);
                  if (!item) return;
                  const handled = onMoveFieldToPage?.(next, selected, page, target) ?? false;
                  if (!handled) {
                    next.schemas[page] = next.schemas[page].filter(
                      (entry) => entry.name !== selected,
                    );
                    item.position.y = 20;
                    next.schemas[target].push(item);
                  }
                  apply(next, selected, target);
                }}
              >
                <option value='' disabled>
                  Chọn trang đích…
                </option>
                {template?.schemas.map((_, index) => (
                  <option key={index} value={index}>
                    Trang {index + 1}
                  </option>
                ))}
              </select>
            </label>
          </fieldset>
          <Label htmlFor='registration-pdfme-content'>Nội dung đã khóa</Label>
          <textarea
            id='registration-pdfme-content'
            readOnly
            rows={4}
            value={
              described?.lockedText ??
              (field?.type === 'image'
                ? 'Ảnh đính kèm của hồ sơ'
                : field?.type === 'svg'
                  ? 'Dấu tích vector (SVG)'
                  : field?.type === 'rectangle'
                    ? 'Ô vuông chọn trống (vector)'
                    : field?.type === 'line'
                      ? 'Đường kẻ ngang (vector)'
                      : field
                        ? printedSchemaText(field)
                        : '')
            }
          />
        </aside>
        <div ref={ghostRef} className='column-resize-ghost' aria-hidden='true' />
      </div>
      <p className='registration-pdfme-print-message'>
        Hãy dùng “Xuất PDF (A4)” để tải và in phiếu theo bố cục đã chỉnh.
      </p>
    </div>
  );
}
