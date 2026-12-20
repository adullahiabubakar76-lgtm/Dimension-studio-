import { ResizedOutput } from '../types/studio';
import { buildOutputFilename, formatBytes } from './imageResizer';

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export async function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('Failed to read image blob.'));
    };
    reader.onerror = () => reject(new Error('Failed to read image blob.'));
    reader.readAsDataURL(blob);
  });
}

export async function blobToBase64(blob: Blob): Promise<string> {
  const dataUrl = await blobToDataUrl(blob);
  const commaIdx = dataUrl.indexOf(',');
  return commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
}

export function buildImageTagSnippet(params: {
  src: string;
  width: number;
  height: number;
  alt: string;
}): string {
  return `<img src="${escapeHtml(params.src)}" width="${params.width}" height="${params.height}" alt="${escapeHtml(params.alt)}" loading="lazy" />`;
}

export function buildImageWithDownloadLinkSnippet(params: {
  src: string;
  downloadHref: string;
  filename: string;
  width: number;
  height: number;
  alt: string;
}): string {
  return `<figure style="margin:0;display:inline-block;">
  <img src="${escapeHtml(params.src)}" width="${params.width}" height="${params.height}" alt="${escapeHtml(params.alt)}" style="max-width:100%;height:auto;display:block;" />
  <div style="margin-top:8px;">
    <a href="${escapeHtml(params.downloadHref)}" download="${escapeHtml(params.filename)}">Download ${escapeHtml(params.filename)}</a>
  </div>
</figure>`;
}

export interface EmbeddedHtmlAsset {
  output: ResizedOutput;
  filename: string;
  src: string;
  downloadHref: string;
}

export function buildStandaloneHtmlPage(
  assets: EmbeddedHtmlAsset[],
  pageTitle: string
): string {
  const safeTitle = escapeHtml(pageTitle || 'Dimension Studio Image Package');

  const cardsMarkup = assets
    .map((item) => {
      const safeLabel = escapeHtml(item.output.label);
      const safeFilename = escapeHtml(item.filename);
      const safeSrc = escapeHtml(item.src);
      const safeDownload = escapeHtml(item.downloadHref);
      const meta = `${item.output.width} × ${item.output.height} px · ${item.output.ratioLabel} · ${formatBytes(item.output.byteSize)}`;

      return `    <article class="card">
      <div class="stage">
        <img src="${safeSrc}" width="${item.output.width}" height="${item.output.height}" alt="${safeLabel}" loading="lazy" />
      </div>
      <div class="meta">
        <div>
          <h2>${safeLabel}</h2>
          <p>${escapeHtml(meta)}</p>
        </div>
        <a class="btn" href="${safeDownload}" download="${safeFilename}">Download</a>
      </div>
    </article>`;
    })
    .join('\n');

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${safeTitle}</title>
  <style>
    :root { color-scheme: light; }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      background: #fafafa;
      color: #18181b;
      padding: 32px 20px;
    }
    .wrap { max-width: 1120px; margin: 0 auto; }
    header {
      border-bottom: 1px solid #e4e4e7;
      padding-bottom: 16px;
      margin-bottom: 24px;
      display: flex;
      justify-content: space-between;
      align-items: baseline;
      flex-wrap: wrap;
      gap: 12px;
    }
    h1 { margin: 0; font-size: 20px; font-weight: 700; }
    .sub { margin: 0; font-size: 13px; color: #71717a; }
    .grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
      gap: 20px;
    }
    .card {
      background: #ffffff;
      border: 1px solid #e4e4e7;
      border-radius: 12px;
      overflow: hidden;
      display: flex;
      flex-direction: column;
    }
    .stage {
      background: #f4f4f5;
      height: 240px;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 16px;
      border-bottom: 1px solid #e4e4e7;
    }
    .stage img {
      max-width: 100%;
      max-height: 100%;
      width: auto;
      height: auto;
      object-fit: contain;
    }
    .meta {
      padding: 14px 16px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
    }
    .meta h2 { margin: 0; font-size: 14px; font-weight: 600; }
    .meta p { margin: 4px 0 0; font-size: 12px; color: #71717a; font-variant-numeric: tabular-nums; }
    .btn {
      text-decoration: none;
      background: #2563eb;
      color: #ffffff;
      font-size: 12px;
      font-weight: 600;
      padding: 8px 14px;
      border-radius: 8px;
      white-space: nowrap;
    }
    .btn:hover { background: #1d4ed8; }
  </style>
</head>
<body>
  <div class="wrap">
    <header>
      <h1>${safeTitle}</h1>
      <p class="sub">${assets.length} ${assets.length === 1 ? 'image' : 'images'} ready for web upload &amp; download</p>
    </header>
    <main class="grid">
${cardsMarkup}
    </main>
  </div>
</body>
</html>`;
}

export async function prepareOutputsAsHtmlDocument(
  outputs: ResizedOutput[],
  sourceName: string,
  prefix?: string
): Promise<{ html: string; filename: string }> {
  const assets: EmbeddedHtmlAsset[] = [];
  for (let i = 0; i < outputs.length; i++) {
    const out = outputs[i];
    const dataUrl = await blobToDataUrl(out.blob);
    const fname = buildOutputFilename(out, prefix, i);
    assets.push({
      output: out,
      filename: fname,
      src: dataUrl,
      downloadHref: dataUrl,
    });
  }

  const base = (prefix?.trim() || sourceName.replace(/\.[^/.]+$/, ''))
    .toLowerCase()
    .replace(/[^a-z0-9-_]+/g, '-');

  return {
    html: buildStandaloneHtmlPage(assets, `${sourceName} — Resized Dimensions`),
    filename: `${base}-images.html`,
  };
}

export function triggerHtmlDownload(html: string, filename: string): void {
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
