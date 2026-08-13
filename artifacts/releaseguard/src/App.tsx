import { type FormEvent, type ReactNode, useMemo, useRef, useState } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  Activity,
  Archive,
  ArrowLeft,
  ArrowUpRight,
  Check,
  ChevronRight,
  Clipboard,
  Code2,
  FileArchive,
  FileCode2,
  FilePlus2,
  Folder,
  GitCompareArrows,
  HardDrive,
  History,
  LoaderCircle,
  Paperclip,
  PanelLeft,
  Play,
  RefreshCcw,
  ShieldCheck,
} from 'lucide-react';
import {
  getGetProjectQueryKey,
  useGetProject,
  useHealthCheck,
  useIngestProject,
  type ProjectIngestInput,
  type ProjectIngestResponse,
} from '@workspace/api-client-react';
import { ErrorBoundary } from '@/components/error-boundary';
import { Toaster } from '@/components/ui/toaster';
import { TooltipProvider } from '@/components/ui/tooltip';
import NotFound from '@/pages/not-found';
import { Link, Route, Switch, Router as WouterRouter, useLocation, useParams } from 'wouter';

const queryClient = new QueryClient();

type IngestMode = 'zip' | 'files' | 'paste' | 'comparison';

const modeMeta: Record<IngestMode, { label: string; detail: string; icon: typeof Archive }> = {
  zip: { label: 'ZIP archive', detail: 'Upload one project archive', icon: FileArchive },
  files: { label: 'Files', detail: 'Select source files directly', icon: FilePlus2 },
  paste: { label: 'Paste code', detail: 'Inspect a single source file', icon: Clipboard },
  comparison: { label: 'Compare versions', detail: 'Bring previous and current inputs', icon: GitCompareArrows },
};

function formatBytes(value: number) {
  if (!Number.isFinite(value) || value < 1024) return `${value || 0} B`;
  const units = ['KB', 'MB', 'GB'];
  let amount = value / 1024;
  let unit = 0;
  while (amount >= 1024 && unit < units.length - 1) {
    amount /= 1024;
    unit += 1;
  }
  return `${amount.toFixed(amount >= 10 ? 0 : 1)} ${units[unit]}`;
}

function formatDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Date unavailable';
  return new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(date);
}

function errorMessage(error: unknown) {
  if (!error) return 'The project could not be processed.';
  if (typeof error === 'object' && error !== null && 'error' in error) {
    return String((error as { error?: string }).error || 'The project could not be processed.');
  }
  return error instanceof Error ? error.message : 'The project could not be processed.';
}

