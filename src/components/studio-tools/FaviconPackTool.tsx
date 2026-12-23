import React, { useMemo, useState } from 'react';
import { AppWindow, Check, Copy, Download } from 'lucide-react';
import { SourceImageItem } from '../../types/studio';
import { loadImageElement } from '../../utils/imageResizer';
import {
  buildFaviconHtmlSnippet,
  generateFaviconPackZip,
  sanitizeFileSlug,
  triggerBlobDownload,
} from '../../utils/studioTools';

interface FaviconPackToolProps {
  sources: SourceImageItem[];
  activeSource: SourceImageItem | undefined;
  onSelectSource: (id: string) => void;
}

const PREVIEW_SIZES = [16, 32, 48, 180, 192, 512];

export const FaviconPackTool: React.FC<FaviconPackToolProps> = ({
  sources,
  activeSource,
  onSelectSource,
}) => {
  const [appName, setAppName] = useState<string>('Dimension Studio');
  const [bgColor, setBgColor] = useState<string>('#FFFFFF');
  const [paddingPct, setPaddingPct] = useState<number>(6);
  const [rounded, setRounded] = useState<boolean>(true);
  const [copied, setCopied] = useState<boolean>(false);
  const [busy, setBusy] = useState<boolean>(false);

  const snippet = useMemo(() => buildFaviconHtmlSnippet(appName), [appName]);

  const handleCopySnippet = async () => {
    try {
      await navigator.clipboard.writeText(snippet);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard failures
    }
  };

  const handleDownloadPack = async () => {
    if (!activeSource) return;
    setBusy(true);
    try {
      const img = await loadImageElement(activeSource.url);
      const res = await generateFaviconPackZip(img, {
        appName,
        backgroundColor: bgColor,
        paddingPct,
        rounded,
      });
      triggerBlobDownload(res.zipBlob, `${sanitizeFileSlug(appName, 'favicon')}-icon-pack.zip`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
      <aside className="lg:col-span-4 bg-white border border-[#E4E4E7] rounded-xl p-5 space-y-5">
        <div>
          <h2 className="text-sm font-semibold text-[#18181B] inline-flex items-center gap-1.5">
            <AppWindow className="w-4 h-4 text-[#2563EB]" />
            Favicon &amp; Web App Icon Pack
          </h2>
          <p className="text-xs text-[#71717A] mt-0.5 leading-relaxed">
            Generate multi-size <code className="font-mono text-[11px]">favicon.ico</code>, Apple touch icons, PWA PNGs, manifest, and HTML tags in one ZIP.
          </p>
        </div>

        {sources.length > 0 && (
          <div>
            <label className="block text-xs font-medium text-[#3F3F46] mb-2">
              Source Logo / Icon
            </label>
            <div className="grid grid-cols-4 gap-2">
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
        )}

        <div>
          <label className="block text-xs font-medium text-[#3F3F46] mb-1.5">
            Web App Name
          </label>
          <input
            type="text"
            value={appName}
            onChange={(e) => setAppName(e.target.value)}
            placeholder="My Web App"
            className="w-full px-3 py-2 text-xs border border-[#E4E4E7] rounded-lg bg-[#FAFAFA] focus:bg-white focus:outline-none focus:border-[#2563EB]"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-[#3F3F46] mb-2">
            Icon Background
          </label>
          <div className="flex items-center gap-2">
            {['#FFFFFF', '#18181B', '#2563EB', '#F4F4F5', 'transparent'].map((col) => (
              <button
                key={col}
                type="button"
                onClick={() => setBgColor(col)}
                title={col}
                style={col === 'transparent' ? undefined : { backgroundColor: col }}
                className={`w-8 h-8 rounded-lg border cursor-pointer ${
                  col === 'transparent' ? 'checker-grid' : ''
                } ${
                  bgColor === col
                    ? 'border-[#2563EB] ring-2 ring-[#2563EB]/30'
                    : 'border-[#D4D4D8]'
                }`}
              />
            ))}
          </div>
        </div>

        <div>
          <div className="flex justify-between text-xs text-[#3F3F46] mb-1">
            <span>Inner Safe Padding</span>
            <span className="font-mono tabular-nums">{paddingPct}%</span>
          </div>
          <input
            type="range"
            min={0}
            max={22}
            value={paddingPct}
            onChange={(e) => setPaddingPct(parseInt(e.target.value, 10))}
            className="w-full accent-[#2563EB] cursor-pointer"
          />
        </div>

        <button
          type="button"
          onClick={() => setRounded((v) => !v)}
          className="flex items-center gap-2.5 text-xs font-medium text-[#3F3F46] w-full text-left cursor-pointer min-h-[36px]"
        >
          <span
            className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
              rounded
                ? 'bg-[#2563EB] border-[#2563EB] text-white'
                : 'border-[#D4D4D8]'
            }`}
          >
            {rounded && <Check className="w-3 h-3 stroke-[2.5]" />}
          </span>
          Rounded App Icon Corners
        </button>

        <button
          type="button"
          disabled={!activeSource || busy}
          onClick={() => void handleDownloadPack()}
          className="w-full min-h-[44px] px-4 py-2.5 text-xs font-semibold bg-[#2563EB] hover:bg-[#1D4ED8] text-white rounded-lg inline-flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer"
        >
          <Download className="w-4 h-4" />
          {busy ? 'Packaging Icons...' : 'Download Favicon Pack (.zip)'}
        </button>
      </aside>

      <section className="lg:col-span-8 bg-white border border-[#E4E4E7] rounded-xl overflow-hidden">
        <div className="px-5 sm:px-6 py-4 border-b border-[#E4E4E7]">
          <h3 className="text-sm font-semibold text-[#18181B]">
            Live Browser Tab &amp; Home Screen Preview
          </h3>
          <p className="text-xs text-[#71717A] mt-0.5">
            Includes favicon.ico (16/32/48), apple-touch-icon.png (180), PWA icons (192 &amp; 512), and site.webmanifest.
          </p>
        </div>

        <div className="p-5 sm:p-6 space-y-6">
          {/* Simulated Browser Tab */}
          <div className="bg-[#F4F4F5] p-4 rounded-xl border border-[#E4E4E7]">
            <div className="text-[11px] font-medium text-[#71717A] mb-2">
              Browser Tab Preview
            </div>
            <div className="inline-flex items-center gap-2 bg-white border border-[#E4E4E7] rounded-t-lg px-3.5 py-2 shadow-2xs max-w-full">
              {activeSource && (
                <div
                  style={{
                    backgroundColor: bgColor === 'transparent' ? 'transparent' : bgColor,
                    padding: `${Math.max(0, Math.round(paddingPct / 8))}px`,
                  }}
                  className={`w-4 h-4 overflow-hidden shrink-0 ${rounded ? 'rounded-[4px]' : ''}`}
                >
                  <img
                    src={activeSource.url}
                    alt="tab icon"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>
              )}
              <span className="text-xs font-medium text-[#18181B] truncate max-w-[180px]">
                {appName || 'My Web App'}
              </span>
            </div>
          </div>

          {/* All Included Sizes */}
          <div className="grid grid-cols-3 sm:grid-cols-6 gap-4">
            {PREVIEW_SIZES.map((sz) => {
              const displayPx = Math.min(68, Math.max(20, sz));
              return (
                <div
                  key={sz}
                  className="border border-[#E4E4E7] rounded-xl p-3 flex flex-col items-center justify-end gap-2 bg-[#FAFAFA]"
                >
                  <div className="h-[72px] flex items-center justify-center">
                    {activeSource && (
                      <div
                        style={{
                          width: `${displayPx}px`,
                          height: `${displayPx}px`,
                          backgroundColor: bgColor === 'transparent' ? 'transparent' : bgColor,
                          padding: `${Math.round((displayPx * paddingPct) / 100)}px`,
                          borderRadius: rounded ? `${Math.round(displayPx * 0.22)}px` : '0px',
                        }}
                        className={`overflow-hidden border border-[#E4E4E7] ${
                          bgColor === 'transparent' ? 'checker-grid' : ''
                        }`}
                      >
                        <img
                          src={activeSource.url}
                          alt={`${sz}px preview`}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      </div>
                    )}
                  </div>
                  <span className="text-[11px] font-mono text-[#52525B]">{sz}×{sz}</span>
                </div>
              );
            })}
          </div>

          {/* HTML Snippet */}
          <div className="border border-[#E4E4E7] rounded-xl overflow-hidden">
            <div className="px-4 py-2.5 bg-[#FAFAFA] border-b border-[#E4E4E7] flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-[#18181B]">
                Paste Into Your HTML &lt;head&gt;
              </span>
              <button
                type="button"
                onClick={() => void handleCopySnippet()}
                className="px-2.5 py-1 text-[11px] font-medium border border-[#E4E4E7] bg-white hover:bg-[#F4F4F5] rounded-md inline-flex items-center gap-1 cursor-pointer"
              >
                {copied ? <Check className="w-3 h-3 text-[#166534]" /> : <Copy className="w-3 h-3" />}
                {copied ? 'Copied' : 'Copy HTML'}
              </button>
            </div>
            <pre className="p-4 text-[11px] leading-relaxed font-mono text-[#27272A] bg-white overflow-x-auto">
              {snippet}
            </pre>
          </div>
        </div>
      </section>
    </div>
  );
};
