# Dimension Studio Browser Extension (v1.1.0)

A Manifest V3 browser extension for Chrome, Edge, and Brave — built for instant image resizing, exact-KB compression, page image scanning, hosted link exports, and one-click launchers into every Dimension Studio Lab tool (`https://dimensionstudio.name.ng`).

## What's Included

- **Resize tab:** Drop or pick any PNG, JPG, or WebP image, choose a social/web/portal/passport preset, pick a fit mode & format, optionally cap output **under 50 / 100 / 200 / 500 KB** locally, and download or copy a hosted link in one click.
- **Page tab:** Scan images (`120px` or larger) on your active tab and send any image straight to **Resize**, **Cartoon**, or **3D Editor**.
- **Tools tab:** One-click launchers for all 12 Studio Lab tools (Portal Kit, 3D Photo Editor, Pictures to Cartoon, Alphabet 2D/3D, Passport & ID, Signature Cleaner, Image to PDF, Privacy Blur, Grid Splitter, Favicon Pack, Format & Polish, and Contact Sheet).
- **Right-click menu:** Right-click any web image → **Dimension Studio** to open it in Resizer, 3D Photo Editor, Cartoonizer, Passport Lab, Portal Kit, Privacy Blur, or Image to PDF.
- **Settings tab:** Switch between your live site (`dimensionstudio.name.ng`), Render URL (`dimension-studio.onrender.com`), or a temporary preview URL.

## Install Locally (Chrome, Edge, Brave)

1. Download **`dimension-studio-extension.zip`** from the **Browser Extension** link in Dimension Studio's footer (or use the `browser-extension` folder directly) and unzip it.
2. Open your browser's extensions page:
   - **Chrome:** `chrome://extensions`
   - **Edge:** `edge://extensions`
   - **Brave:** `brave://extensions`
3. Enable **Developer mode** (top-right toggle).
4. Click **Load unpacked** and select the unzipped folder containing `manifest.json`.
5. Pin **Dimension Studio** to your browser toolbar.

## Publish to Chrome Web Store

1. Download `dimension-studio-extension.zip` (it places `manifest.json` right at the ZIP root).
2. Open the Chrome Web Store Developer Dashboard, upload the ZIP, add screenshots of the popup (`Resize`, `Page`, and `Tools` tabs), and submit for review.

## Minimal Permissions

- `contextMenus`: Adds the **Dimension Studio** right-click submenu on images.
- `activeTab` + `scripting`: Scans image dimensions on the current page only when you click **Scan Images on This Page**.
- `storage`: Saves your preferred Studio URL and last used preset locally.
