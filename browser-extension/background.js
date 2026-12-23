const DEFAULT_STUDIO_URL = "https://dimensionstudio.name.ng";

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

function getStudioBaseUrl() {
  return new Promise((resolve) => {
    chrome.storage.sync.get({ studioUrl: DEFAULT_STUDIO_URL }, (items) => {
      const safe = sanitizeHttpUrl(items.studioUrl);
      resolve(safe ? safe.replace(/\/$/, "") : DEFAULT_STUDIO_URL);
    });
  });
}

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: "ds-resize-image",
      title: "Resize in Dimension Studio",
      contexts: ["image"],
    });
    chrome.contextMenus.create({
      id: "ds-passport-sheet",
      title: "Create Passport / ID Sheet",
      contexts: ["image"],
    });
    chrome.contextMenus.create({
      id: "ds-open-pricing",
      title: "Dimension Studio Plans & Quota",
      contexts: ["action"],
    });
  });
});

chrome.contextMenus.onClicked.addListener(async (info) => {
  const baseUrl = await getStudioBaseUrl();

  if (info.menuItemId === "ds-open-pricing") {
    chrome.tabs.create({ url: `${baseUrl}/?ext=1&tab=pricing` });
    return;
  }

  const imageUrl = sanitizeHttpUrl(info.srcUrl);
  if (!imageUrl) {
    chrome.tabs.create({ url: `${baseUrl}/?ext=1&tab=resizer` });
    return;
  }

  const targetTab = info.menuItemId === "ds-passport-sheet" ? "studio" : "resizer";
  const dest = `${baseUrl}/?ext=1&tab=${encodeURIComponent(targetTab)}&src=${encodeURIComponent(imageUrl)}`;
  chrome.tabs.create({ url: dest });
});
