const DEFAULT_STUDIO_URL = "https://dimensionstudio.name.ng";
const RENDER_STUDIO_URL = "https://dimension-studio.onrender.com";

const STUDIO_TOOLS = [
  { tool: "kit", name: "Portal Kit", desc: "Photo + signature ZIP" },
  { tool: "editor3d", name: "3D Photo Editor", desc: "3D stage & lighting" },
  { tool: "cartoon", name: "To Cartoon", desc: "6 comic & cel styles" },
  { tool: "alphabet", name: "Alphabet 2D / 3D", desc: "Extruded glyph studio" },
  { tool: "passport", name: "Passport & ID", desc: "300 DPI print sheets" },
  { tool: "signature", name: "Signature Cleaner", desc: "Ink lift & exact KB" },
  { tool: "pdf", name: "Image to PDF", desc: "Multi-photo A4/Letter" },
  { tool: "blur", name: "Privacy Blur", desc: "Redact faces & text" },
  { tool: "splitter", name: "Grid Splitter", desc: "IG carousel & 3×3" },
  { tool: "favicon", name: "Favicon Pack", desc: "ICO & PWA icons" },
  { tool: "convert", name: "Format & Polish", desc: "HEIC, WebP, rotate" },
  { tool: "contact", name: "Contact Sheet", desc: "Client proof grid" },
];

let studioBaseUrl = DEFAULT_STUDIO_URL;
let loadedImage = null;
let loadedFilename = "image";

function sanitizeHttpUrl(raw) {
  if (typeof raw !== "string") return "";
  try {
    const parsed = new URL(raw.trim());
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return parsed.href;
    }
  } catch {
    // Reject invalid URLs
  }
  return "";
}

function setStatus(el, message, tone = "info") {
  if (!el) return;
  el.textContent = message;
  el.className = `status ${tone === "ok" ? "ok" : tone === "error" ? "error" : ""}`;
}

function hideStatus(el) {
  if (!el) return;
  el.className = "status hidden";
  el.textContent = "";
}

function syncStudioLinks() {
  const base = studioBaseUrl.replace(/\/$/, "");
  const openFull = document.getElementById("open-full-app");
  const upgradeLink = document.getElementById("upgrade-link");
  const qlStudio = document.getElementById("ql-studio");
  const qlPricing = document.getElementById("ql-pricing");
  const qlRefer = document.getElementById("ql-refer");
  if (openFull) openFull.href = base;
  if (upgradeLink) upgradeLink.href = `${base}/?ext=1&tab=pricing`;
  if (qlStudio) qlStudio.href = `${base}/?ext=1&tab=studio`;
  if (qlPricing) qlPricing.href = `${base}/?ext=1&tab=pricing`;
  if (qlRefer) qlRefer.href = `${base}/?ext=1&tab=refer`;
}

function renderToolsGrid() {
  const grid = document.getElementById("tools-grid");
  if (!grid) return;
  grid.textContent = "";
  STUDIO_TOOLS.forEach((item) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "tool-card";
    const name = document.createElement("div");
    name.className = "tool-name";
    name.textContent = item.name;
    const desc = document.createElement("div");
    desc.className = "tool-desc";
    desc.textContent = item.desc;
    btn.append(name, desc);
    btn.addEventListener("click", () => {
      const base = studioBaseUrl.replace(/\/$/, "");
      chrome.tabs.create({
        url: `${base}/?ext=1&tab=studio&tool=${encodeURIComponent(item.tool)}`,
      });
    });
    grid.appendChild(btn);
  });
}

function loadSettings() {
  chrome.storage.sync.get(
    {
      studioUrl: DEFAULT_STUDIO_URL,
      lastPreset: "1080x1080|ig-square",
      lastMaxKb: "0",
    },
    (items) => {
      const safe = sanitizeHttpUrl(items.studioUrl);
      studioBaseUrl = safe ? safe.replace(/\/$/, "") : DEFAULT_STUDIO_URL;
      const input = document.getElementById("studio-url-input");
      if (input) input.value = studioBaseUrl;
      const presetSelect = document.getElementById("preset-select");
      if (presetSelect && items.lastPreset) {
        presetSelect.value = items.lastPreset;
      }
      const maxKbSelect = document.getElementById("maxkb-select");
      if (maxKbSelect && items.lastMaxKb !== undefined) {
        maxKbSelect.value = String(items.lastMaxKb);
      }
      syncStudioLinks();
    }
  );
}

