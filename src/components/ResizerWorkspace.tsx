import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Code2,
  Crosshair,
  Download,
  FileCode2,
  FolderArchive,
  ImagePlus,
  Layers,
  Lock,
  Maximize2,
  Plus,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { User } from 'firebase/auth';
import { AccountEntitlementStatus } from '../types/pricing';
import {
  ContainBackdrop,
  DEFAULT_WATERMARK_CONFIG,
  DimensionTarget,
  FitMode,
  OutputFormat,
  ResizedOutput,
  SourceImageItem,
  WatermarkConfig,
} from '../types/studio';
import {
  computeRatioLabel,
  downloadMultiSourceBatchZip,
  downloadOutputsAsZip,
  formatBytes,
  loadImageElement,
  resizeImageToTarget,
  triggerSingleDownload,
} from '../utils/imageResizer';
import {
  prepareOutputsAsHtmlDocument,
  triggerHtmlDownload,
} from '../utils/htmlExport';
import { HtmlExportModal } from './HtmlExportModal';

interface ResizerWorkspaceProps {
  sources: SourceImageItem[];
  activeSourceId: string;
  onSelectSource: (id: string) => void;
  onUploadFiles: (files: FileList | File[]) => void;
  onUpdateFocalPoint: (id: string, focalPoint: { x: number; y: number }) => void;
  onRemoveSource: (id: string) => void;
  targets: DimensionTarget[];
  onToggleTarget: (id: string) => void;
  onToggleCategory: (category: DimensionTarget['category'], enable: boolean) => void;
  onAddCustomTarget: (width: number, height: number, label: string) => void;
  onDeleteCustomTarget: (id: string) => void;
  onNavigateGenerator: () => void;
  authUser: User | null;
  entitlements: AccountEntitlementStatus;
  onUsageUpdated: (usage: {
    hostedLinksUsed: number;
    hostedLinksLimit: number;
    hostedLinksRemaining: number;
    planName?: string;
  }) => void;
  onNavigatePricing: () => void;
}

