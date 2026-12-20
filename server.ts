import express from "express";
import "dotenv/config";
import { GoogleGenAI } from "@google/genai";
import crypto from "crypto";
import fs from "fs";
import os from "os";
import path from "path";
import { fileURLToPath } from "url";
import {
  fetchSharedAssetFromSupabase,
  uploadSharedAssetToSupabase,
} from "./src/lib/supabaseServer.ts";
import {
  createNowPaymentsInvoice,
  getPaymentOrderStatus,
  isNowPaymentsConfigured,
  recordNowPaymentsStatusUpdate,
  resolveOrderSpec,
  verifyNowPaymentsSignature,
} from "./src/lib/nowpayments.ts";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const SHARED_DIR = path.join(os.tmpdir(), "dimension-studio-shared");
fs.mkdirSync(SHARED_DIR, { recursive: true });

interface SharedAssetMeta {
  id: string;
  ext: string;
  mimeType: string;
  filename: string;
  filePath: string;
  createdAt: number;
}

const sharedAssets = new Map<string, SharedAssetMeta>();
const MAX_SHARED_ASSETS = 250;

const ALLOWED_SHARE_MIMES: Record<string, string> = {
  "image/webp": "webp",
  "image/jpeg": "jpg",
  "image/png": "png",
};

const ALLOWED_ASPECT_RATIOS = new Set([
  "1:1",
  "2:3",
  "3:2",
  "3:4",
  "4:3",
  "9:16",
  "16:9",
  "21:9",
]);

const ALLOWED_IMAGE_SIZES = new Set(["1K", "2K", "4K"]);

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === "MY_GEMINI_API_KEY") {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
}