// Tabs
document.querySelectorAll(".tab").forEach((btn) => {
  btn.addEventListener("click", () => {
    const target = btn.getAttribute("data-tab");
    document.querySelectorAll(".tab").forEach((t) => {
      const isCurrent = t === btn;
      t.classList.toggle("active", isCurrent);
      t.setAttribute("aria-selected", String(isCurrent));
    });
    document.querySelectorAll(".panel").forEach((p) => {
      p.classList.toggle("active", p.id === `panel-${target}`);
    });
  });
});

// File picking & drag/drop
const dropZone = document.getElementById("drop-zone");
const fileInput = document.getElementById("file-input");
const dropEmpty = document.getElementById("drop-empty");
const dropPreview = document.getElementById("drop-preview");
const previewImg = document.getElementById("preview-img");
const previewName = document.getElementById("preview-name");
const previewDims = document.getElementById("preview-dims");
const changeFileBtn = document.getElementById("change-file-btn");
const presetSelect = document.getElementById("preset-select");
const fitSelect = document.getElementById("fit-select");
const formatSelect = document.getElementById("format-select");
const qualityRow = document.getElementById("quality-row");
const qualityRange = document.getElementById("quality-range");
const qualityVal = document.getElementById("quality-val");
const maxKbSelect = document.getElementById("maxkb-select");
const downloadBtn = document.getElementById("download-btn");
const shareBtn = document.getElementById("share-btn");
const resizeStatus = document.getElementById("resize-status");

function syncQualityControl() {
  const isPng = formatSelect.value === "image/png";
  const hasCap = Number(maxKbSelect.value) > 0;
  qualityRow.classList.toggle("hidden", isPng);
  qualityRange.disabled = isPng || hasCap;
  if (hasCap && !isPng) {
    qualityVal.textContent = `≤${maxKbSelect.value} KB`;
  } else {
    qualityVal.textContent = `${qualityRange.value}%`;
  }
}

function handleSelectedFile(file) {
  if (!file || !file.type.startsWith("image/")) {
    setStatus(resizeStatus, "Please choose a valid PNG, JPG, or WebP image.", "error");
    return;
  }
  hideStatus(resizeStatus);
  loadedFilename = file.name.replace(/\.[^/.]+$/, "") || "image";
  const objectUrl = URL.createObjectURL(file);
  const img = new Image();
  img.onload = () => {
    loadedImage = img;
    previewImg.src = objectUrl;
    previewName.textContent = file.name;
    previewDims.textContent = `${img.naturalWidth} × ${img.naturalHeight} px`;
    dropEmpty.classList.add("hidden");
    dropPreview.classList.remove("hidden");
    downloadBtn.disabled = false;
    shareBtn.disabled = false;
  };
  img.onerror = () => {
    URL.revokeObjectURL(objectUrl);
    setStatus(resizeStatus, "Could not decode this image file.", "error");
  };
  img.src = objectUrl;
}

dropZone.addEventListener("click", (e) => {
  if (e.target === changeFileBtn) return;
  fileInput.click();
});
changeFileBtn.addEventListener("click", (e) => {
  e.stopPropagation();
  fileInput.click();
});
dropZone.addEventListener("dragover", (e) => {
  e.preventDefault();
  dropZone.classList.add("dragover");
});
dropZone.addEventListener("dragleave", () => dropZone.classList.remove("dragover"));
dropZone.addEventListener("drop", (e) => {
  e.preventDefault();
  dropZone.classList.remove("dragover");
  if (e.dataTransfer?.files?.[0]) {
    handleSelectedFile(e.dataTransfer.files[0]);
  }
});
fileInput.addEventListener("change", () => {
  if (fileInput.files?.[0]) {
    handleSelectedFile(fileInput.files[0]);
    fileInput.value = "";
  }
});

presetSelect.addEventListener("change", () => {
  chrome.storage.sync.set({ lastPreset: presetSelect.value });
});
formatSelect.addEventListener("change", syncQualityControl);
maxKbSelect.addEventListener("change", () => {
  chrome.storage.sync.set({ lastMaxKb: maxKbSelect.value });
  syncQualityControl();
});
qualityRange.addEventListener("input", syncQualityControl);

function canvasToBlobAsync(canvas, mime, quality) {
  return new Promise((resolve) => {
    canvas.toBlob(resolve, mime, mime === "image/png" ? undefined : quality);
  });
}

