import React, { useEffect, useRef, useState } from 'react';
import {
  Briefcase,
  CheckCircle2,
  Download,
  FileText,
  IdCard,
  PenLine,
  Upload,
} from 'lucide-react';
import { PASSPORT_PRESETS, PRINT_PAPER_PRESETS, SourceImageItem } from '../../types/studio';
import {
  buildPortalSubmissionKitZip,
  convertHeicFileIfNeeded,
  PORTAL_KIT_PRESETS,
  triggerBlobDownload,
} from '../../utils/studioTools';

interface PortalKitToolProps {
  sources: SourceImageItem[];
  activeSource: SourceImageItem | undefined;
  onSelectSource: (id: string) => void;
}

export const PortalKitTool: React.FC<PortalKitToolProps> = ({
  sources,
  activeSource,
  onSelectSource,
}) => {
  const [presetId, setPresetId] = useState(PORTAL_KIT_PRESETS[0].id);
  const [applicantName, setApplicantName] = useState('');
  const [sigFile, setSigFile] = useState<{ url: string; name: string } | null>(null);
  const [docFiles, setDocFiles] = useState<{ id: string; url: string; name: string }[]>([]);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [lastSummary, setLastSummary] = useState<{
    filename: string;
    lines: string[];
  } | null>(null);

  const sigInputRef = useRef<HTMLInputElement>(null);
  const docInputRef = useRef<HTMLInputElement>(null);
  const objectUrlsRef = useRef<string[]>([]);

  useEffect(() => {
    return () => {
      objectUrlsRef.current.forEach((u) => URL.revokeObjectURL(u));
    };
  }, []);

  const preset = PORTAL_KIT_PRESETS.find((p) => p.id === presetId) ?? PORTAL_KIT_PRESETS[0];
  const passportPreset =
    PASSPORT_PRESETS.find((p) => p.id === preset.passportPresetId) ?? PASSPORT_PRESETS[0];
  const paperPreset =
    PRINT_PAPER_PRESETS.find((p) => p.id === preset.paperPresetId) ?? PRINT_PAPER_PRESETS[0];

  const handlePickSignature = async (file: File) => {
    const ready = await convertHeicFileIfNeeded(file);
    const url = URL.createObjectURL(ready);
    objectUrlsRef.current.push(url);
    setSigFile({ url, name: ready.name });
  };

  const handlePickDocs = async (files: FileList) => {
    const added: { id: string; url: string; name: string }[] = [];
    for (const file of Array.from(files)) {
      const ready = await convertHeicFileIfNeeded(file);
      if (!ready.type.startsWith('image/')) continue;
      const url = URL.createObjectURL(ready);
      objectUrlsRef.current.push(url);
      added.push({
        id: `doc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        url,
        name: ready.name,
      });
    }
    if (added.length > 0) setDocFiles((prev) => [...prev, ...added]);
  };

  const handleBuildKit = async () => {
    if (!activeSource) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await buildPortalSubmissionKitZip({
        preset,
        passportPreset,
        paperPreset,
        portraitUrl: activeSource.url,
        portraitName: activeSource.name,
        signatureUrl: sigFile?.url || null,
        documentItems: docFiles,
        applicantName,
      });
      triggerBlobDownload(res.zipBlob, res.filename);
      setLastSummary({ filename: res.filename, lines: res.summaryLines });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not build submission kit.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
      <input
        ref={sigInputRef}
        type="file"
        accept="image/*,.heic,.heif"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void handlePickSignature(f);
          e.target.value = '';
        }}
      />
      <input
        ref={docInputRef}
        type="file"
        accept="image/*,.heic,.heif"
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            void handlePickDocs(e.target.files);
          }
          e.target.value = '';
        }}
      />

      <aside className="lg:col-span-5 bg-white border border-[#E4E4E7] rounded-xl p-5 space-y-5">
        <div>
          <h2 className="text-sm font-semibold text-[#18181B] inline-flex items-center gap-1.5">
            <Briefcase className="w-4 h-4 text-[#2563EB]" />
            One-Click Portal Submission Kit
          </h2>
          <p className="text-xs text-[#71717A] mt-0.5 leading-relaxed">
            Bundle your compliant ID photo, 300 DPI print sheet, cleaned signature, and supporting PDF into one verified ZIP folder—all processed locally in your browser.
          </p>
        </div>

        <div>
          <label className="block text-xs font-medium text-[#3F3F46] mb-2">
            1. Choose Application Portal
          </label>
          <div className="space-y-1.5">
            {PORTAL_KIT_PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setPresetId(p.id)}
                className={`w-full px-3 py-2.5 rounded-lg border text-left transition-colors cursor-pointer ${
                  p.id === presetId
                    ? 'border-[#2563EB] bg-[#2563EB]/5'
                    : 'border-[#E4E4E7] hover:border-[#A1A1AA]'
                }`}
              >
                <div className="text-xs font-semibold text-[#18181B]">{p.label}</div>
                <div className="text-[11px] text-[#71717A] mt-0.5">{p.subtitle}</div>
              </button>
            ))}
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-[#3F3F46] mb-1.5">
            Folder / Applicant Name (Optional)
          </label>
          <input
            type="text"
            value={applicantName}
            onChange={(e) => setApplicantName(e.target.value)}
            placeholder="e.g., visa-application-2026"
            className="w-full px-3 py-2 text-xs border border-[#E4E4E7] rounded-lg bg-[#FAFAFA] focus:bg-white focus:outline-none focus:border-[#2563EB]"
          />
        </div>

        <button
          type="button"
          disabled={!activeSource || busy}
          onClick={() => void handleBuildKit()}
          className="w-full min-h-[46px] px-4 py-3 text-xs font-semibold bg-[#2563EB] hover:bg-[#1D4ED8] text-white rounded-lg inline-flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
        >
          <Download className="w-4 h-4" />
          {busy ? 'Building Submission Kit...' : 'Generate Complete Kit (.zip)'}
        </button>

        {errorMsg && <p className="text-xs text-[#991B1B]">{errorMsg}</p>}
      </aside>

      <section className="lg:col-span-7 space-y-4">
        {/* Step 2: Portrait */}
        <div className="bg-white border border-[#E4E4E7] rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-semibold text-[#18181B] inline-flex items-center gap-1.5">
              <IdCard className="w-4 h-4 text-[#2563EB]" />
              2. Portrait Photo (Required)
            </h3>
            <span className="text-[11px] font-mono text-[#71717A]">
              {passportPreset.physicalLabel} · ≤{preset.photoMaxKb} KB
            </span>
          </div>
          <div className="grid grid-cols-4 sm:grid-cols-6 gap-2">
            {sources.map((src) => (
              <button
                key={src.id}
                type="button"
                onClick={() => onSelectSource(src.id)}
                className={`aspect-square rounded-lg overflow-hidden border cursor-pointer ${
                  src.id === activeSource?.id
                    ? 'border-[#2563EB] ring-2 ring-[#2563EB]/20'
                    : 'border-[#E4E4E7]'
                }`}
              >
                <img
                  src={src.url}
                  alt={src.name}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </button>
            ))}
          </div>
        </div>

        {/* Step 3: Signature (optional) */}
        <div className="bg-white border border-[#E4E4E7] rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="min-w-0">
            <h3 className="text-xs font-semibold text-[#18181B] inline-flex items-center gap-1.5">
              <PenLine className="w-4 h-4 text-[#2563EB]" />
              3. Signature Photo (Optional)
            </h3>
            <p className="text-[11px] text-[#71717A] mt-0.5">
              {sigFile
                ? `Added: ${sigFile.name} — auto-cleaned to transparent PNG & ≤${preset.signatureMaxKb} KB JPG`
                : `Auto-removes paper background & compresses to ≤${preset.signatureMaxKb} KB`}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {sigFile && (
              <button
                type="button"
                onClick={() => setSigFile(null)}
                className="px-2.5 py-2 text-[11px] font-medium text-[#71717A] hover:text-[#991B1B] cursor-pointer"
              >
                Remove
              </button>
            )}
            <button
              type="button"
              onClick={() => sigInputRef.current?.click()}
              className="px-3.5 py-2 min-h-[40px] text-xs font-medium border border-[#E4E4E7] hover:bg-[#F4F4F5] rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              {sigFile ? 'Replace' : 'Add Signature'}
            </button>
          </div>
        </div>

        {/* Step 4: Supporting Documents PDF (optional) */}
        <div className="bg-white border border-[#E4E4E7] rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="min-w-0">
            <h3 className="text-xs font-semibold text-[#18181B] inline-flex items-center gap-1.5">
              <FileText className="w-4 h-4 text-[#2563EB]" />
              4. Supporting Document Photos (Optional)
            </h3>
            <p className="text-[11px] text-[#71717A] mt-0.5">
              {docFiles.length > 0
                ? `${docFiles.length} photo(s) queued — merged into one ${preset.pdfPageSize.toUpperCase()} PDF inside the ZIP`
                : `ID scans, certificates, or receipts merged into a single ${preset.pdfPageSize.toUpperCase()} PDF`}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {docFiles.length > 0 && (
              <button
                type="button"
                onClick={() => setDocFiles([])}
                className="px-2.5 py-2 text-[11px] font-medium text-[#71717A] hover:text-[#991B1B] cursor-pointer"
              >
                Clear
              </button>
            )}
            <button
              type="button"
              onClick={() => docInputRef.current?.click()}
              className="px-3.5 py-2 min-h-[40px] text-xs font-medium border border-[#E4E4E7] hover:bg-[#F4F4F5] rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              Add Pages
            </button>
          </div>
        </div>

        {/* Export Checklist Summary */}
        {lastSummary && (
          <div className="bg-[#F0FDF4] border border-[#BBF7D0] rounded-xl p-5 space-y-2">
            <div className="text-xs font-semibold text-[#166534] inline-flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4" />
              Downloaded {lastSummary.filename}
            </div>
            <ul className="space-y-1 text-[11px] font-mono text-[#166534]">
              {lastSummary.lines.map((line) => (
                <li key={line}>• {line}</li>
              ))}
            </ul>
          </div>
        )}
      </section>
    </div>
  );
};