function AppShell({ children }: { children: ReactNode }) {
  const health = useHealthCheck();
  const isHealthy = health.data?.status?.toLowerCase() === 'ok' || health.data?.status?.toLowerCase() === 'healthy';

  return (
    <div className="rg-noise min-h-[100dvh] bg-background">
      <aside className="fixed inset-y-0 left-0 z-20 hidden w-[248px] flex-col border-r border-sidebar-border bg-sidebar text-sidebar-foreground md:flex">
        <div className="flex h-[82px] items-center gap-3 border-b border-sidebar-border px-7">
          <div className="relative flex h-9 w-9 items-center justify-center rounded-[10px] bg-sidebar-primary text-sidebar-primary-foreground">
            <ShieldCheck size={20} strokeWidth={2.4} />
            <span className="absolute -right-1 -top-1 h-2 w-2 rounded-full bg-accent" />
          </div>
          <div>
            <div className="text-[15px] font-bold tracking-[-0.02em]">ReleaseGuard</div>
            <div className="rg-mono mt-0.5 text-[9px] uppercase tracking-[0.17em] text-sidebar-foreground/55">release cockpit</div>
          </div>
        </div>
        <div className="flex flex-1 flex-col px-4 py-7">
          <div className="px-3 text-[10px] font-bold uppercase tracking-[0.2em] text-sidebar-foreground/40">Workspace</div>
          <Link href="/" className="rg-focus mt-3 flex items-center gap-3 rounded-lg bg-sidebar-accent px-3 py-2.5 text-sm font-semibold text-sidebar-accent-foreground transition-colors hover:bg-sidebar-accent/80" data-testid="link-dashboard">
            <PanelLeft size={16} className="text-sidebar-primary" />
            <span>Ingestion desk</span>
            <ChevronRight size={14} className="ml-auto text-sidebar-foreground/40" />
          </Link>
          <div className="mt-9 px-3 text-[10px] font-bold uppercase tracking-[0.2em] text-sidebar-foreground/40">Posture</div>
          <div className="mt-3 rounded-lg border border-sidebar-border bg-sidebar-accent/45 px-3 py-3">
            <div className="flex items-center gap-2 text-xs font-semibold">
              <span className={`h-1.5 w-1.5 rounded-full ${health.isLoading ? 'animate-pulse-soft bg-accent' : isHealthy ? 'bg-sidebar-primary' : 'bg-accent'}`} />
              {health.isLoading ? 'Checking connection' : isHealthy ? 'API connected' : 'API unavailable'}
            </div>
            <div className="mt-1.5 pl-3.5 text-[11px] leading-4 text-sidebar-foreground/50">
              {health.isError ? 'Snapshots may be unavailable right now.' : 'Ready to receive a project snapshot.'}
            </div>
          </div>
          <div className="mt-auto border-t border-sidebar-border pt-5">
            <div className="flex items-center gap-2 px-3 text-[11px] text-sidebar-foreground/45">
              <Activity size={13} />
              <span className="rg-mono">snapshot / v0.1</span>
            </div>
          </div>
        </div>
      </aside>

      <main className="min-h-[100dvh] md:pl-[248px]">
        <div className="flex h-16 items-center justify-between border-b border-border bg-background/85 px-5 backdrop-blur md:hidden">
          <Link href="/" className="flex items-center gap-2.5 font-bold" data-testid="link-mobile-brand">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-primary-foreground"><ShieldCheck size={17} /></span>
            ReleaseGuard
          </Link>
          <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
            <span className={`h-1.5 w-1.5 rounded-full ${isHealthy ? 'bg-primary' : 'bg-accent'}`} />
            {isHealthy ? 'Connected' : 'Standby'}
          </div>
        </div>
        {children}
      </main>
    </div>
  );
}

function SectionEyebrow({ children }: { children: ReactNode }) {
  return <div className="rg-mono text-[10px] font-bold uppercase tracking-[0.18em] text-primary">{children}</div>;
}

