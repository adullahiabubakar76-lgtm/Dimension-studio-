import React, { useEffect, useState } from 'react';
import {
  Check,
  Code2,
  Copy,
  Download,
  ExternalLink,
  FileCode2,
  Link2,
  Loader2,
  X,
} from 'lucide-react';
import { User } from 'firebase/auth';
import { ResizedOutput } from '../types/studio';
import { AccountEntitlementStatus } from '../types/pricing';
import { buildOutputFilename, formatBytes } from '../utils/imageResizer';
import {
  blobToBase64,
  blobToDataUrl,
  buildImageTagSnippet,
  buildImageWithDownloadLinkSnippet,
  buildStandaloneHtmlPage,
  triggerHtmlDownload,
} from '../utils/htmlExport';

interface HtmlExportModalProps {
  output: ResizedOutput;
  filenamePrefix?: string;
  authUser: User | null;
  entitlements: AccountEntitlementStatus;
  onUsageUpdated: (usage: {
    hostedLinksUsed: number;
    hostedLinksLimit: number;
    hostedLinksRemaining: number;
    planName?: string;
  }) => void;
  onNavigatePricing: () => void;
  onClose: () => void;
}

export const HtmlExportModal: React.FC<HtmlExportModalProps> = ({
  output,
  filenamePrefix,
  authUser,
  entitlements,
  onUsageUpdated,
  onNavigatePricing,
  onClose,
}) => {
  const [dataUrl, setDataUrl] = useState<string>('');
  const [hostedLinks, setHostedLinks] = useState<{
    imageUrl: string;
    downloadUrl: string;
    filename: string;
  } | null>(null);
  const [isPublishing, setIsPublishing] = useState<boolean>(false);
  const [publishError, setPublishError] = useState<string | null>(null);
  const [quotaReached, setQuotaReached] = useState<boolean>(
    entitlements.hostedLinksUsed >= entitlements.hostedLinksLimit
  );
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const outputFilename = buildOutputFilename(output, filenamePrefix);

  useEffect(() => {
    let active = true;
    blobToDataUrl(output.blob)
      .then((url) => {
        if (active) setDataUrl(url);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [output]);

  const activeSrc = hostedLinks?.imageUrl || dataUrl;
  const activeDownloadHref = hostedLinks?.downloadUrl || dataUrl;

  const imgTagCode = activeSrc
    ? buildImageTagSnippet({
        src: activeSrc,
        width: output.width,
        height: output.height,
        alt: output.label,
      })
    : '';

  const htmlWithDownloadCode = activeSrc
    ? buildImageWithDownloadLinkSnippet({
        src: activeSrc,
        downloadHref: activeDownloadHref,
        filename: outputFilename,
        width: output.width,
        height: output.height,
        alt: output.label,
      })
    : '';

  const markdownCode = hostedLinks
    ? `![${output.label}](${hostedLinks.imageUrl})`
    : '';

  const copyText = async (key: string, text: string) => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      // Fallback ignored safely
    }
  };

  const handleGenerateHostedLink = async () => {
    if (isPublishing) return;
    setIsPublishing(true);
    setPublishError(null);
    try {
      const base64Data = await blobToBase64(output.blob);
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (authUser) {
        try {
          const idToken = await authUser.getIdToken();
          headers.Authorization = `Bearer ${idToken}`;
        } catch {
          // Proceed cleanly; server enforces guest limits if token cannot be attached
        }
      }

      const response = await fetch('/api/share-asset', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          base64Data,
          mimeType: output.format,
          filename: outputFilename,
        }),
      });
      const data = await response.json();
      if (data?.usage) {
        onUsageUpdated({
          hostedLinksUsed: Number(data.usage.hostedLinksUsed || 0),
          hostedLinksLimit: Number(data.usage.hostedLinksLimit || entitlements.hostedLinksLimit),
          hostedLinksRemaining: Number(data.usage.hostedLinksRemaining || 0),
          planName: typeof data.usage.planName === 'string' ? data.usage.planName : undefined,
        });
      }
      if (response.status === 429 && data?.code === 'QUOTA_EXCEEDED') {
        setQuotaReached(true);
        setPublishError(data.error || 'Monthly hosted link limit reached.');
        return;
      }
      if (!response.ok) {
        setPublishError(data.error || 'Could not generate hosted link.');
        return;
      }
      setQuotaReached(
        Boolean(
          data?.usage &&
            Number(data.usage.hostedLinksUsed) >= Number(data.usage.hostedLinksLimit)
        )
      );
      setHostedLinks({
        imageUrl: data.imageUrl,
        downloadUrl: data.downloadUrl,
        filename: data.filename,
      });
    } catch {
      setPublishError('Network error while generating shareable link.');
    } finally {
      setIsPublishing(false);
    }
  };

  const handleDownloadStandaloneHtml = () => {
    if (!activeSrc) return;
    const html = buildStandaloneHtmlPage(
      [
        {
          output,
          filename: outputFilename,
          src: activeSrc,
          downloadHref: activeDownloadHref,
        },
      ],
      `${output.label} (${output.width}×${output.height})`
    );
    const htmlFilename = outputFilename.replace(/\.[^/.]+$/, '') + '.html';
    triggerHtmlDownload(html, htmlFilename);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4 sm:p-6"
      onClick={onClose}
    >
      <div
        className="bg-white border border-[#E4E4E7] rounded-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-[#E4E4E7] flex items-center justify-between gap-4">
          <div>
            <h3 className="text-sm font-semibold text-[#18181B]">
              HTML Image &amp; Upload Link Generator
            </h3>
            <p className="text-xs text-[#71717A] font-mono tabular-nums mt-0.5">
              {output.label} · {output.width}×{output.height} px · {formatBytes(output.byteSize)}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg border border-[#E4E4E7] flex items-center justify-center text-[#52525B] hover:text-[#18181B] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-5">
          {/* Hosted URL & Direct Download Link Section */}
          <div className="border border-[#E4E4E7] rounded-xl p-4 bg-[#FAFAFA] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h4 className="text-xs font-semibold text-[#18181B] inline-flex items-center gap-1.5">
                  <Link2 className="w-3.5 h-3.5 text-[#2563EB]" />
                  Shareable Image &amp; Download Link
                </h4>
                <p className="text-[11px] text-[#71717A] mt-0.5">
                  Create a live URL to embed or upload this resized image anywhere.
                </p>
              </div>
              {!hostedLinks && (
                <button
                  type="button"
                  disabled={isPublishing}
                  onClick={handleGenerateHostedLink}
                  className="px-3.5 py-2 text-xs font-medium bg-[#2563EB] text-white rounded-lg hover:bg-[#1D4ED8] disabled:opacity-50 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {isPublishing ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      Creating Link...
                    </>
                  ) : (
                    <>
                      <Link2 className="w-3.5 h-3.5" />
                      Generate Image Link
                    </>
                  )}
                </button>
              )}
            </div>

            {/* Monthly Quota Bar */}
            <div className="space-y-1.5 pt-1">
              <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-[#52525B]">
                <span>{entitlements.planName} Plan · Monthly Hosted Links</span>
                <span className={quotaReached ? 'text-[#991B1B] font-semibold' : ''}>
                  {entitlements.hostedLinksUsed} / {entitlements.hostedLinksLimit} used
                </span>
              </div>
              <div className="h-1.5 w-full bg-[#E4E4E7] rounded-full overflow-hidden">
                <div
                  className={`h-full transition-all ${
                    quotaReached ? 'bg-[#DC2626]' : 'bg-[#2563EB]'
                  }`}
                  style={{
                    width: `${Math.min(
                      100,
                      Math.round(
                        (entitlements.hostedLinksUsed /
                          Math.max(1, entitlements.hostedLinksLimit)) *
                          100
                      )
                    )}%`,
                  }}
                />
              </div>
            </div>

            {publishError && (
              <div className="text-xs text-[#991B1B] bg-[#FEF2F2] border border-[#FCA5A5] rounded-lg p-2.5 flex flex-wrap items-center justify-between gap-2">
                <span>{publishError}</span>
                {quotaReached && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onNavigatePricing();
                    }}
                    className="px-3 py-1.5 text-[11px] font-medium bg-[#18181B] text-white rounded-md hover:bg-[#27272A] cursor-pointer whitespace-nowrap shrink-0"
                  >
                    Upgrade Plan
                  </button>
                )}
              </div>
            )}

            {hostedLinks && (
              <div className="space-y-2.5 pt-1">
                <div>
                  <label className="block text-[11px] font-medium text-[#52525B] mb-1">
                    Direct Image Link (for HTML, CMS, Forums)
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      readOnly
                      value={hostedLinks.imageUrl}
                      className="flex-1 min-w-0 px-2.5 py-1.5 text-xs font-mono border border-[#E4E4E7] rounded-lg bg-white text-[#18181B]"
                    />
                    <button
                      type="button"
                      onClick={() => copyText('img-url', hostedLinks.imageUrl)}
                      className="px-3 py-1.5 text-xs font-medium bg-white border border-[#E4E4E7] hover:bg-[#F4F4F5] rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      {copiedKey === 'img-url' ? (
                        <Check className="w-3.5 h-3.5 text-[#16A34A]" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      {copiedKey === 'img-url' ? 'Copied' : 'Copy'}
                    </button>
                    <a
                      href={hostedLinks.imageUrl}
                      target="_blank"
                      rel="noreferrer"
                      title="Open image link"
                      className="px-2.5 py-1.5 bg-white border border-[#E4E4E7] hover:bg-[#F4F4F5] rounded-lg inline-flex items-center justify-center text-[#3F3F46]"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-[#52525B] mb-1">
                    Direct File Download Link
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      readOnly
                      value={hostedLinks.downloadUrl}
                      className="flex-1 min-w-0 px-2.5 py-1.5 text-xs font-mono border border-[#E4E4E7] rounded-lg bg-white text-[#18181B]"
                    />
                    <button
                      type="button"
                      onClick={() => copyText('dl-url', hostedLinks.downloadUrl)}
                      className="px-3 py-1.5 text-xs font-medium bg-white border border-[#E4E4E7] hover:bg-[#F4F4F5] rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      {copiedKey === 'dl-url' ? (
                        <Check className="w-3.5 h-3.5 text-[#16A34A]" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      {copiedKey === 'dl-url' ? 'Copied' : 'Copy'}
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* HTML Image + Download Link Snippet */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#18181B] inline-flex items-center gap-1.5">
                <Code2 className="w-3.5 h-3.5 text-[#2563EB]" />
                HTML Image &amp; Download Link Code
              </span>
              <button
                type="button"
                onClick={() => copyText('html-figure', htmlWithDownloadCode)}
                className="px-2.5 py-1 text-xs font-medium bg-[#F4F4F5] hover:bg-[#E4E4E7] rounded-md inline-flex items-center gap-1.5 cursor-pointer"
              >
                {copiedKey === 'html-figure' ? (
                  <Check className="w-3.5 h-3.5 text-[#16A34A]" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                {copiedKey === 'html-figure' ? 'Copied HTML' : 'Copy HTML'}
              </button>
            </div>
            <pre className="p-3 rounded-lg bg-[#18181B] text-[#F4F4F5] text-[11px] font-mono overflow-x-auto max-h-36">
              <code>{htmlWithDownloadCode}</code>
            </pre>
          </div>

          {/* Clean <img> tag */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#18181B]">
                HTML &lt;img&gt; Tag Only
              </span>
              <button
                type="button"
                onClick={() => copyText('img-tag', imgTagCode)}
                className="px-2.5 py-1 text-xs font-medium bg-[#F4F4F5] hover:bg-[#E4E4E7] rounded-md inline-flex items-center gap-1.5 cursor-pointer"
              >
                {copiedKey === 'img-tag' ? (
                  <Check className="w-3.5 h-3.5 text-[#16A34A]" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                {copiedKey === 'img-tag' ? 'Copied' : 'Copy'}
              </button>
            </div>
            <pre className="p-3 rounded-lg bg-[#F4F4F5] border border-[#E4E4E7] text-[#18181B] text-[11px] font-mono overflow-x-auto">
              <code>{imgTagCode}</code>
            </pre>
          </div>

          {markdownCode && (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#18181B]">
                  Markdown Embed
                </span>
                <button
                  type="button"
                  onClick={() => copyText('md', markdownCode)}
                  className="px-2.5 py-1 text-xs font-medium bg-[#F4F4F5] hover:bg-[#E4E4E7] rounded-md inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {copiedKey === 'md' ? (
                    <Check className="w-3.5 h-3.5 text-[#16A34A]" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  {copiedKey === 'md' ? 'Copied' : 'Copy'}
                </button>
              </div>
              <pre className="p-3 rounded-lg bg-[#F4F4F5] border border-[#E4E4E7] text-[#18181B] text-[11px] font-mono overflow-x-auto">
                <code>{markdownCode}</code>
              </pre>
            </div>
          )}

          {/* Download Standalone Uploadable .html File */}
          <div className="pt-3 border-t border-[#E4E4E7] flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-[#71717A]">
              Download a standalone <span className="font-mono">.html</span> file ready to upload to any web host or CMS.
            </p>
            <button
              type="button"
              onClick={handleDownloadStandaloneHtml}
              className="px-4 py-2 text-xs font-medium bg-[#18181B] text-white rounded-lg hover:bg-[#27272A] transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FileCode2 className="w-3.5 h-3.5" />
              <Download className="w-3.5 h-3.5" />
              Download .html File
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