async function renderResizedBlob() {
  if (!loadedImage) return null;
  const [dims, slug] = presetSelect.value.split("|");
  const [tw, th] = dims.split("x").map((n) => parseInt(n, 10));
  const fit = fitSelect.value;
  let mime = formatSelect.value;
  const maxKb = Number(maxKbSelect.value) || 0;
  const baseQuality = Math.max(0.4, Math.min(1, Number(qualityRange.value) / 100));

  const canvas = document.createElement("canvas");
  canvas.width = tw;
  canvas.height = th;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  if (fit === "contain") {
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(0, 0, tw, th);
    const scale = Math.min(tw / loadedImage.naturalWidth, th / loadedImage.naturalHeight);
    const dw = loadedImage.naturalWidth * scale;
    const dh = loadedImage.naturalHeight * scale;
    ctx.drawImage(loadedImage, (tw - dw) / 2, (th - dh) / 2, dw, dh);
  } else {
    const scale = Math.max(tw / loadedImage.naturalWidth, th / loadedImage.naturalHeight);
    const sw = tw / scale;
    const sh = th / scale;
    const sx = (loadedImage.naturalWidth - sw) / 2;
    const sy = (loadedImage.naturalHeight - sh) / 2;
    ctx.drawImage(loadedImage, sx, sy, sw, sh, 0, 0, tw, th);
  }

  let blob = null;
  let usedNote = "";

  if (maxKb > 0) {
    // Switch PNG to JPEG automatically when an exact KB cap is chosen so lossy compression works
    if (mime === "image/png") {
      mime = "image/jpeg";
      usedNote = " (auto-JPEG for KB cap)";
    }
    const targetBytes = maxKb * 1024;
    let low = 0.08;
    let high = 0.96;
    let bestBlob = null;
    for (let i = 0; i < 8; i++) {
      const mid = (low + high) / 2;
      const candidate = await canvasToBlobAsync(canvas, mime, mid);
      if (!candidate) break;
      if (candidate.size <= targetBytes) {
        bestBlob = candidate;
        low = mid;
      } else {
        high = mid;
      }
    }
    blob = bestBlob || (await canvasToBlobAsync(canvas, mime, 0.08));
  } else {
    blob = await canvasToBlobAsync(canvas, mime, baseQuality);
  }

  if (!blob) return null;
  const ext = mime === "image/png" ? "png" : mime === "image/jpeg" ? "jpg" : "webp";
  const kbSuffix = maxKb > 0 ? `-u${maxKb}kb` : "";
  const filename = `${loadedFilename}-${slug}-${tw}x${th}${kbSuffix}.${ext}`;
  return { blob, filename, mime, width: tw, height: th, usedNote };
}

downloadBtn.addEventListener("click", async () => {
  hideStatus(resizeStatus);
  downloadBtn.disabled = true;
  try {
    const result = await renderResizedBlob();
    if (!result) {
      setStatus(resizeStatus, "Could not render resized image.", "error");
      return;
    }
    const url = URL.createObjectURL(result.blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = result.filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    const kb = Math.max(1, Math.round(result.blob.size / 1024));
    setStatus(
      resizeStatus,
      `Saved ${result.filename} (${kb} KB)${result.usedNote}.`,
      "ok"
    );
  } finally {
    downloadBtn.disabled = false;
  }
});

shareBtn.addEventListener("click", async () => {
  hideStatus(resizeStatus);
  shareBtn.disabled = true;
  try {
    const result = await renderResizedBlob();
    if (!result) {
      setStatus(resizeStatus, "Could not prepare image for upload.", "error");
      return;
    }
    const base64Data = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const str = String(reader.result || "");
        const comma = str.indexOf(",");
        resolve(comma >= 0 ? str.slice(comma + 1) : str);
      };
      reader.onerror = () => reject(new Error("read failed"));
      reader.readAsDataURL(result.blob);
    });

    const resp = await fetch(`${studioBaseUrl}/api/share-asset`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        base64Data,
        mimeType: result.mime,
        filename: result.filename,
      }),
    });
    const data = await resp.json();
    if (!resp.ok) {
      setStatus(resizeStatus, data.error || "Could not create hosted link.", "error");
      return;
    }
    await navigator.clipboard.writeText(data.imageUrl);
    const used = data.usage ? ` · ${data.usage.hostedLinksUsed}/${data.usage.hostedLinksLimit} used` : "";
    setStatus(resizeStatus, `Hosted image URL copied!${used}`, "ok");
  } catch {
    setStatus(
      resizeStatus,
      `Could not reach ${studioBaseUrl}. Check Settings → Studio URL.`,
      "error"
    );
  } finally {
    shareBtn.disabled = false;
  }
});

// Active tab image scanner (minimal activeTab + scripting)
const scanBtn = document.getElementById("scan-btn");
const scanStatus = document.getElementById("scan-status");
const scanList = document.getElementById("scan-list");