function UploadField({
  label,
  hint,
  accept,
  multiple,
  onChange,
  inputKey,
}: {
  label: string;
  hint: string;
  accept?: string;
  multiple?: boolean;
  onChange: (files: FileList | null) => void;
  inputKey: string;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  return (
    <div className="space-y-2">
      <label className="text-sm font-semibold text-foreground">{label}</label>
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        className="rg-focus group flex min-h-[126px] w-full flex-col items-center justify-center rounded-lg border border-dashed border-input bg-card px-5 text-center transition-all hover:border-primary/65 hover:bg-secondary/40"
        data-testid={`button-upload-${inputKey}`}
      >
        <span className="mb-3 flex h-9 w-9 items-center justify-center rounded-lg bg-secondary text-primary transition-transform group-hover:-translate-y-0.5">
          <Paperclip size={17} />
        </span>
        <span className="text-sm font-semibold">{hint}</span>
        <span className="mt-1 text-xs text-muted-foreground">Click to browse</span>
      </button>
      <input ref={inputRef} className="hidden" type="file" accept={accept} multiple={multiple} onChange={(event) => onChange(event.target.files)} data-testid={`input-upload-${inputKey}`} />
    </div>
  );
}

function FilePill({ file, index, onRemove }: { file: File; index: number; onRemove: () => void }) {
  return (
    <div className="flex items-center gap-2 rounded-md border border-border bg-muted/50 px-2.5 py-2 text-xs" data-testid={`file-pill-${index}`}>
      <FileCode2 size={14} className="shrink-0 text-primary" />
      <span className="min-w-0 flex-1 truncate font-medium">{file.name}</span>
      <span className="rg-mono shrink-0 text-[10px] text-muted-foreground">{formatBytes(file.size)}</span>
      <button type="button" onClick={onRemove} className="rg-focus rounded px-1 text-muted-foreground hover:text-destructive" aria-label={`Remove ${file.name}`} data-testid={`button-remove-file-${index}`}>×</button>
    </div>
  );
}

function InputModeCard({ mode, selected, onClick }: { mode: IngestMode; selected: boolean; onClick: () => void }) {
  const meta = modeMeta[mode];
  const Icon = meta.icon;
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rg-focus group relative flex min-h-[104px] flex-col items-start rounded-lg border p-3.5 text-left transition-all ${selected ? 'border-primary bg-secondary/75 shadow-[inset_3px_0_0_hsl(var(--accent))]' : 'border-border bg-card hover:border-primary/40 hover:bg-secondary/35'}`}
      data-testid={`button-mode-${mode}`}
      aria-pressed={selected}
    >
      <span className={`mb-3 flex h-7 w-7 items-center justify-center rounded-md ${selected ? 'bg-primary text-primary-foreground' : 'bg-muted text-primary'}`}><Icon size={15} /></span>
      <span className="text-[13px] font-semibold">{meta.label}</span>
      <span className="mt-0.5 text-[11px] leading-4 text-muted-foreground">{meta.detail}</span>
      {selected && <Check size={14} className="absolute right-3 top-3 text-primary" />}
    </button>
  );
}

function ProjectSummaryPanel({ response, stored = false }: { response: ProjectIngestResponse; stored?: boolean }) {
  const summary = response.current?.summary;
  const languages = summary?.languages ?? [];
  const files = summary?.files ?? [];
  const folders = summary?.folders ?? [];
  const maxFileSize = Math.max(...files.map((file) => file.size), 1);

  return (
    <section className="animate-rise-in space-y-4" data-testid="section-project-summary">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <SectionEyebrow>{stored ? 'Stored snapshot' : 'Snapshot ready'}</SectionEyebrow>
          <h2 className="mt-2 break-all text-2xl font-bold tracking-[-0.04em] text-foreground sm:text-[30px]" data-testid="text-project-name">{response.projectName || summary?.projectName || 'Unnamed project'}</h2>
          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
            <span className="rg-mono">ID {response.id}</span>
            <span className="h-1 w-1 rounded-full bg-border" />
            <span>{formatDate(response.createdAt)}</span>
            <span className="h-1 w-1 rounded-full bg-border" />
            <span className="capitalize">{response.inputMode}</span>
          </div>
        </div>
        <Link href={`/projects/${response.id}`} className="rg-focus inline-flex items-center gap-2 self-start rounded-md border border-border bg-card px-3 py-2 text-xs font-semibold text-primary transition-colors hover:border-primary/45 hover:bg-secondary sm:self-auto" data-testid="link-open-stored-project">
          Open stored view <ArrowUpRight size={14} />
        </Link>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        {[
          { label: 'Files indexed', value: summary?.fileCount ?? files.length, icon: FileCode2, test: 'files' },
          { label: 'Project size', value: formatBytes(summary?.totalBytes ?? 0), icon: HardDrive, test: 'bytes' },
          { label: 'Languages found', value: languages.length, icon: Code2, test: 'languages' },
        ].map(({ label, value, icon: Icon, test }) => (
          <div className="rg-card rounded-lg border border-border bg-card p-4" key={label} data-testid={`metric-${test}`}>
            <div className="flex items-center justify-between text-muted-foreground"><span className="text-xs">{label}</span><Icon size={15} className="text-primary/65" /></div>
            <div className="mt-3 text-[25px] font-bold tracking-[-0.04em]" data-testid={`value-${test}`}>{value}</div>
          </div>
        ))}
      </div>

      <div className="grid gap-4 xl:grid-cols-[1.3fr_.7fr]">
        <div className="rg-card overflow-hidden rounded-lg border border-border bg-card">
          <div className="flex items-center justify-between border-b border-border px-4 py-3.5">
            <div><h3 className="text-sm font-bold">Files in snapshot</h3><p className="mt-0.5 text-xs text-muted-foreground">A direct inventory of what was received.</p></div>
            <span className="rg-mono text-[10px] text-muted-foreground">{files.length} entries</span>
          </div>
          {files.length === 0 ? (
            <div className="flex min-h-[170px] flex-col items-center justify-center px-6 text-center" data-testid="empty-files">
              <Folder size={22} className="mb-2 text-muted-foreground/60" />
              <p className="text-sm font-semibold">No file inventory returned</p>
              <p className="mt-1 text-xs text-muted-foreground">The snapshot has no files to display.</p>
            </div>
          ) : (
            <div className="max-h-[380px] divide-y divide-border overflow-auto">
              {files.map((file, index) => (
                <div className="flex items-center gap-3 px-4 py-3" key={`${file.path}-${index}`} data-testid={`row-file-${index}`}>
                  <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-secondary text-primary"><FileCode2 size={14} /></div>
                  <div className="min-w-0 flex-1"><div className="truncate text-xs font-semibold">{file.path}</div><div className="mt-0.5 text-[11px] text-muted-foreground">{file.language || 'Unknown language'}</div></div>
                  <div className="hidden w-24 sm:block"><div className="mb-1 text-right rg-mono text-[10px] text-muted-foreground">{formatBytes(file.size)}</div><div className="h-1 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-primary/55" style={{ width: `${Math.max(8, (file.size / maxFileSize) * 100)}%` }} /></div></div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="space-y-4">
          <div className="rg-card rounded-lg border border-border bg-card p-4">
            <div className="flex items-start justify-between"><div><h3 className="text-sm font-bold">Languages</h3><p className="mt-0.5 text-xs text-muted-foreground">Detected in the received files.</p></div><Code2 size={16} className="text-primary/65" /></div>
            {languages.length ? <div className="mt-4 flex flex-wrap gap-2">{languages.map((language) => <span className="rounded-full border border-primary/20 bg-secondary px-2.5 py-1 text-xs font-medium text-primary" key={language} data-testid={`badge-language-${language}`}>{language}</span>)}</div> : <p className="mt-4 text-xs text-muted-foreground" data-testid="empty-languages">No languages returned.</p>}
          </div>
          <div className="rg-card rounded-lg border border-border bg-card p-4">
            <div className="flex items-start justify-between"><div><h3 className="text-sm font-bold">Folders</h3><p className="mt-0.5 text-xs text-muted-foreground">Directory paths in this snapshot.</p></div><Folder size={16} className="text-primary/65" /></div>
            {folders.length ? <div className="mt-4 max-h-28 space-y-2 overflow-auto">{folders.map((folder, index) => <div className="flex items-center gap-2 text-xs text-muted-foreground" key={`${folder}-${index}`} data-testid={`folder-${index}`}><Folder size={13} className="text-accent" /> <span className="truncate">{folder}</span></div>)}</div> : <p className="mt-4 text-xs text-muted-foreground" data-testid="empty-folders">No folders returned.</p>}
          </div>
        </div>
      </div>

      {response.previous && (
        <div className="rounded-lg border border-accent/30 bg-accent/7 p-4" data-testid="comparison-summary">
          <div className="flex items-start gap-3">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-accent/15 text-accent"><GitCompareArrows size={16} /></div>
            <div><h3 className="text-sm font-bold">Comparison input received</h3><p className="mt-1 text-xs leading-5 text-muted-foreground">This snapshot includes a <span className="font-semibold text-foreground">{response.previous.label}</span> version alongside the current version. Change-level analysis is reserved for a future phase.</p></div>
          </div>
        </div>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        <div className="rounded-lg border border-dashed border-border bg-muted/35 p-5" data-testid="placeholder-risk-score">
          <div className="flex items-center gap-2 text-sm font-bold"><ShieldCheck size={16} className="text-muted-foreground" /> Risk Score <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Future phase</span></div>
          <p className="mt-3 text-xs leading-5 text-muted-foreground">Risk scoring will appear after deeper release analysis is available. This snapshot intentionally reports structure only.</p>
        </div>
        <div className="rounded-lg border border-dashed border-border bg-muted/35 p-5" data-testid="placeholder-recommended-tests">
          <div className="flex items-center gap-2 text-sm font-bold"><Play size={15} className="text-muted-foreground" /> Recommended Tests <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Future phase</span></div>
          <p className="mt-3 text-xs leading-5 text-muted-foreground">Test recommendations will be generated in a later analysis phase. No assumptions are made from this inventory.</p>
        </div>
      </div>
    </section>
  );
}

function EmptySnapshot() {
  return (
    <div className="flex min-h-[280px] flex-col items-center justify-center rounded-lg border border-dashed border-border bg-card/50 px-6 text-center" data-testid="empty-snapshot">
      <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-secondary text-primary"><Archive size={22} /></div>
      <h3 className="text-base font-bold">Your next snapshot starts here</h3>
      <p className="mt-2 max-w-sm text-sm leading-6 text-muted-foreground">Send a project through the ingestion desk to get a clean structural read before you spend time on release analysis.</p>
    </div>
  );
}

function Dashboard() {
  const [mode, setMode] = useState<IngestMode>('zip');
  const [projectName, setProjectName] = useState('');
  const [zipFile, setZipFile] = useState<File | null>(null);
  const [previousZipFile, setPreviousZipFile] = useState<File | null>(null);
  const [currentZipFile, setCurrentZipFile] = useState<File | null>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [code, setCode] = useState('');
  const [codeFilename, setCodeFilename] = useState('snippet.ts');
  const [previousCode, setPreviousCode] = useState('');
  const [previousCodeFilename, setPreviousCodeFilename] = useState('previous.ts');
  const [currentCode, setCurrentCode] = useState('');
  const [currentCodeFilename, setCurrentCodeFilename] = useState('current.ts');
  const [result, setResult] = useState<ProjectIngestResponse | null>(null);
  const [localError, setLocalError] = useState('');
  const ingest = useIngestProject();

  const canSubmit = useMemo(() => {
    if (mode === 'zip') return Boolean(zipFile);
    if (mode === 'files') return files.length > 0;
    if (mode === 'paste') return code.trim().length > 0;
    return (previousCode.trim().length > 0 && currentCode.trim().length > 0) || Boolean(previousZipFile && currentZipFile);
  }, [code, currentCode, files.length, mode, previousCode, previousZipFile, currentZipFile, zipFile]);

  const selectMode = (nextMode: IngestMode) => {
    setMode(nextMode);
    setLocalError('');
    ingest.reset();
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!canSubmit) {
      setLocalError(mode === 'zip' ? 'Choose a ZIP archive to continue.' : mode === 'files' ? 'Choose at least one file to continue.' : mode === 'paste' ? 'Paste code to continue.' : 'Provide both previous and current ZIPs, or paste both versions to continue.');
      return;
    }
    setLocalError('');
    const data: ProjectIngestInput = { project_name: projectName.trim() || undefined, input_mode: mode };
    if (mode === 'zip' && zipFile) data.archive = zipFile;
    if (mode === 'files') data.files = files;
    if (mode === 'paste') {
      data.code = code;
      data.code_filename = codeFilename.trim() || 'snippet.ts';
    }
    if (mode === 'comparison') {
      if (previousZipFile && currentZipFile) {
        data.previous_archive = previousZipFile;
        data.current_archive = currentZipFile;
      } else {
        data.previous_code = previousCode;
        data.previous_code_filename = previousCodeFilename.trim() || 'previous.ts';
        data.current_code = currentCode;
        data.current_code_filename = currentCodeFilename.trim() || 'current.ts';
      }
    }
    ingest.mutate({ data }, { onSuccess: (response) => setResult(response) });
  };

  return (
    <div className="rg-grid min-h-[100dvh]">
      <header className="mx-auto flex max-w-[1480px] items-center justify-between px-5 pb-5 pt-8 sm:px-8 lg:px-12 lg:pt-12">
        <div className="flex items-center gap-3">
          <div className="rg-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground">Pre-release / 01</div>
          <div className="hidden h-px w-8 bg-border sm:block" />
          <div className="hidden text-xs text-muted-foreground sm:block">Project ingestion</div>
        </div>
        <div className="flex items-center gap-2 text-xs text-muted-foreground"><History size={14} /> <span className="hidden sm:inline">A trustworthy first read</span></div>
      </header>

      <div className="mx-auto max-w-[1480px] px-5 pb-16 sm:px-8 lg:px-12">
        <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_300px] xl:gap-16">
          <div>
            <div className="max-w-3xl animate-rise-in">
              <SectionEyebrow>Ingestion desk</SectionEyebrow>
              <h1 className="mt-4 max-w-2xl text-[42px] font-bold leading-[.98] tracking-[-0.065em] sm:text-[62px]">Know what you’re<br /><span className="text-primary">about to release.</span></h1>
              <p className="mt-5 max-w-xl text-[15px] leading-7 text-muted-foreground">Start with a precise project snapshot. ReleaseGuard maps the structure you received so the next engineering decision has something solid underneath it.</p>
            </div>

            <form onSubmit={submit} className="mt-10 space-y-6" data-testid="form-ingest-project">
              <div className="rg-card rounded-xl border border-border bg-card p-5 sm:p-7">
                <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
                  <div><SectionEyebrow>Step 01</SectionEyebrow><h2 className="mt-1.5 text-lg font-bold tracking-[-0.03em]">Choose your input</h2></div>
                  <span className="rg-mono text-[10px] text-muted-foreground">required</span>
                </div>
                <div className="mt-5 grid grid-cols-2 gap-2.5 lg:grid-cols-4">
                  {(Object.keys(modeMeta) as IngestMode[]).map((item) => <InputModeCard key={item} mode={item} selected={mode === item} onClick={() => selectMode(item)} />)}
                </div>
              </div>

              <div className="rg-card rounded-xl border border-border bg-card p-5 sm:p-7">
                <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
                  <div><SectionEyebrow>Step 02</SectionEyebrow><h2 className="mt-1.5 text-lg font-bold tracking-[-0.03em]">{modeMeta[mode].label} details</h2></div>
                  <span className="rg-mono text-[10px] text-muted-foreground">input</span>
                </div>
                <div className="mt-5 space-y-5">
                  <div className="space-y-2">
                    <label htmlFor="project-name" className="text-sm font-semibold">Project name <span className="font-normal text-muted-foreground">(optional)</span></label>
                    <input id="project-name" value={projectName} onChange={(event) => setProjectName(event.target.value)} placeholder="e.g. payments-service" className="rg-focus h-11 w-full rounded-md border border-input bg-background px-3 text-sm outline-none transition-colors placeholder:text-muted-foreground/60 focus:border-primary" data-testid="input-project-name" />
                  </div>
                  {mode === 'zip' && (
                    <div className="grid gap-4 sm:grid-cols-[1fr_180px]">
                      <UploadField label="Archive" hint={zipFile ? zipFile.name : 'Choose a .zip archive'} accept=".zip,application/zip" onChange={(selected) => setZipFile(selected?.[0] ?? null)} inputKey="archive" />
                      <div className="rounded-lg bg-muted/55 p-4 text-xs leading-5 text-muted-foreground"><Archive size={16} className="mb-3 text-primary" /><span className="font-semibold text-foreground">One archive, one read.</span><br />The archive is sent as-is and summarized by the ingestion service.</div>
                    </div>
                  )}
                  {mode === 'files' && (
                    <div>
                      <UploadField label="Source files" hint="Choose one or more files" multiple onChange={(selected) => setFiles(selected ? Array.from(selected) : [])} inputKey="files" />
                      {files.length > 0 && <div className="mt-3 grid gap-2 sm:grid-cols-2">{files.map((file, index) => <FilePill key={`${file.name}-${file.lastModified}`} file={file} index={index} onRemove={() => setFiles((current) => current.filter((_, fileIndex) => fileIndex !== index))} />)}</div>}
                    </div>
                  )}
                  {mode === 'paste' && (
                    <div className="grid gap-4 sm:grid-cols-[180px_1fr]">
                      <div className="space-y-2"><label htmlFor="code-filename" className="text-sm font-semibold">Filename</label><input id="code-filename" value={codeFilename} onChange={(event) => setCodeFilename(event.target.value)} className="rg-focus h-10 w-full rounded-md border border-input bg-background px-3 text-sm outline-none focus:border-primary" data-testid="input-code-filename" /><p className="text-[11px] leading-4 text-muted-foreground">Used for language detection.</p></div>
                      <div className="space-y-2"><label htmlFor="code-input" className="text-sm font-semibold">Code</label><textarea id="code-input" value={code} onChange={(event) => setCode(event.target.value)} placeholder="Paste a source file here..." className="rg-focus min-h-[190px] w-full resize-y rounded-md border border-input bg-background p-3 font-mono text-xs leading-5 outline-none focus:border-primary" data-testid="textarea-code" /></div>
                    </div>
                  )}
                  {mode === 'comparison' && (
                    <div className="space-y-6">
                      <div>
                        <div className="mb-3 text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">Paste both versions</div>
                        <div className="grid gap-5 lg:grid-cols-2">
                          {[
                            { title: 'Previous version', filename: previousCodeFilename, setFilename: setPreviousCodeFilename, value: previousCode, setValue: setPreviousCode, key: 'previous' },
                            { title: 'Current version', filename: currentCodeFilename, setFilename: setCurrentCodeFilename, value: currentCode, setValue: setCurrentCode, key: 'current' },
                          ].map((version) => (
                            <div className="space-y-2" key={version.key}><div className="flex items-center justify-between"><label className="text-sm font-semibold">{version.title}</label><input value={version.filename} onChange={(event) => version.setFilename(event.target.value)} className="rg-focus h-8 w-32 rounded border border-input bg-background px-2 text-[11px] outline-none focus:border-primary" aria-label={`${version.title} filename`} data-testid={`input-${version.key}-filename`} /></div><textarea value={version.value} onChange={(event) => version.setValue(event.target.value)} placeholder={`Paste ${version.title.toLowerCase()} code...`} className="rg-focus min-h-[190px] w-full resize-y rounded-md border border-input bg-background p-3 font-mono text-xs leading-5 outline-none focus:border-primary" data-testid={`textarea-${version.key}-code`} /></div>
                          ))}
                        </div>
                      </div>
                      <div className="relative">
                        <div className="absolute inset-x-0 top-1/2 border-t border-border" />
                        <div className="relative mx-auto w-fit bg-card px-3 text-[10px] font-bold uppercase tracking-[0.16em] text-muted-foreground">Or upload two ZIPs</div>
                      </div>
                      <div className="grid gap-4 sm:grid-cols-2">
                        <UploadField label="Previous ZIP" hint={previousZipFile ? previousZipFile.name : 'Choose previous archive'} accept=".zip,application/zip" onChange={(selected) => setPreviousZipFile(selected?.[0] ?? null)} inputKey="previous-archive" />
                        <UploadField label="Current ZIP" hint={currentZipFile ? currentZipFile.name : 'Choose current archive'} accept=".zip,application/zip" onChange={(selected) => setCurrentZipFile(selected?.[0] ?? null)} inputKey="current-archive" />
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {(localError || ingest.isError) && <div className="flex items-start gap-3 rounded-lg border border-destructive/25 bg-destructive/7 px-4 py-3 text-sm text-destructive" role="alert" data-testid="status-ingest-error"><RefreshCcw size={16} className="mt-0.5 shrink-0" /><div><div className="font-semibold">Could not create snapshot</div><div className="mt-0.5 text-xs opacity-85">{localError || errorMessage(ingest.error)}</div></div></div>}
              <div className="flex flex-col items-start justify-between gap-3 sm:flex-row sm:items-center">
                <p className="text-xs text-muted-foreground">Your source is used to create this snapshot and is not edited.</p>
                <button type="submit" disabled={ingest.isPending} className="rg-focus inline-flex h-11 w-full items-center justify-center gap-2 rounded-md bg-primary px-5 text-sm font-bold text-primary-foreground transition-all hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto" data-testid="button-submit-ingest">
                  {ingest.isPending ? <><LoaderCircle size={16} className="animate-spin" /> Building snapshot</> : <>Create snapshot <ArrowUpRight size={16} /></>}
                </button>
              </div>
            </form>

            <div className="mt-14 border-t border-border pt-7">
              {result ? <ProjectSummaryPanel response={result} /> : <EmptySnapshot />}
            </div>
          </div>

          <aside className="space-y-4 lg:pt-[180px]">
            <div className="rounded-xl border border-primary/15 bg-primary p-5 text-primary-foreground">
              <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.18em] text-primary-foreground/65"><ShieldCheck size={14} /> Snapshot discipline</div>
              <h3 className="mt-6 text-2xl font-bold leading-[1.05] tracking-[-0.045em]">Start with<br />what is real.</h3>
              <p className="mt-4 text-xs leading-5 text-primary-foreground/70">ReleaseGuard reports the project it actually received, not a guess about what it might contain.</p>
              <div className="mt-7 border-t border-primary-foreground/15 pt-4 text-[11px] text-primary-foreground/60"><span className="rg-mono">01</span><span className="mx-2">/</span>Structure before signals</div>
            </div>
            <div className="rounded-xl border border-border bg-card p-5">
              <div className="flex items-center justify-between"><h3 className="text-sm font-bold">What you’ll receive</h3><ArrowUpRight size={15} className="text-muted-foreground" /></div>
              <div className="mt-5 space-y-4">
                {['File and folder inventory', 'Language coverage', 'A stored, shareable snapshot'].map((item, index) => <div className="flex items-start gap-3" key={item}><span className="rg-mono mt-0.5 text-[10px] text-accent">0{index + 1}</span><span className="text-xs leading-5 text-muted-foreground">{item}</span></div>)}
              </div>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}

function ProjectPage() {
  const { projectId } = useParams<{ projectId: string }>();
  const [, setLocation] = useLocation();
  const project = useGetProject(projectId ?? '', { query: { queryKey: getGetProjectQueryKey(projectId ?? '') } });

  return (
    <div className="rg-grid min-h-[100dvh]">
      <header className="mx-auto flex max-w-[1280px] items-center justify-between px-5 pb-7 pt-8 sm:px-8 lg:px-12 lg:pt-12">
        <Link href="/" className="rg-focus inline-flex items-center gap-2 text-xs font-semibold text-muted-foreground transition-colors hover:text-primary" data-testid="link-back-dashboard"><ArrowLeft size={15} /> Back to ingestion desk</Link>
        <div className="rg-mono text-[10px] uppercase tracking-[0.17em] text-muted-foreground">Project record</div>
      </header>
      <div className="mx-auto max-w-[1280px] px-5 pb-16 sm:px-8 lg:px-12">
        {project.isLoading && <ProjectLoading />}
        {project.isError && <ProjectLoadError message={errorMessage(project.error)} onRetry={() => project.refetch()} onBack={() => setLocation('/')} />}
        {project.data && <ProjectSummaryPanel response={project.data} stored />}
      </div>
    </div>
  );
}

function ProjectLoading() {
  return <div className="animate-pulse space-y-5" data-testid="loading-project"><div className="h-3 w-24 rounded bg-muted" /><div className="h-10 w-72 rounded bg-muted" /><div className="grid gap-3 sm:grid-cols-3"><div className="h-24 rounded-lg bg-muted" /><div className="h-24 rounded-lg bg-muted" /><div className="h-24 rounded-lg bg-muted" /></div><div className="h-[360px] rounded-lg bg-muted" /></div>;
}

function ProjectLoadError({ message, onRetry, onBack }: { message: string; onRetry: () => void; onBack: () => void }) {
  return <div className="flex min-h-[420px] flex-col items-center justify-center rounded-xl border border-destructive/25 bg-card px-6 text-center" data-testid="status-project-error"><div className="mb-4 flex h-11 w-11 items-center justify-center rounded-full bg-destructive/10 text-destructive"><RefreshCcw size={19} /></div><h1 className="text-lg font-bold">This snapshot is unavailable</h1><p className="mt-2 max-w-md text-sm leading-6 text-muted-foreground">{message}</p><div className="mt-6 flex gap-2"><button onClick={onRetry} className="rg-focus rounded-md bg-primary px-4 py-2 text-xs font-bold text-primary-foreground" data-testid="button-retry-project">Try again</button><button onClick={onBack} className="rg-focus rounded-md border border-border px-4 py-2 text-xs font-bold" data-testid="button-back-project">Return to desk</button></div></div>;
}

function Router() {
  return (
    <RoutedErrorBoundary>
      <Switch>
        <Route path="/" component={Dashboard} />
        <Route path="/projects/:projectId" component={ProjectPage} />
        <Route component={NotFound} />
      </Switch>
    </RoutedErrorBoundary>
  );
}

function RoutedErrorBoundary({ children }: { children: ReactNode }) {
  const [location] = useLocation();
  return <ErrorBoundary resetKey={location}>{children}</ErrorBoundary>;
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, '')}>
          <AppShell><Router /></AppShell>
        </WouterRouter>
        <Toaster />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;