async function startServer() {
  const app = express();
  app.set("trust proxy", true);
  app.use(express.json({ limit: "16mb" }));

  app.post("/api/generate-image", async (req, res) => {
    try {
      const { prompt, aspectRatio = "1:1", imageSize = "1K" } = req.body ?? {};

      if (typeof prompt !== "string" || prompt.trim().length < 3) {
        res.status(400).json({
          error: "Please provide a descriptive prompt (at least 3 characters).",
        });
        return;
      }

      if (prompt.length > 1500) {
        res.status(400).json({
          error: "Prompt must be 1500 characters or fewer.",
        });
        return;
      }

      if (typeof aspectRatio !== "string" || !ALLOWED_ASPECT_RATIOS.has(aspectRatio)) {
        res.status(400).json({
          error: "Invalid aspect ratio. Choose 1:1, 2:3, 3:2, 3:4, 4:3, 9:16, 16:9, or 21:9.",
        });
        return;
      }

      if (typeof imageSize !== "string" || !ALLOWED_IMAGE_SIZES.has(imageSize)) {
        res.status(400).json({
          error: "Invalid resolution. Choose 1K, 2K, or 4K.",
        });
        return;
      }

      const ai = getGeminiClient();
      if (!ai) {
        res.status(403).json({
          error:
            "A billing-enabled Gemini API key is required for Gemini Nano Banana 3 image generation. Please configure GEMINI_API_KEY in Settings > Secrets.",
          code: "PAID_KEY_REQUIRED",
        });
        return;
      }

      const response = await ai.models.generateContent({
        model: "gemini-nano-banana-3",
        contents: {
          parts: [{ text: prompt.trim() }],
        },
        config: {
          imageConfig: {
            aspectRatio,
            imageSize,
          },
        },
      });

      let imageDataUrl: string | null = null;
      let mimeType = "image/png";
      let noteText = "";

      for (const part of response.candidates?.[0]?.content?.parts ?? []) {
        if (part.thought) continue;
        if (part.inlineData?.data) {
          mimeType = part.inlineData.mimeType ?? "image/png";
          imageDataUrl = `data:${mimeType};base64,${part.inlineData.data}`;
          break;
        } else if (part.text) {
          noteText += part.text;
        }
      }

      if (!imageDataUrl) {
        res.status(502).json({
          error: noteText || "The image model did not return an image. Please adjust your prompt and try again.",
        });
        return;
      }

      res.json({
        imageDataUrl,
        mimeType,
        aspectRatio,
        imageSize,
        noteText: noteText || undefined,
      });
    } catch (err: unknown) {
      const errorObj = err as { status?: number; message?: string };
      const message = errorObj?.message || "Image generation failed.";
      const status = typeof errorObj?.status === "number" ? errorObj.status : 500;

      if (status === 403 || message.includes("PERMISSION_DENIED") || message.includes("API_KEY_INVALID")) {
        res.status(403).json({
          error:
            "Access denied for Gemini Nano Banana 3. Please ensure a valid, billing-enabled API key is configured in Settings > Secrets.",
          code: "PERMISSION_DENIED",
        });
        return;
      }

      if (status === 429 || message.includes("RESOURCE_EXHAUSTED")) {
        res.status(429).json({
          error:
            "Rate limit or quota reached for Gemini Nano Banana 3. Please verify your billing-enabled key in Settings > Secrets or try again shortly.",
          code: "RESOURCE_EXHAUSTED",
        });
        return;
      }

      res.status(status >= 400 && status < 600 ? status : 500).json({
        error: message,
      });
    }
  });

  app.post("/api/remove-background", async (req, res) => {
    try {
      const { imageBase64, mimeType = "image/jpeg", backdrop = "white" } = req.body ?? {};
      if (typeof imageBase64 !== "string" || imageBase64.length < 32) {
        res.status(400).json({ error: "Valid base64 image data is required." });
        return;
      }

      const apiKey = process.env.GEMINI_API_KEY?.trim();
      if (!apiKey || apiKey === "MY_GEMINI_API_KEY") {
        res.status(403).json({
          error:
            "AI subject cutout requires a billing-enabled Gemini API key in Settings > Secrets. Use the instant tolerance/feather controls above for offline studio cleanup.",
          code: "PAID_KEY_REQUIRED",
        });
        return;
      }

      const { Background } = await import("@google/genai");
      const betaAi = new GoogleGenAI({
        apiKey,
        httpOptions: {
          apiVersion: "v1beta",
          timeout: 300_000,
          headers: { "User-Agent": "aistudio-build" },
        },
      });

      const backdropPrompt =
        backdrop === "transparent"
          ? "Isolate the primary subject cleanly and remove the entire background."
          : backdrop === "white"
          ? "Isolate the primary subject cleanly onto a pure seamless #FFFFFF studio white background with soft natural contact shadow."
          : backdrop === "gray"
          ? "Isolate the primary subject cleanly onto a smooth neutral #F4F4F5 studio gray cyclorama background."
          : "Isolate the primary subject cleanly onto a deep #09090B studio dark background with subtle rim separation.";

      const response = await betaAi.models.generateContent({
        model: "gemini-nano-banana-3",
        contents: {
          parts: [
            { inlineData: { data: imageBase64, mimeType } },
            { text: backdropPrompt },
          ],
        },
        config: {
          imageConfig: {
            background:
              backdrop === "transparent" ? Background.TRANSPARENT : Background.OPAQUE,
          },
        },
      });

      let imageDataUrl: string | null = null;
      for (const part of response.candidates?.[0]?.content?.parts ?? []) {
        if (part.thought) continue;
        if (part.inlineData?.data) {
          const outMime = part.inlineData.mimeType ?? "image/png";
          imageDataUrl = `data:${outMime};base64,${part.inlineData.data}`;
          break;
        }
      }

      if (!imageDataUrl) {
        res.status(502).json({
          error: "Could not isolate subject from this image.",
        });
        return;
      }

      res.json({ imageDataUrl });
    } catch (err: unknown) {
      const errorObj = err as { status?: number; message?: string };
      const message = errorObj?.message || "AI cutout failed.";
      const status = typeof errorObj?.status === "number" ? errorObj.status : 500;

      if (status === 403 || message.includes("PERMISSION_DENIED") || message.includes("API_KEY_INVALID")) {
        res.status(403).json({
          error:
            "AI subject cutout requires a valid, billing-enabled Gemini API key in Settings > Secrets. Use the built-in Studio Backdrop Cleanup controls above anytime.",
          code: "PERMISSION_DENIED",
        });
        return;
      }

      if (status === 429 || message.includes("RESOURCE_EXHAUSTED")) {
        res.status(429).json({
          error:
            "Quota reached for Gemini Nano Banana 3 AI cutout. Enable billing on your Gemini API key in Settings > Secrets, or use the built-in offline backdrop cleanup controls above.",
          code: "RESOURCE_EXHAUSTED",
        });
        return;
      }

      res.status(status >= 400 && status < 600 ? status : 500).json({
        error: "AI subject cutout failed. Please try again shortly.",
      });
    }
  });

  app.post("/api/share-asset", async (req, res) => {
    try {
      const { base64Data, mimeType, filename } = req.body ?? {};
      if (typeof mimeType !== "string" || !ALLOWED_SHARE_MIMES[mimeType]) {
        res.status(400).json({ error: "Unsupported image format. Use WebP, JPEG, or PNG." });
        return;
      }
      if (typeof base64Data !== "string" || base64Data.length < 16) {
        res.status(400).json({ error: "Valid image payload is required." });
        return;
      }

      const buffer = Buffer.from(base64Data, "base64");
      if (buffer.length === 0 || buffer.length > 12 * 1024 * 1024) {
        res.status(400).json({ error: "Image must be under 12 MB to create a hosted link." });
        return;
      }

      const ext = ALLOWED_SHARE_MIMES[mimeType];
      const id = crypto.randomBytes(6).toString("hex");
      const rawName = typeof filename === "string" ? filename : `dimension-studio.${ext}`;
      const safeName = rawName
        .replace(/[^a-zA-Z0-9._-]+/g, "-")
        .replace(/^-+|-+$/g, "")
        .slice(0, 80) || `image-${id}.${ext}`;
      const finalFilename = safeName.endsWith(`.${ext}`) ? safeName : `${safeName}.${ext}`;

      const baseUrl =
        process.env.APP_URL && process.env.APP_URL !== "MY_APP_URL"
          ? process.env.APP_URL.replace(/\/$/, "")
          : `${req.protocol}://${req.get("host")}`;

      const supabaseStored = await uploadSharedAssetToSupabase({
        id,
        ext,
        mimeType,
        filename: finalFilename,
        buffer,
      }).catch((err) => {
        console.error("Supabase asset upload error:", err);
        return null;
      });

      if (supabaseStored) {
        const downloadUrl = `${baseUrl}/i/${id}.${ext}?download=1`;
        res.json({
          id,
          imageUrl: supabaseStored.publicUrl,
          downloadUrl,
          filename: finalFilename,
        });
        return;
      }

      const resolvedSharedDir = path.resolve(SHARED_DIR);
      const filePath = path.resolve(resolvedSharedDir, `${id}.${ext}`);
      if (!filePath.startsWith(resolvedSharedDir + path.sep)) {
        res.status(400).json({ error: "Invalid asset path." });
        return;
      }
      fs.writeFileSync(filePath, buffer);

      if (sharedAssets.size >= MAX_SHARED_ASSETS) {
        const oldestKey = sharedAssets.keys().next().value;
        if (oldestKey) {
          const oldest = sharedAssets.get(oldestKey);
          if (oldest && fs.existsSync(oldest.filePath)) {
            fs.unlinkSync(oldest.filePath);
          }
          sharedAssets.delete(oldestKey);
        }
      }

      sharedAssets.set(id, {
        id,
        ext,
        mimeType,
        filename: finalFilename,
        filePath,
        createdAt: Date.now(),
      });

      const imageUrl = `${baseUrl}/i/${id}.${ext}`;
      const downloadUrl = `${imageUrl}?download=1`;

      res.json({
        id,
        imageUrl,
        downloadUrl,
        filename: finalFilename,
      });
    } catch {
      res.status(500).json({ error: "Failed to publish shareable image link." });
    }
  });

  app.get("/i/:assetSlug", async (req, res) => {
    const slug = String(req.params.assetSlug || "");
    const [id, extPart] = slug.split(".");
    if (!/^[a-f0-9]{12}$/.test(id)) {
      res.status(404).send("Image not found.");
      return;
    }
    const extHint = extPart ? extPart.toLowerCase() : undefined;

    const isDownload = req.query.download === "1";
    const meta = sharedAssets.get(id);
    if (meta) {
      const resolvedSharedDir = path.resolve(SHARED_DIR);
      const resolvedFilePath = path.resolve(meta.filePath);
      if (
        resolvedFilePath.startsWith(resolvedSharedDir + path.sep) &&
        fs.existsSync(resolvedFilePath)
      ) {
        res.setHeader("Content-Type", meta.mimeType);
        res.setHeader("X-Content-Type-Options", "nosniff");
        res.setHeader("Access-Control-Allow-Origin", "*");
        res.setHeader("Cache-Control", "public, max-age=86400");
        res.setHeader(
          "Content-Disposition",
          `${isDownload ? "attachment" : "inline"}; filename="${meta.filename}"`
        );
        res.sendFile(resolvedFilePath);
        return;
      }
    }

    try {
      const remoteAsset = await fetchSharedAssetFromSupabase(id, extHint);
      if (remoteAsset) {
        const safeRemoteName = remoteAsset.filename
          .replace(/[^a-zA-Z0-9._-]+/g, "-")
          .slice(0, 80);
        res.setHeader("Content-Type", remoteAsset.mimeType);
        res.setHeader("X-Content-Type-Options", "nosniff");
        res.setHeader("Access-Control-Allow-Origin", "*");
        res.setHeader("Cache-Control", "public, max-age=86400");
        res.setHeader(
          "Content-Disposition",
          `${isDownload ? "attachment" : "inline"}; filename="${safeRemoteName || `${id}.img`}"`
        );
        res.send(remoteAsset.buffer);
        return;
      }
    } catch (err) {
      console.error("Supabase asset fetch error:", err);
    }

    res.status(404).send("Shared image expired or not found.");
  });

  app.post("/api/payments/nowpayments/create-invoice", async (req, res) => {
    try {
      const { itemType, itemId, billingCycle, userUid } = req.body ?? {};
      const orderSpec = resolveOrderSpec(itemType, itemId, billingCycle);
      if (!orderSpec) {
        res.status(400).json({ error: "Invalid plan or credit pack selected." });
        return;
      }

      if (!isNowPaymentsConfigured()) {
        res.status(503).json({
          code: "GATEWAY_PENDING",
          error:
            "NOWPayments crypto checkout is staged and activates automatically after deployment once NOWPAYMENTS_API_KEY and NOWPAYMENTS_IPN_SECRET are added in Settings > Secrets.",
          orderSummary: {
            description: orderSpec.description,
            amountUsd: orderSpec.amountUsd,
            billingCycle: orderSpec.billingCycle,
          },
        });
        return;
      }

      const baseUrl =
        process.env.PUBLIC_APP_URL?.trim()
          ? process.env.PUBLIC_APP_URL.trim().replace(/\/$/, "")
          : process.env.APP_URL && process.env.APP_URL !== "MY_APP_URL"
          ? process.env.APP_URL.replace(/\/$/, "")
          : `${req.protocol}://${req.get("host")}`;

      const invoice = await createNowPaymentsInvoice({
        orderSpec,
        userUid: typeof userUid === "string" ? userUid : undefined,
        baseUrl,
      });

      res.json(invoice);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "";
      if (msg === "GATEWAY_PENDING") {
        res.status(503).json({
          code: "GATEWAY_PENDING",
          error: "NOWPayments crypto checkout activates after deployment once API keys are configured.",
        });
        return;
      }
      res.status(500).json({ error: "Could not initialize crypto checkout invoice." });
    }
  });

  app.get("/api/payments/nowpayments/webhook", (_req, res) => {
    res.status(200).json({
      ok: true,
      service: "nowpayments-ipn-webhook",
    });
  });

  app.post("/api/payments/nowpayments/webhook", async (req, res) => {
    const signature = req.get("x-nowpayments-sig");
    const payload = req.body ?? {};

    if (!verifyNowPaymentsSignature(payload, signature)) {
      res.status(401).json({ error: "Invalid webhook signature." });
      return;
    }

    const orderId = typeof payload.order_id === "string" ? payload.order_id : "";
    const paymentStatus =
      typeof payload.payment_status === "string" ? payload.payment_status : "unknown";
    const invoiceId =
      payload.invoice_id !== undefined ? String(payload.invoice_id) : undefined;

    if (!/^[a-zA-Z0-9_-]{6,128}$/.test(orderId)) {
      res.status(400).json({ error: "Invalid order reference." });
      return;
    }

    await recordNowPaymentsStatusUpdate({
      orderId,
      paymentStatus,
      invoiceId,
    });

    res.status(200).json({ received: true });
  });

  app.get("/api/payments/order-status", async (req, res) => {
    const orderId = typeof req.query.orderId === "string" ? req.query.orderId.trim() : "";
    if (!/^[a-zA-Z0-9_-]{6,128}$/.test(orderId)) {
      res.status(400).json({ error: "Invalid order ID." });
      return;
    }

    const order = await getPaymentOrderStatus(orderId);
    if (!order) {
      res.status(404).json({ error: "Order not found." });
      return;
    }

    res.json(order);
  });

  const isProd = process.env.NODE_ENV === "production";
  if (!isProd) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, "dist");
    app.use(express.static(distPath));
    app.get("*all", (_req, res) => {
      const indexFile = path.join(distPath, "index.html");
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send("Build artifacts not found.");
      }
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, "0.0.0.0", () => {
    console.log(`Dimension Studio server running on http://0.0.0.0:${port}`);
  });
}

startServer();
