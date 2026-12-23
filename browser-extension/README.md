# Dimension Studio Browser Extension (Chrome, Edge, Brave)

A Manifest V3 browser extension for instant image resizing, 300 DPI passport presets, page image scanning, and hosted HTML link exports tied to Dimension Studio (`https://dimensionstudio.name.ng`).

## Load & Test Locally (Unpacked)

1. Open your browser and go to:
   - **Chrome:** `chrome://extensions`
   - **Edge:** `edge://extensions`
   - **Brave:** `brave://extensions`
2. Turn on **Developer mode** (top-right toggle).
3. Click **Load unpacked** and select the `browser-extension` folder.
4. Pin **Dimension Studio** to your toolbar, or right-click any image on a website and choose **Resize in Dimension Studio** or **Create Passport / ID Sheet**.

## Testing Against Your Preview URL

Open the extension popup → **Settings** tab → change **Studio URL** to your preview URL if needed, then click **Save URL**. Reset it back to `https://dimensionstudio.name.ng` before publishing.

## Publishing to Chrome Web Store

1. Zip the **contents** of the `browser-extension` folder (so `manifest.json` is at the top level of the ZIP).
2. Sign in to the Chrome Web Store Developer Dashboard.
3. Upload the ZIP, add screenshots of the popup (`Resize` and `Page` tabs), and submit for review.

## Included Permissions (Minimal)

- `contextMenus`: Adds right-click **Resize in Dimension Studio** and **Create Passport / ID Sheet** actions on images.
- `activeTab` + `scripting`: Lets you scan image sizes on the current page only when you click **Scan Images on This Page**.
- `storage`: Saves your preferred Studio URL and last used preset locally.
