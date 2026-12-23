const DEFAULT_STUDIO_URL = "https://dimensionstudio.name.ng";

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

function loadSettings() {
  chrome.storage.sync.get(
    { studioUrl: DEFAULT_STUDIO_URL, lastPreset: "1080x1080|ig-square" },
    (items) => {
      const safe = sanitizeHttpUrl(items.studioUrl);
      studioBaseUrl = safe ? safe.replace(/\/$/, "") : DEFAULT_STUDIO_URL;
      const input = document.getElementById("studio-url-input");
      if (input) input.value = studioBaseUrl;
      const presetSelect = document.getElementById("preset-select");
      if (presetSelect && items.lastPreset) {
        presetSelect.value = items.lastPreset;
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
const downloadBtn = document.getElementById("download-btn");
const shareBtn = document.getElementById("share-btn");
const resizeStatus = document.getElementById("resize-status");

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
formatSelect.addEventListener("change", () => {
  qualityRow.classList.toggle("hidden", formatSelect.value === "image/png");
});
qualityRange.addEventListener("input", () => {
  qualityVal.textContent = `${qualityRange.value}%`;
});

async function renderResizedBlob() {
  if (!loadedImage) return null;
  const [dims, slug] = presetSelect.value.split("|");
  const [tw, th] = dims.split("x").map((n) => parseInt(n, 10));
  const fit = fitSelect.value;
  const mime = formatSelect.value;
  const quality = Math.max(0.4, Math.min(1, Number(qualityRange.value) / 100));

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

  const ext = mime === "image/png" ? "png" : mime === "image/jpeg" ? "jpg" : "webp";
  const filename = `${loadedFilename}-${slug}-${tw}x${th}.${ext}`;
  const blob = await new Promise((resolve) =>
    canvas.toBlob(resolve, mime, mime === "image/png" ? undefined : quality)
  );
  return blob ? { blob, filename, mime, width: tw, height: th } : null;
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
    setStatus(
      resizeStatus,
      `Saved ${result.filename} (${Math.round(result.blob.size / 1024)} KB).`,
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
        return found.slice(0, 20);
      },
    });
    const images = injected?.[0]?.result || [];
    if (images.length === 0) {
      setStatus(scanStatus, "No web images (120px or larger) found on this page.", "info");
      return;
    }
    setStatus(scanStatus, `Found ${images.length} images ready to resize.`, "ok");
    images.forEach((item) => {
      const safeSrc = sanitizeHttpUrl(item.src);
      if (!safeSrc) return;
      const row = document.createElement("div");
      row.className = "scan-item";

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

      const openBtn = document.createElement("button");
      openBtn.type = "button";
      openBtn.className = "scan-open";
      openBtn.textContent = "Resize ↗";
      openBtn.addEventListener("click", () => {
        const dest = `${studioBaseUrl}/?ext=1&tab=resizer&src=${encodeURIComponent(safeSrc)}`;
        chrome.tabs.create({ url: dest });
      });

      row.append(thumb, meta, openBtn);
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
const settingsStatus = document.getElementById("settings-status");

saveUrlBtn.addEventListener("click", () => {
  const safe = sanitizeHttpUrl(studioUrlInput.value);
  if (!safe) {
    setStatus(settingsStatus, "Enter a valid https:// or http:// URL.", "error");
    return;
  }
  studioBaseUrl = safe.replace(/\/$/, "");
  studioUrlInput.value = studioBaseUrl;
  chrome.storage.sync.set({ studioUrl: studioBaseUrl }, () => {
    syncStudioLinks();
    setStatus(settingsStatus, "Studio URL saved.", "ok");
  });
});

resetUrlBtn.addEventListener("click", () => {
  studioBaseUrl = DEFAULT_STUDIO_URL;
  studioUrlInput.value = DEFAULT_STUDIO_URL;
  chrome.storage.sync.set({ studioUrl: DEFAULT_STUDIO_URL }, () => {
    syncStudioLinks();
    setStatus(settingsStatus, "Reset to https://dimensionstudio.name.ng.", "ok");
  });
});

loadSettings();
