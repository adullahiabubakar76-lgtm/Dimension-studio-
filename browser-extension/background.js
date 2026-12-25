const DEFAULT_STUDIO_URL = "https://dimensionstudio.name.ng";

const IMAGE_MENU_ACTIONS = [
  { id: "ds-resize-image", title: "Resize in Dimension Studio", tab: "resizer" },
  { id: "ds-editor3d", title: "Open in 3D Photo Editor", tab: "studio", tool: "editor3d" },
  { id: "ds-cartoon", title: "Convert Picture to Cartoon", tab: "studio", tool: "cartoon" },
  { id: "ds-passport-sheet", title: "Create Passport / ID Sheet", tab: "studio", tool: "passport" },
  { id: "ds-portal-kit", title: "Portal Submission Kit", tab: "studio", tool: "kit" },
  { id: "ds-privacy-blur", title: "Blur / Redact Sensitive Info", tab: "studio", tool: "blur" },
  { id: "ds-image-pdf", title: "Convert Image to PDF", tab: "studio", tool: "pdf" },
];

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
      id: "ds-root",
      title: "Dimension Studio",
      contexts: ["image"],
    });

    for (const action of IMAGE_MENU_ACTIONS) {
      chrome.contextMenus.create({
        id: action.id,
        parentId: "ds-root",
        title: action.title,
        contexts: ["image"],
      });
    }

    chrome.contextMenus.create({
      id: "ds-open-studio",
      title: "Open Studio Lab (12 Tools)",
      contexts: ["action"],
    });
    chrome.contextMenus.create({
      id: "ds-open-pricing",
      title: "Plans, Paystack & Quota",
      contexts: ["action"],
    });
  });
});

chrome.contextMenus.onClicked.addListener(async (info) => {
  const baseUrl = await getStudioBaseUrl();

  if (info.menuItemId === "ds-open-studio") {
    chrome.tabs.create({ url: `${baseUrl}/?ext=1&tab=studio` });
    return;
  }

  if (info.menuItemId === "ds-open-pricing") {
    chrome.tabs.create({ url: `${baseUrl}/?ext=1&tab=pricing` });
    return;
  }

  const action = IMAGE_MENU_ACTIONS.find((item) => item.id === info.menuItemId);
  if (!action) return;

  const params = new URLSearchParams({ ext: "1", tab: action.tab });
  if (action.tool) {
    params.set("tool", action.tool);
  }

  const imageUrl = sanitizeHttpUrl(info.srcUrl);
  if (imageUrl) {
    params.set("src", imageUrl);
  }

  chrome.tabs.create({ url: `${baseUrl}/?${params.toString()}` });
});