function makeActionBtn(label, targetTab, tool, safeSrc) {
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "scan-open";
  btn.textContent = label;
  btn.addEventListener("click", () => {
    const params = new URLSearchParams({ ext: "1", tab: targetTab, src: safeSrc });
    if (tool) params.set("tool", tool);
    chrome.tabs.create({ url: `${studioBaseUrl}/?${params.toString()}` });
  });
  return btn;
}

scanBtn.addEventListener("click", async () => {
  hideStatus(scanStatus);
  scanList.textContent = "";
  scanBtn.disabled = true;
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab || !tab.id) {
      setStatus(scanStatus, "No active tab found.", "error");
      return;
    }
    const injected = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: () => {
        const seen = new Set();
        const found = [];
        document.querySelectorAll("img").forEach((img) => {
          const src = img.currentSrc || img.src || "";
          if (!src || seen.has(src)) return;
          if (!src.startsWith("https://") && !src.startsWith("http://")) return;
          if (img.naturalWidth < 120 || img.naturalHeight < 120) return;
          seen.add(src);
          found.push({
            src,
            width: img.naturalWidth,
            height: img.naturalHeight,
            alt: (img.alt || "").slice(0, 60),
          });
        });
        return found.slice(0, 24);
      },
    });
    const images = injected?.[0]?.result || [];
    if (images.length === 0) {
      setStatus(scanStatus, "No web images (120px or larger) found on this page.", "info");
      return;
    }
    setStatus(scanStatus, `Found ${images.length} images ready to send to Dimension Studio.`, "ok");
    images.forEach((item) => {
      const safeSrc = sanitizeHttpUrl(item.src);
      if (!safeSrc) return;
      const row = document.createElement("div");
      row.className = "scan-item";

      const head = document.createElement("div");
      head.className = "scan-head";

      const thumb = document.createElement("img");
      thumb.src = safeSrc;
      thumb.alt = item.alt || "Scanned image";

      const meta = document.createElement("div");
      meta.className = "scan-meta";
      const dims = document.createElement("div");
      dims.className = "scan-dims";
      dims.textContent = `${item.width} × ${item.height} px`;
      const alt = document.createElement("div");
      alt.className = "scan-alt";
      alt.textContent = item.alt || safeSrc;
      meta.append(dims, alt);
      head.append(thumb, meta);

      const actions = document.createElement("div");
      actions.className = "scan-actions";
      actions.append(
        makeActionBtn("Resize ↗", "resizer", "", safeSrc),
        makeActionBtn("Cartoon ↗", "studio", "cartoon", safeSrc),
        makeActionBtn("3D Edit ↗", "studio", "editor3d", safeSrc)
      );

      row.append(head, actions);
      scanList.appendChild(row);
    });
  } catch {
    setStatus(scanStatus, "Cannot scan internal browser pages (chrome:// or store).", "error");
  } finally {
    scanBtn.disabled = false;
  }
});

// Settings
const studioUrlInput = document.getElementById("studio-url-input");
const saveUrlBtn = document.getElementById("save-url-btn");
const resetUrlBtn = document.getElementById("reset-url-btn");
const usePrimaryUrlBtn = document.getElementById("use-primary-url");
const useRenderUrlBtn = document.getElementById("use-render-url");
const settingsStatus = document.getElementById("settings-status");

function applyStudioUrl(url, label) {
  studioBaseUrl = url;
  studioUrlInput.value = url;
  chrome.storage.sync.set({ studioUrl: url }, () => {
    syncStudioLinks();
    setStatus(settingsStatus, label, "ok");
  });
}

saveUrlBtn.addEventListener("click", () => {
  const safe = sanitizeHttpUrl(studioUrlInput.value);
  if (!safe) {
    setStatus(settingsStatus, "Enter a valid https:// or http:// URL.", "error");
    return;
  }
  applyStudioUrl(safe.replace(/\/$/, ""), "Studio URL saved.");
});

resetUrlBtn.addEventListener("click", () => {
  applyStudioUrl(DEFAULT_STUDIO_URL, "Reset to https://dimensionstudio.name.ng.");
});

usePrimaryUrlBtn.addEventListener("click", () => {
  applyStudioUrl(DEFAULT_STUDIO_URL, "Switched to https://dimensionstudio.name.ng.");
});

useRenderUrlBtn.addEventListener("click", () => {
  applyStudioUrl(RENDER_STUDIO_URL, "Switched to https://dimension-studio.onrender.com.");
});

renderToolsGrid();
loadSettings();
syncQualityControl();