export const ResizerWorkspace: React.FC<ResizerWorkspaceProps> = ({
  sources,
  activeSourceId,
  onSelectSource,
  onUploadFiles,
  onUpdateFocalPoint,
  onRemoveSource,
  targets,
  onToggleTarget,
  onToggleCategory,
  onAddCustomTarget,
  onDeleteCustomTarget,
  onNavigateGenerator,
  authUser,
  entitlements,
  onUsageUpdated,
  onNavigatePricing,
}) => {
  const [fitMode, setFitMode] = useState<FitMode>('cover');
  const [backdrop, setBackdrop] = useState<ContainBackdrop>('white');
  const [format, setFormat] = useState<OutputFormat>('image/webp');
  const [quality, setQuality] = useState<number>(0.9);
  const [useMaxKb, setUseMaxKb] = useState<boolean>(false);
  const [maxKbInput, setMaxKbInput] = useState<string>('200');
  const [watermark, setWatermark] = useState<WatermarkConfig>(DEFAULT_WATERMARK_CONFIG);
  const [watermarkLogoImg, setWatermarkLogoImg] = useState<HTMLImageElement | null>(null);
  const [filenamePrefix, setFilenamePrefix] = useState<string>('');

  const [outputs, setOutputs] = useState<ResizedOutput[]>([]);
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [isZipping, setIsZipping] = useState<boolean>(false);
  const [isBatchZipping, setIsBatchZipping] = useState<boolean>(false);
  const [isDraggingOver, setIsDraggingOver] = useState<boolean>(false);
  const [customW, setCustomW] = useState<string>('1600');
  const [customH, setCustomH] = useState<string>('900');
  const [customLabel, setCustomLabel] = useState<string>('');
  const [inspectedOutput, setInspectedOutput] = useState<ResizedOutput | null>(null);
  const [htmlModalOutput, setHtmlModalOutput] = useState<ResizedOutput | null>(null);
  const [isExportingHtml, setIsExportingHtml] = useState<boolean>(false);
  const [resizeError, setResizeError] = useState<string | null>(null);
  const [upgradeNotice, setUpgradeNotice] = useState<{
    planLabel: string;
    message: string;
  } | null>(null);

  const tier = entitlements.entitlements;
  const customTargetCount = useMemo(
    () => targets.filter((t) => t.category === 'custom').length,
    [targets]
  );
  const effectiveFilenamePrefix = tier.allowCustomFilenamePrefix ? filenamePrefix : '';

  const fileInputRef = useRef<HTMLInputElement>(null);
  const logoInputRef = useRef<HTMLInputElement>(null);
  const focalStageRef = useRef<HTMLDivElement>(null);
  const isDraggingFocal = useRef<boolean>(false);
  const activeUrlsRef = useRef<string[]>([]);

  const activeSource = useMemo(
    () => sources.find((s) => s.id === activeSourceId) ?? sources[0],
    [sources, activeSourceId]
  );

  const enabledTargets = useMemo(
    () => targets.filter((t) => t.enabled),
    [targets]
  );

  const maxFileSizeKb = useMemo(() => {
    if (!useMaxKb || format === 'image/png') return null;
    const parsed = parseInt(maxKbInput, 10);
    return Number.isFinite(parsed) && parsed >= 10 ? parsed : null;
  }, [useMaxKb, maxKbInput, format]);

  // Load watermark logo element when logoUrl changes
  useEffect(() => {
    if (!watermark.logoUrl) {
      setWatermarkLogoImg(null);
      return;
    }
    let mounted = true;
    loadImageElement(watermark.logoUrl)
      .then((img) => {
        if (mounted) setWatermarkLogoImg(img);
      })
      .catch(() => {
        if (mounted) setWatermarkLogoImg(null);
      });
    return () => {
      mounted = false;
    };
  }, [watermark.logoUrl]);

  // Automatically resize active source image whenever controls change
  useEffect(() => {
    if (!activeSource || enabledTargets.length === 0) {
      activeUrlsRef.current.forEach((u) => URL.revokeObjectURL(u));
      activeUrlsRef.current = [];
      setOutputs([]);
      return;
    }

    let cancelled = false;
    setIsProcessing(true);
    setResizeError(null);

    const runAutoResize = async () => {
      try {
        const img = await loadImageElement(activeSource.url);
        if (cancelled) return;

        const results: ResizedOutput[] = [];
        for (const target of enabledTargets) {
          if (cancelled) break;
          const res = await resizeImageToTarget(img, activeSource, target, {
            fitMode,
            backdrop,
            format,
            quality,
            maxFileSizeKb,
            watermark,
            watermarkLogoImg,
          });
          results.push(res);
        }

        if (cancelled) {
          results.forEach((r) => URL.revokeObjectURL(r.url));
          return;
        }

        activeUrlsRef.current.forEach((u) => URL.revokeObjectURL(u));
        activeUrlsRef.current = results.map((r) => r.url);
        setOutputs(results);
      } catch (err) {
        if (!cancelled) {
          setResizeError(err instanceof Error ? err.message : 'Unable to resize this image.');
        }
      } finally {
        if (!cancelled) {
          setIsProcessing(false);
        }
      }
    };

    runAutoResize();

    return () => {
      cancelled = true;
    };
  }, [
    activeSource,
    enabledTargets,
    fitMode,
    backdrop,
    format,
    quality,
    maxFileSizeKb,
    watermark,
    watermarkLogoImg,
  ]);

  useEffect(() => {
    return () => {
      activeUrlsRef.current.forEach((u) => URL.revokeObjectURL(u));
    };
  }, []);

  const handleFocalInteraction = (clientX: number, clientY: number) => {
    if (!focalStageRef.current || !activeSource) return;
    const rect = focalStageRef.current.getBoundingClientRect();
    const x = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    const y = Math.max(0, Math.min(1, (clientY - rect.top) / rect.height));
    onUpdateFocalPoint(activeSource.id, { x, y });
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDraggingOver(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      onUploadFiles(e.dataTransfer.files);
    }
  };

  const handleAddCustom = (e: React.FormEvent) => {
    e.preventDefault();
    if (tier.maxCustomTargets !== -1 && customTargetCount >= tier.maxCustomTargets) {
      setUpgradeNotice({
        planLabel: 'Creator',
        message: `${entitlements.planName} includes up to ${tier.maxCustomTargets} custom dimensions. Upgrade to Creator ($9/mo) for unlimited custom targets.`,
      });
      return;
    }
    const w = parseInt(customW, 10);
    const h = parseInt(customH, 10);
    if (!Number.isFinite(w) || !Number.isFinite(h) || w < 16 || h < 16 || w > 8192 || h > 8192) {
      return;
    }
    const label = customLabel.trim() || `Custom ${w}×${h}`;
    setUpgradeNotice(null);
    onAddCustomTarget(w, h, label);
    setCustomLabel('');
  };

  const handleZipExport = async () => {
    if (outputs.length === 0 || !activeSource) return;
    setIsZipping(true);
    try {
      await downloadOutputsAsZip(outputs, activeSource.name, effectiveFilenamePrefix);
    } finally {
      setIsZipping(false);
    }
  };

  const handleHtmlBundleExport = async () => {
    if (outputs.length === 0 || !activeSource) return;
    setIsExportingHtml(true);
    try {
      const { html, filename } = await prepareOutputsAsHtmlDocument(
        outputs,
        activeSource.name,
        effectiveFilenamePrefix
      );
      triggerHtmlDownload(html, filename);
    } finally {
      setIsExportingHtml(false);
    }
  };

  const handleAllSourcesZipExport = async () => {
    if (sources.length === 0 || enabledTargets.length === 0) return;
    if (!tier.allowMultiSourceBatchZip) {
      setUpgradeNotice({
        planLabel: 'Pro Studio',
        message:
          'Multi-photo batch ZIP delivery is included on Pro Studio ($24/mo) and Agency. Single-photo Download All remains free.',
      });
      return;
    }
    setIsBatchZipping(true);
    try {
      await downloadMultiSourceBatchZip(sources, targets, {
        fitMode,
        backdrop,
        format,
        quality,
        maxFileSizeKb,
        watermark,
        watermarkLogoImg,
        prefix: effectiveFilenamePrefix,
      });
    } finally {
      setIsBatchZipping(false);
    }
  };

  const handleUploadWatermarkLogo = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const url = URL.createObjectURL(file);
    setWatermark((prev) => ({
      ...prev,
      logoUrl: url,
      mode: prev.mode === 'none' ? 'corner' : prev.mode,
    }));
    e.target.value = '';
  };

  const handleLogoButtonClick = () => {
    if (!tier.allowLogoWatermark) {
      setUpgradeNotice({
        planLabel: 'Creator',
        message:
          'Custom logo PNG watermarks are included on Creator ($9/mo) and above. Text corner watermarks remain free.',
      });
      return;
    }
    logoInputRef.current?.click();
  };

  const totalOutputBytes = outputs.reduce((acc, item) => acc + item.byteSize, 0);

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-5 sm:py-8">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
        {/* Left Configuration Column */}
        <aside className="lg:col-span-4 space-y-6">
          {/* Upload / Source Drop Zone */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDraggingOver(true);
            }}
            onDragLeave={() => setIsDraggingOver(false)}
            onDrop={handleDrop}
            className={`border rounded-xl p-5 transition-colors bg-white ${
              isDraggingOver
                ? 'border-[#2563EB] bg-[#2563EB]/5'
                : 'border-[#E4E4E7]'
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*,.heic,.heif"
              multiple
              className="hidden"
              onChange={(e) => {
                if (e.target.files && e.target.files.length > 0) {
                  onUploadFiles(e.target.files);
                  e.target.value = '';
                }
              }}
            />
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="text-sm font-semibold text-[#18181B]">
                  Source Image Queue
                </h2>
                <p className="text-xs text-[#71717A] mt-1">
                  Drop PNG, JPG, or WebP files to auto-resize into every selected dimension.
                </p>
              </div>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="px-3.5 py-2 text-xs font-medium bg-[#2563EB] text-white rounded-lg hover:bg-[#1D4ED8] transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                Add Files
              </button>
            </div>

            <div className="mt-4 grid grid-cols-3 gap-2.5">
              {sources.map((src) => {
                const isActive = src.id === activeSource?.id;
                return (
                  <div key={src.id} className="relative group">
                    <button
                      type="button"
                      onClick={() => onSelectSource(src.id)}
                      className={`w-full text-left rounded-lg overflow-hidden border transition-colors cursor-pointer ${
                        isActive
                          ? 'border-[#2563EB] ring-2 ring-[#2563EB]/20'
                          : 'border-[#E4E4E7] hover:border-[#A1A1AA]'
                      }`}
                    >
                      <div className="aspect-[4/3] bg-[#F4F4F5] overflow-hidden">
                        <img
                          src={src.url}
                          alt={src.name}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <div className="px-2 py-1.5 bg-white">
                        <p className="text-[11px] font-medium text-[#18181B] truncate">
                          {src.name}
                        </p>
                        <p className="text-[10px] text-[#71717A] font-mono tabular-nums">
                          {src.width}×{src.height}
                        </p>
                      </div>
                    </button>
                    {sources.length > 1 && (
                      <button
                        type="button"
                        onClick={() => onRemoveSource(src.id)}
                        title="Remove image"
                        className="opacity-100 md:opacity-0 md:group-hover:opacity-100 focus:opacity-100 absolute top-1.5 right-1.5 w-7 h-7 rounded-md bg-white/95 text-[#52525B] hover:text-[#DC2626] flex items-center justify-center border border-[#E4E4E7] transition-opacity cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Framing, Compression & Watermark Controls */}
          <div className="bg-white border border-[#E4E4E7] rounded-xl p-5 space-y-5">
            <div>
              <h2 className="text-sm font-semibold text-[#18181B]">
                Framing &amp; Studio Export
              </h2>
              <p className="text-xs text-[#71717A] mt-0.5">
                All active outputs recalculate automatically as you adjust settings.
              </p>
            </div>

            {/* Fit Mode */}
            <div>
              <label className="block text-xs font-medium text-[#3F3F46] mb-2">
                Resize Behavior
              </label>
              <div className="grid grid-cols-3 gap-1 p-1 bg-[#F4F4F5] rounded-lg">
                {(['cover', 'contain', 'stretch'] as FitMode[]).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setFitMode(mode)}
                    className={`py-1.5 px-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      fitMode === mode
                        ? 'bg-white text-[#18181B] shadow-xs'
                        : 'text-[#52525B] hover:text-[#18181B]'
                    }`}
                  >
                    {mode === 'cover' ? 'Smart Crop' : mode === 'contain' ? 'Fit Matte' : 'Stretch'}
                  </button>
                ))}
              </div>
            </div>

            {/* Interactive Focal Anchor */}
            {fitMode === 'cover' && activeSource && (
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-medium text-[#3F3F46] inline-flex items-center gap-1.5">
                    <Crosshair className="w-3.5 h-3.5 text-[#2563EB]" />
                    Focal Anchor
                  </span>
                  <button
                    type="button"
                    onClick={() => onUpdateFocalPoint(activeSource.id, { x: 0.5, y: 0.5 })}
                    className="text-[11px] font-mono tabular-nums text-[#71717A] hover:text-[#18181B] cursor-pointer"
                  >
                    {Math.round(activeSource.focalPoint.x * 100)}%,{' '}
                    {Math.round(activeSource.focalPoint.y * 100)}% · Reset
                  </button>
                </div>
                <div
                  ref={focalStageRef}
                  onPointerDown={(e) => {
                    isDraggingFocal.current = true;
                    e.currentTarget.setPointerCapture(e.pointerId);
                    handleFocalInteraction(e.clientX, e.clientY);
                  }}
                  onPointerMove={(e) => {
                    if (isDraggingFocal.current) {
                      handleFocalInteraction(e.clientX, e.clientY);
                    }
                  }}
                  onPointerUp={() => {
                    isDraggingFocal.current = false;
                  }}
                  onPointerCancel={() => {
                    isDraggingFocal.current = false;
                  }}
                  className="relative rounded-lg overflow-hidden border border-[#E4E4E7] bg-[#F4F4F5] cursor-crosshair select-none touch-none"
                >
                  <img
                    src={activeSource.url}
                    alt="Focal point selector"
                    referrerPolicy="no-referrer"
                    draggable={false}
                    className="w-full max-h-44 object-contain mx-auto block pointer-events-none"
                  />
                  <div
                    style={{
                      left: `${activeSource.focalPoint.x * 100}%`,
                      top: `${activeSource.focalPoint.y * 100}%`,
                    }}
                    className="absolute -translate-x-1/2 -translate-y-1/2 pointer-events-none"
                  >
                    <div className="w-7 h-7 rounded-full border-2 border-white shadow-md flex items-center justify-center bg-[#2563EB]/30">
                      <div className="w-2 h-2 rounded-full bg-[#2563EB] ring-2 ring-white" />
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Backdrop option for Fit Matte */}
            {fitMode === 'contain' && (
              <div>
                <label className="block text-xs font-medium text-[#3F3F46] mb-2">
                  Matte Fill Backdrop
                </label>
                <div className="grid grid-cols-4 gap-1 p-1 bg-[#F4F4F5] rounded-lg">
                  {(['white', 'black', 'blur', 'transparent'] as ContainBackdrop[]).map((bg) => (
                    <button
                      key={bg}
                      type="button"
                      onClick={() => setBackdrop(bg)}
                      className={`py-1.5 px-2 text-xs font-medium rounded-md transition-colors capitalize whitespace-nowrap shrink-0 cursor-pointer ${
                        backdrop === bg
                          ? 'bg-white text-[#18181B] shadow-xs'
                          : 'text-[#52525B] hover:text-[#18181B]'
                      }`}
                    >
                      {bg === 'transparent' ? 'Alpha' : bg}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Format, Quality & Target KB Limit */}
            <div className="pt-3 border-t border-[#F4F4F5] space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-[#3F3F46] mb-2">
                  Output Format
                </label>
                <div className="grid grid-cols-3 gap-1 p-1 bg-[#F4F4F5] rounded-lg">
                  {[
                    { value: 'image/webp' as OutputFormat, label: 'WebP' },
                    { value: 'image/jpeg' as OutputFormat, label: 'JPEG' },
                    { value: 'image/png' as OutputFormat, label: 'PNG' },
                  ].map((item) => (
                    <button
                      key={item.value}
                      type="button"
                      onClick={() => setFormat(item.value)}
                      className={`py-1.5 px-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        format === item.value
                          ? 'bg-white text-[#18181B] shadow-xs'
                          : 'text-[#52525B] hover:text-[#18181B]'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>

              {format !== 'image/png' && (
                <>
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label htmlFor="quality-slider" className="text-xs font-medium text-[#3F3F46]">
                        Compression Quality
                      </label>
                      <span className="text-xs font-mono tabular-nums text-[#52525B]">
                        {Math.round(quality * 100)}%
                      </span>
                    </div>
                    <input
                      id="quality-slider"
                      type="range"
                      min={0.4}
                      max={1}
                      step={0.05}
                      value={quality}
                      onChange={(e) => setQuality(parseFloat(e.target.value))}
                      className="w-full accent-[#2563EB] cursor-pointer"
                    />
                  </div>

                  {/* Exact File-Size Cap (KB) */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <button
                        type="button"
                        onClick={() => setUseMaxKb((v) => !v)}
                        className="inline-flex items-center gap-2 text-xs font-medium text-[#3F3F46] cursor-pointer"
                      >
                        <span
                          className={`w-4 h-4 rounded border flex items-center justify-center transition-colors ${
                            useMaxKb
                              ? 'bg-[#2563EB] border-[#2563EB] text-white'
                              : 'border-[#D4D4D8] bg-white'
                          }`}
                        >
                          {useMaxKb && <Check className="w-3 h-3 stroke-[2.5]" />}
                        </span>
                        Cap File Size (Portal / Visa Limit)
                      </button>
                      {useMaxKb && (
                        <span className="text-[11px] font-mono tabular-nums text-[#2563EB]">
                          ≤ {maxKbInput || '200'} KB
                        </span>
                      )}
                    </div>

                    {useMaxKb && (
                      <div className="flex items-center gap-1.5">
                        {['100', '200', '500', '1000'].map((preset) => (
                          <button
                            key={preset}
                            type="button"
                            onClick={() => setMaxKbInput(preset)}
                            className={`px-2 py-1 text-[11px] font-mono tabular-nums rounded-md border transition-colors cursor-pointer ${
                              maxKbInput === preset
                                ? 'border-[#2563EB] bg-[#2563EB]/10 text-[#1D4ED8]'
                                : 'border-[#E4E4E7] text-[#52525B] hover:border-[#A1A1AA]'
                            }`}
                          >
                            {preset}KB
                          </button>
                        ))}
                        <input
                          type="number"
                          min={15}
                          max={5000}
                          value={maxKbInput}
                          onChange={(e) => setMaxKbInput(e.target.value)}
                          aria-label="Custom max KB"
                          className="w-20 px-2 py-1 text-xs font-mono tabular-nums border border-[#E4E4E7] rounded-md bg-[#FAFAFA] focus:bg-white focus:outline-none focus:border-[#2563EB]"
                        />
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>

            {/* Studio Watermark / Proofing Stamp */}
            <div className="pt-3 border-t border-[#F4F4F5] space-y-3">
              <div className="flex items-center justify-between">
                <label className="text-xs font-medium text-[#3F3F46]">
                  Client Proof Watermark
                </label>
                <span className="text-[11px] font-mono text-[#71717A] capitalize">
                  {watermark.mode}
                </span>
              </div>

              <div className="grid grid-cols-3 gap-1 p-1 bg-[#F4F4F5] rounded-lg">
                {(['none', 'corner', 'tiled'] as WatermarkConfig['mode'][]).map((mode) => {
                  const locked = mode === 'tiled' && !tier.allowTiledWatermark;
                  return (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => {
                        if (locked) {
                          setUpgradeNotice({
                            planLabel: 'Creator',
                            message:
                              'Tiled full-image watermarks are included on Creator ($9/mo) and above. Corner text watermarks are free.',
                          });
                          return;
                        }
                        setUpgradeNotice(null);
                        setWatermark((prev) => ({ ...prev, mode }));
                      }}
                      className={`py-1.5 px-2 text-xs font-medium rounded-md transition-colors capitalize whitespace-nowrap shrink-0 cursor-pointer inline-flex items-center justify-center gap-1 ${
                        watermark.mode === mode
                          ? 'bg-white text-[#18181B] shadow-xs'
                          : 'text-[#52525B] hover:text-[#18181B]'
                      }`}
                    >
                      {locked && <Lock className="w-3 h-3 text-[#A1A1AA]" />}
                      {mode === 'none' ? 'Off' : mode}
                    </button>
                  );
                })}
              </div>

              {watermark.mode !== 'none' && (
                <div className="space-y-3 pt-1">
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={watermark.text}
                      onChange={(e) =>
                        setWatermark((prev) => ({ ...prev, text: e.target.value }))
                      }
                      placeholder="© Studio Proof"
                      aria-label="Watermark text"
                      className="flex-1 min-w-0 px-2.5 py-1.5 text-xs border border-[#E4E4E7] rounded-lg bg-[#FAFAFA] focus:bg-white focus:outline-none focus:border-[#2563EB]"
                    />
                    <input
                      ref={logoInputRef}
                      type="file"
                      accept="image/png,image/webp,image/svg+xml"
                      className="hidden"
                      onChange={handleUploadWatermarkLogo}
                    />
                    <button
                      type="button"
                      onClick={handleLogoButtonClick}
                      className="px-2.5 py-1.5 text-xs font-medium bg-[#F4F4F5] hover:bg-[#E4E4E7] text-[#18181B] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer inline-flex items-center gap-1"
                    >
                      {!tier.allowLogoWatermark && <Lock className="w-3 h-3 text-[#71717A]" />}
                      {watermark.logoUrl ? 'Change Logo' : 'Logo PNG'}
                    </button>
                    {watermark.logoUrl && (
                      <button
                        type="button"
                        onClick={() =>
                          setWatermark((prev) => ({ ...prev, logoUrl: null }))
                        }
                        title="Clear logo"
                        className="px-2 py-1.5 text-xs text-[#71717A] hover:text-[#DC2626] border border-[#E4E4E7] rounded-lg cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-3 items-center">
                    <div>
                      <div className="flex justify-between text-[11px] text-[#52525B] mb-1">
                        <span>Opacity</span>
                        <span className="font-mono tabular-nums">
                          {Math.round(watermark.opacity * 100)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0.1}
                        max={0.85}
                        step={0.05}
                        value={watermark.opacity}
                        onChange={(e) =>
                          setWatermark((prev) => ({
                            ...prev,
                            opacity: parseFloat(e.target.value),
                          }))
                        }
                        className="w-full accent-[#2563EB] cursor-pointer"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-1 p-1 bg-[#F4F4F5] rounded-lg">
                      {(['light', 'dark'] as const).map((tone) => (
                        <button
                          key={tone}
                          type="button"
                          onClick={() => setWatermark((prev) => ({ ...prev, tone }))}
                          className={`py-1 text-[11px] font-medium rounded-md capitalize cursor-pointer ${
                            watermark.tone === tone
                              ? 'bg-white text-[#18181B] shadow-xs'
                              : 'text-[#52525B]'
                          }`}
                        >
                          {tone}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Dimension Presets & Custom Adder */}
          <div className="bg-white border border-[#E4E4E7] rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-[#18181B]">
                Target Dimensions
              </h2>
              <span className="text-xs font-mono tabular-nums text-[#71717A]">
                {enabledTargets.length} / {targets.length} active
              </span>
            </div>

            {(['social', 'web', 'print', 'icons', 'custom'] as const).map((cat) => {
              const items = targets.filter((t) => t.category === cat);
              if (items.length === 0) return null;
              const allEnabled = items.every((t) => t.enabled);
              const catTitle =
                cat === 'social'
                  ? 'Social Channels'
                  : cat === 'web'
                  ? 'Web & Editorial'
                  : cat === 'print'
                  ? 'Studio Print (300 DPI)'
                  : cat === 'icons'
                  ? 'App Icons'
                  : 'Custom Sizes';

              return (
                <div key={cat} className="pt-3 border-t border-[#F4F4F5] first:pt-0 first:border-t-0">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-semibold text-[#52525B]">
                      {catTitle}
                    </span>
                    <button
                      type="button"
                      onClick={() => onToggleCategory(cat, !allEnabled)}
                      className="text-[11px] font-medium text-[#2563EB] hover:text-[#1D4ED8] cursor-pointer"
                    >
                      {allEnabled ? 'Clear' : 'Select All'}
                    </button>
                  </div>
                  <div className="space-y-1">
                    {items.map((target) => (
                      <div
                        key={target.id}
                        className="flex items-center justify-between gap-2 min-h-[40px] py-1.5 px-2 rounded-lg hover:bg-[#FAFAFA] transition-colors"
                      >
                        <button
                          type="button"
                          onClick={() => onToggleTarget(target.id)}
                          className="flex items-center gap-2.5 flex-1 min-w-0 text-left cursor-pointer"
                        >
                          <span
                            className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 transition-colors ${
                              target.enabled
                                ? 'bg-[#2563EB] border-[#2563EB] text-white'
                                : 'border-[#D4D4D8] bg-white'
                            }`}
                          >
                            {target.enabled && <Check className="w-3 h-3 stroke-[2.5]" />}
                          </span>
                          <span className="text-xs font-medium text-[#18181B] truncate">
                            {target.label}
                          </span>
                        </button>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="text-[11px] font-mono tabular-nums text-[#71717A]">
                            {target.width}×{target.height}
                          </span>
                          {cat === 'custom' && (
                            <button
                              type="button"
                              onClick={() => onDeleteCustomTarget(target.id)}
                              title="Delete custom size"
                              className="text-[#A1A1AA] hover:text-[#DC2626] cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}

            {/* Add Custom Dimension Form */}
            <form onSubmit={handleAddCustom} className="pt-4 border-t border-[#F4F4F5] space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <label className="block text-xs font-semibold text-[#52525B]">
                  Add Custom Dimension
                </label>
                {tier.maxCustomTargets !== -1 && (
                  <span className="text-[11px] font-mono tabular-nums text-[#71717A]">
                    {customTargetCount} / {tier.maxCustomTargets} free
                  </span>
                )}
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="number"
                  min={16}
                  max={8192}
                  value={customW}
                  onChange={(e) => setCustomW(e.target.value)}
                  placeholder="Width"
                  aria-label="Custom width in pixels"
                  className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums border border-[#E4E4E7] rounded-lg bg-[#FAFAFA] focus:bg-white focus:outline-none focus:border-[#2563EB]"
                />
                <input
                  type="number"
                  min={16}
                  max={8192}
                  value={customH}
                  onChange={(e) => setCustomH(e.target.value)}
                  placeholder="Height"
                  aria-label="Custom height in pixels"
                  className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums border border-[#E4E4E7] rounded-lg bg-[#FAFAFA] focus:bg-white focus:outline-none focus:border-[#2563EB]"
                />
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={customLabel}
                  onChange={(e) => setCustomLabel(e.target.value)}
                  placeholder="Preset name (optional)"
                  aria-label="Custom preset name"
                  className="flex-1 min-w-0 px-2.5 py-1.5 text-xs border border-[#E4E4E7] rounded-lg bg-[#FAFAFA] focus:bg-white focus:outline-none focus:border-[#2563EB]"
                />
                <button
                  type="submit"
                  className="px-3 py-1.5 text-xs font-medium bg-[#18181B] text-white rounded-lg hover:bg-[#27272A] transition-colors inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {tier.maxCustomTargets !== -1 && customTargetCount >= tier.maxCustomTargets ? (
                    <Lock className="w-3.5 h-3.5" />
                  ) : (
                    <Plus className="w-3.5 h-3.5" />
                  )}
                  Add
                </button>
              </div>
            </form>
          </div>
        </aside>

        {/* Main Auto-Resized Grid Area */}
        <section className="lg:col-span-8 space-y-6">
          {/* Summary & Batch Export Header */}
          <div className="bg-white border border-[#E4E4E7] rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="min-w-0">
                <h1 className="text-lg font-semibold text-[#18181B] truncate">
                  {activeSource ? activeSource.name : 'No Source Selected'}
                </h1>
                {activeSource && (
                  <div className="flex flex-wrap items-center gap-2 text-xs text-[#71717A] mt-1 font-mono tabular-nums">
                    <span>
                      Source {activeSource.width} × {activeSource.height} px
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>Ratio {computeRatioLabel(activeSource.width, activeSource.height)}</span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {outputs.length} {outputs.length === 1 ? 'output' : 'outputs'} ({formatBytes(totalOutputBytes)})
                    </span>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={onNavigateGenerator}
                  className="px-3.5 py-2 text-xs font-medium text-[#52525B] bg-[#F4F4F5] hover:bg-[#E4E4E7] rounded-lg transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5 text-[#71717A]" />
                  AI Create (Soon)
                </button>
                {sources.length > 1 && enabledTargets.length > 0 && (
                  <button
                    type="button"
                    disabled={isBatchZipping || isProcessing}
                    onClick={handleAllSourcesZipExport}
                    className="px-3.5 py-2 text-xs font-medium text-[#18181B] border border-[#E4E4E7] bg-white hover:bg-[#FAFAFA] disabled:opacity-50 rounded-lg transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {tier.allowMultiSourceBatchZip ? (
                      <Layers className="w-3.5 h-3.5 text-[#2563EB]" />
                    ) : (
                      <Lock className="w-3.5 h-3.5 text-[#71717A]" />
                    )}
                    {isBatchZipping
                      ? 'Batching...'
                      : `Export All ${sources.length} Photos`}
                  </button>
                )}
                <button
                  type="button"
                  disabled={outputs.length === 0 || isExportingHtml || isProcessing}
                  onClick={handleHtmlBundleExport}
                  className="px-3.5 py-2 text-xs font-medium text-[#18181B] border border-[#E4E4E7] bg-white hover:bg-[#FAFAFA] disabled:opacity-50 rounded-lg transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <FileCode2 className="w-3.5 h-3.5 text-[#2563EB]" />
                  {isExportingHtml ? 'Building HTML...' : 'Export HTML'}
                </button>
                <button
                  type="button"
                  disabled={outputs.length === 0 || isZipping || isProcessing}
                  onClick={handleZipExport}
                  className="px-4 py-2 text-xs font-medium bg-[#2563EB] text-white rounded-lg hover:bg-[#1D4ED8] disabled:opacity-50 disabled:cursor-not-allowed transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <FolderArchive className="w-3.5 h-3.5" />
                  {isZipping ? 'Packaging ZIP...' : `Download All (${outputs.length})`}
                </button>
              </div>
            </div>

            {/* Batch Naming & Automatic EXIF Strip Assurance */}
            <div className="pt-3.5 border-t border-[#F4F4F5] flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-2.5 flex-1 min-w-[220px] max-w-sm">
                <label
                  htmlFor="batch-prefix"
                  className="text-xs font-medium text-[#52525B] whitespace-nowrap shrink-0 inline-flex items-center gap-1"
                >
                  {!tier.allowCustomFilenamePrefix && <Lock className="w-3 h-3 text-[#71717A]" />}
                  Batch Prefix
                </label>
                <input
                  id="batch-prefix"
                  type="text"
                  readOnly={!tier.allowCustomFilenamePrefix}
                  value={effectiveFilenamePrefix}
                  onFocus={() => {
                    if (!tier.allowCustomFilenamePrefix) {
                      setUpgradeNotice({
                        planLabel: 'Creator',
                        message:
                          'Custom batch filename prefixes are included on Creator ($9/mo) and above.',
                      });
                    }
                  }}
                  onChange={(e) => {
                    if (tier.allowCustomFilenamePrefix) {
                      setFilenamePrefix(e.target.value);
                    }
                  }}
                  placeholder={
                    tier.allowCustomFilenamePrefix
                      ? 'e.g. client-session-01'
                      : 'Creator+ feature'
                  }
                  className={`flex-1 min-w-0 px-2.5 py-1.5 text-xs font-mono border border-[#E4E4E7] rounded-lg bg-[#FAFAFA] focus:outline-none ${
                    tier.allowCustomFilenamePrefix
                      ? 'focus:bg-white focus:border-[#2563EB]'
                      : 'text-[#71717A] cursor-pointer'
                  }`}
                />
              </div>
              <div className="inline-flex items-center gap-1.5 text-xs text-[#52525B]">
                <ShieldCheck className="w-4 h-4 text-[#16A34A] shrink-0" />
                <span>EXIF, GPS &amp; camera serial metadata stripped automatically on export</span>
              </div>
            </div>
          </div>

          {upgradeNotice && (
            <div className="border border-[#BFDBFE] bg-[#EFF6FF] rounded-xl px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 text-xs text-[#1E3A8A]">
              <span>
                <strong>{upgradeNotice.planLabel} Plan Required:</strong> {upgradeNotice.message}
              </span>
              <div className="flex items-center gap-3 shrink-0">
                <button
                  type="button"
                  onClick={onNavigatePricing}
                  className="px-3.5 py-1.5 text-xs font-medium bg-[#2563EB] text-white hover:bg-[#1D4ED8] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                >
                  View Plans
                </button>
                <button
                  type="button"
                  onClick={() => setUpgradeNotice(null)}
                  aria-label="Dismiss upgrade notice"
                  className="text-[#64748B] hover:text-[#18181B] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {resizeError && (
            <div className="border border-[#FCA5A5] bg-[#FEF2F2] text-[#991B1B] rounded-xl p-4 text-xs">
              {resizeError}
            </div>
          )}

          {enabledTargets.length === 0 ? (
            <div className="bg-white border border-[#E4E4E7] rounded-xl p-12 text-center">
              <ImagePlus className="w-8 h-8 text-[#A1A1AA] mx-auto mb-3" />
              <h3 className="text-sm font-semibold text-[#18181B]">
                No Target Dimensions Selected
              </h3>
              <p className="text-xs text-[#71717A] mt-1 max-w-sm mx-auto">
                Select one or more social, web, print, or icon presets on the left to automatically generate resized variants.
              </p>
              <button
                type="button"
                onClick={() => onToggleCategory('social', true)}
                className="mt-4 px-4 py-2 text-xs font-medium bg-[#2563EB] text-white rounded-lg hover:bg-[#1D4ED8] transition-colors cursor-pointer"
              >
                Enable Social Media Pack
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {outputs.map((out) => {
                const dpiLabel =
                  out.printDpi !== undefined
                    ? out.printDpi >= 260
                      ? `Print Sharp · ${out.printDpi} DPI`
                      : out.printDpi >= 150
                      ? `Print Fair · ${out.printDpi} DPI`
                      : `Low Print Res · ${out.printDpi} DPI`
                    : null;

                return (
                  <article
                    key={out.targetId}
                    className="bg-white border border-[#E4E4E7] rounded-xl overflow-hidden flex flex-col"
                  >
                    <div className="checker-grid relative h-56 flex items-center justify-center p-4 overflow-hidden border-b border-[#E4E4E7]">
                      <img
                        src={out.url}
                        alt={`${out.label} (${out.width}×${out.height})`}
                        referrerPolicy="no-referrer"
                        className="max-w-full max-h-full object-contain shadow-sm rounded-[2px]"
                      />
                      <button
                        type="button"
                        onClick={() => setInspectedOutput(out)}
                        title="Inspect full preview"
                        className="absolute top-3 right-3 w-8 h-8 rounded-lg bg-white/95 border border-[#E4E4E7] text-[#3F3F46] hover:text-[#18181B] flex items-center justify-center transition-colors cursor-pointer"
                      >
                        <Maximize2 className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <div className="px-4 py-3.5 flex flex-wrap items-center justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <h3 className="text-sm font-semibold text-[#18181B] truncate">
                          {out.label}
                        </h3>
                        <div className="flex flex-wrap items-center gap-1.5 text-xs text-[#71717A] mt-0.5 font-mono tabular-nums">
                          <span>
                            {out.width} × {out.height}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{out.ratioLabel}</span>
                          <span aria-hidden="true">·</span>
                          <span>{formatBytes(out.byteSize)}</span>
                          {dpiLabel && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span
                                className={
                                  (out.printDpi ?? 0) >= 260
                                    ? 'text-[#16A34A]'
                                    : (out.printDpi ?? 0) >= 150
                                    ? 'text-[#D97706]'
                                    : 'text-[#DC2626]'
                                }
                              >
                                {dpiLabel}
                              </span>
                            </>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => setHtmlModalOutput(out)}
                          className="px-2.5 min-h-[38px] py-1.5 text-xs font-medium text-[#3F3F46] border border-[#E4E4E7] bg-white hover:bg-[#FAFAFA] hover:text-[#18181B] rounded-lg transition-colors inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          <Code2 className="w-3.5 h-3.5 text-[#2563EB]" />
                          HTML / Link
                        </button>
                        <button
                          type="button"
                          onClick={() => triggerSingleDownload(out, effectiveFilenamePrefix)}
                          className="px-3 min-h-[38px] py-1.5 text-xs font-medium text-[#18181B] bg-[#F4F4F5] hover:bg-[#2563EB] hover:text-white rounded-lg transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          <Download className="w-3.5 h-3.5" />
                          Save
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Lightbox Inspection Modal */}
      {inspectedOutput && (
        <div
          className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-6"
          onClick={() => setInspectedOutput(null)}
        >
          <div
            className="bg-white rounded-xl border border-[#E4E4E7] max-w-4xl w-full overflow-hidden shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 border-b border-[#E4E4E7] flex items-center justify-between gap-4">
              <div>
                <h3 className="text-sm font-semibold text-[#18181B]">
                  {inspectedOutput.label}
                </h3>
                <p className="text-xs text-[#71717A] font-mono tabular-nums">
                  {inspectedOutput.width} × {inspectedOutput.height} px · {inspectedOutput.ratioLabel} · {formatBytes(inspectedOutput.byteSize)}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => triggerSingleDownload(inspectedOutput, effectiveFilenamePrefix)}
                  className="px-3.5 py-1.5 text-xs font-medium bg-[#2563EB] text-white rounded-lg hover:bg-[#1D4ED8] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download
                </button>
                <button
                  type="button"
                  onClick={() => setInspectedOutput(null)}
                  className="w-8 h-8 rounded-lg border border-[#E4E4E7] flex items-center justify-center text-[#52525B] hover:text-[#18181B] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="checker-grid p-6 flex items-center justify-center max-h-[75vh] overflow-auto">
              <img
                src={inspectedOutput.url}
                alt={inspectedOutput.label}
                referrerPolicy="no-referrer"
                className="max-w-full max-h-[65vh] object-contain shadow-md"
              />
            </div>
          </div>
        </div>
      )}

      {/* HTML & Shareable Link Modal */}
      {htmlModalOutput && (
        <HtmlExportModal
          output={htmlModalOutput}
          filenamePrefix={effectiveFilenamePrefix}
          authUser={authUser}
          entitlements={entitlements}
          onUsageUpdated={onUsageUpdated}
          onNavigatePricing={onNavigatePricing}
          onClose={() => setHtmlModalOutput(null)}
        />
      )}
    </div>
  );
};
