import express from "express";
import "dotenv/config";
import { GoogleGenAI } from "@google/genai";
import crypto from "crypto";
import fs from "fs";
import os from "os";
import path from "path";
import { fileURLToPath } from "url";
import JSZip from "jszip";
import { getSeoPageByPath } from "./src/data/seoPages.ts";
import {
  renderHomepageHtml,
  renderLandingPageHtml,
  renderNotFoundSpaHtml,
} from "./src/lib/seoHtml.ts";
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
import { verifyFirebaseIdToken } from "./src/lib/firebaseTokenVerify.ts";
import {
  computePaystackAmountSubunitsLive,
  initializePaystackTransaction,
  isPaystackConfigured,
  isValidCustomerEmail,
  isValidPaystackReference,
  recordPaystackChargeSuccess,
  resolvePaystackCurrencyConfig,
  verifyPaystackTransaction,
  verifyPaystackWebhookSignature,
} from "./src/lib/paystack.ts";
import {
  consumeHostedLinkQuota,
  getAccountEntitlements,
} from "./src/lib/entitlements.ts";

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
  app.use(
    express.json({
      limit: "16mb",
      verify: (req, _res, buf) => {
        const incoming = req as express.Request & { rawBody?: Buffer };
        if (incoming.originalUrl?.startsWith("/api/payments/paystack/webhook")) {
          incoming.rawBody = Buffer.from(buf);
        }
      },
    })
  );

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

  app.get("/api/account/entitlements", async (req, res) => {
    const authHeader = req.get("authorization");
    let uid: string | null = null;
    if (authHeader) {
      const verified = await verifyFirebaseIdToken(authHeader);
      if (!verified) {
        res.status(401).json({ error: "Invalid or expired authentication token." });
        return;
      }
      uid = verified.uid;
    }

    const status = await getAccountEntitlements({
      uid,
      ipAddress: req.ip,
    });
    res.json(status);
  });

  app.post("/api/share-asset", async (req, res) => {
    try {
      const authHeader = req.get("authorization");
      let verifiedUid: string | null = null;
      if (authHeader) {
        const verified = await verifyFirebaseIdToken(authHeader);
        if (!verified) {
          res.status(401).json({ error: "Please sign in again to create hosted links." });
          return;
        }
        verifiedUid = verified.uid;
      }

      const preCheck = await getAccountEntitlements({
        uid: verifiedUid,
        ipAddress: req.ip,
      });
      if (preCheck.hostedLinksUsed >= preCheck.hostedLinksLimit) {
        res.status(429).json({
          code: "QUOTA_EXCEEDED",
          error: `Monthly hosted link limit reached (${preCheck.hostedLinksUsed} / ${preCheck.hostedLinksLimit} on ${preCheck.planName}). Upgrade your plan for more hosted links.`,
          usage: {
            planId: preCheck.planId,
            planName: preCheck.planName,
            hostedLinksUsed: preCheck.hostedLinksUsed,
            hostedLinksLimit: preCheck.hostedLinksLimit,
            hostedLinksRemaining: 0,
            monthKey: preCheck.monthKey,
          },
        });
        return;
      }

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
        const consumed = await consumeHostedLinkQuota({
          uid: verifiedUid,
          ipAddress: req.ip,
        });
        const downloadUrl = `${baseUrl}/i/${id}.${ext}?download=1`;
        res.json({
          id,
          imageUrl: supabaseStored.publicUrl,
          downloadUrl,
          filename: finalFilename,
          usage: {
            planId: consumed.status.planId,
            planName: consumed.status.planName,
            hostedLinksUsed: consumed.status.hostedLinksUsed,
            hostedLinksLimit: consumed.status.hostedLinksLimit,
            hostedLinksRemaining: consumed.status.hostedLinksRemaining,
            monthKey: consumed.status.monthKey,
          },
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

      const consumed = await consumeHostedLinkQuota({
        uid: verifiedUid,
        ipAddress: req.ip,
      });

      const imageUrl = `${baseUrl}/i/${id}.${ext}`;
      const downloadUrl = `${imageUrl}?download=1`;

      res.json({
        id,
        imageUrl,
        downloadUrl,
        filename: finalFilename,
        usage: {
          planId: consumed.status.planId,
          planName: consumed.status.planName,
          hostedLinksUsed: consumed.status.hostedLinksUsed,
          hostedLinksLimit: consumed.status.hostedLinksLimit,
          hostedLinksRemaining: consumed.status.hostedLinksRemaining,
          monthKey: consumed.status.monthKey,
        },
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
      const authHeader = req.get("authorization");
      let verifiedUid: string | undefined;
      if (authHeader) {
        const verified = await verifyFirebaseIdToken(authHeader);
        if (!verified) {
          res.status(401).json({ error: "Please sign in again before starting checkout." });
          return;
        }
        verifiedUid = verified.uid;
      }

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
            "Live crypto checkout is not active on this deployment yet. Please try again after checkout keys are configured.",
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
        userUid: verifiedUid || (typeof userUid === "string" ? userUid : undefined),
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

  app.get("/api/payments/config", async (_req, res) => {
    const paystackCfg = await resolvePaystackCurrencyConfig();
    res.json({
      paystack: {
        configured: isPaystackConfigured(),
        currency: paystackCfg.currency,
        usdToNgnRate: paystackCfg.usdToNgnRate,
        fxSource: paystackCfg.fxSource,
        fxUpdatedAt: paystackCfg.fxUpdatedAt,
      },
      nowpayments: {
        configured: isNowPaymentsConfigured(),
      },
    });
  });

  app.post("/api/payments/paystack/initialize", async (req, res) => {
    try {
      const authHeader = req.get("authorization");
      let verifiedUid: string | undefined;
      let verifiedEmail: string | undefined;
      if (authHeader) {
        const verified = await verifyFirebaseIdToken(authHeader);
        if (!verified) {
          res.status(401).json({ error: "Please sign in again before starting checkout." });
          return;
        }
        verifiedUid = verified.uid;
        verifiedEmail = verified.email;
      }

      const { itemType, itemId, billingCycle, email } = req.body ?? {};
      const orderSpec = resolveOrderSpec(itemType, itemId, billingCycle);
      if (!orderSpec) {
        res.status(400).json({ error: "Invalid plan or credit pack selected." });
        return;
      }

      const customerEmail = isValidCustomerEmail(verifiedEmail)
        ? verifiedEmail
        : isValidCustomerEmail(email)
        ? email
        : "";
      if (!customerEmail) {
        res.status(400).json({ error: "A valid email address is required for Paystack checkout." });
        return;
      }

      if (!isPaystackConfigured()) {
        const estimate = await computePaystackAmountSubunitsLive(orderSpec.amountUsd);
        res.status(503).json({
          code: "GATEWAY_PENDING",
          error:
            "Paystack checkout is not active yet. Add PAYSTACK_SECRET_KEY in Settings > Secrets to enable live card and bank transfer payments.",
          orderSummary: {
            description: orderSpec.description,
            amountUsd: orderSpec.amountUsd,
            amount: estimate.majorAmount,
            currency: estimate.currency,
            fxRate: estimate.rate,
            fxSource: estimate.fxSource,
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

      const tx = await initializePaystackTransaction({
        orderSpec,
        email: customerEmail,
        userUid: verifiedUid,
        baseUrl,
      });

      res.json(tx);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "";
      if (msg === "GATEWAY_PENDING") {
        res.status(503).json({
          code: "GATEWAY_PENDING",
          error: "Paystack checkout activates once PAYSTACK_SECRET_KEY is configured in Settings > Secrets.",
        });
        return;
      }
      res.status(500).json({ error: "Could not initialize Paystack checkout." });
    }
  });

  app.get("/api/payments/paystack/verify", async (req, res) => {
    const reference =
      typeof req.query.reference === "string" ? req.query.reference.trim() : "";
    if (!isValidPaystackReference(reference)) {
      res.status(400).json({ error: "Invalid payment reference." });
      return;
    }

    try {
      const verification = await verifyPaystackTransaction(reference);
      const order = await getPaymentOrderStatus(reference);
      res.json({
        ...verification,
        order,
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "";
      if (msg === "GATEWAY_PENDING") {
        res.status(503).json({
          code: "GATEWAY_PENDING",
          error: "Paystack secret key is not configured yet.",
        });
        return;
      }
      res.status(502).json({ error: "Could not verify Paystack transaction right now." });
    }
  });

  app.get("/api/payments/paystack/webhook", (_req, res) => {
    res.status(200).json({
      ok: true,
      service: "paystack-webhook",
    });
  });

  app.post("/api/payments/paystack/webhook", async (req, res) => {
    const incoming = req as express.Request & { rawBody?: Buffer };
    const signature = req.get("x-paystack-signature");

    if (!verifyPaystackWebhookSignature(incoming.rawBody, signature)) {
      res.status(401).json({ error: "Invalid webhook signature." });
      return;
    }

    const event = typeof req.body?.event === "string" ? req.body.event : "";
    const data = req.body?.data;

    if (event === "charge.success" && data && typeof data === "object") {
      const reference = typeof data.reference === "string" ? data.reference : "";
      const amountSubunits = Number(data.amount ?? 0);
      const currency = typeof data.currency === "string" ? data.currency : "";
      const txId = data.id;

      if (!isValidPaystackReference(reference)) {
        res.status(400).json({ error: "Invalid order reference." });
        return;
      }

      await recordPaystackChargeSuccess({
        reference,
        amountSubunits,
        currency,
        transactionId: txId,
      });
    }

    res.status(200).json({ received: true });
  });

  const EXTENSION_FILES = [
    "manifest.json",
    "background.js",
    "popup.html",
    "popup.css",
    "popup.js",
    "README.md",
    "icons/icon16.png",
    "icons/icon48.png",
    "icons/icon128.png",
  ];

  app.get("/api/extension/download", async (_req, res) => {
    try {
      const extRoot = path.resolve(__dirname, "browser-extension");
      const zip = new JSZip();
      let addedCount = 0;

      for (const relPath of EXTENSION_FILES) {
        const resolved = path.resolve(extRoot, relPath);
        if (!resolved.startsWith(extRoot + path.sep) || !fs.existsSync(resolved)) {
          continue;
        }
        zip.file(relPath, fs.readFileSync(resolved));
        addedCount += 1;
      }

      if (addedCount === 0 || !zip.file("manifest.json")) {
        res.status(404).json({ error: "Extension package files are not available." });
        return;
      }

      const zipBuffer = await zip.generateAsync({
        type: "nodebuffer",
        compression: "DEFLATE",
        compressionOptions: { level: 6 },
      });

      res.setHeader("Content-Type", "application/zip");
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.setHeader(
        "Content-Disposition",
        'attachment; filename="dimension-studio-extension.zip"'
      );
      res.setHeader("Cache-Control", "public, max-age=300");
      res.send(zipBuffer);
    } catch {
      res.status(500).json({ error: "Could not package browser extension ZIP." });
    }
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
  const publicDir = path.resolve(__dirname, "public");
  const distDir = path.resolve(__dirname, "dist");

  const resolvePublicSeoFile = (filename: string): string | null => {
    const candidates = isProd
      ? [path.join(distDir, filename), path.join(publicDir, filename)]
      : [path.join(publicDir, filename)];
    for (const filePath of candidates) {
      if (fs.existsSync(filePath)) {
        return filePath;
      }
    }
    return null;
  };

  app.get("/robots.txt", (_req, res) => {
    const filePath = resolvePublicSeoFile("robots.txt");
    if (!filePath) {
      res.status(404).type("text/plain; charset=utf-8").send("robots.txt not found");
      return;
    }
    res
      .status(200)
      .set({
        "Content-Type": "text/plain; charset=utf-8",
        "Cache-Control": "public, max-age=0, must-revalidate",
      })
      .sendFile(filePath);
  });

  app.get("/sitemap.xml", (_req, res) => {
    const filePath = resolvePublicSeoFile("sitemap.xml");
    if (!filePath) {
      res.status(404).type("text/plain; charset=utf-8").send("sitemap.xml not found");
      return;
    }
    res
      .status(200)
      .set({
        "Content-Type": "application/xml; charset=utf-8",
        "Cache-Control": "public, max-age=0, must-revalidate",
      })
      .sendFile(filePath);
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });

    app.get("/", async (req, res, next) => {
      try {
        const rawTemplate = fs.readFileSync(path.resolve(__dirname, "index.html"), "utf8");
        const transformed = await vite.transformIndexHtml(req.originalUrl, rawTemplate);
        res.status(200).set({ "Content-Type": "text/html" }).end(renderHomepageHtml(transformed));
      } catch (err) {
        next(err);
      }
    });

    app.use(async (req, res, next) => {
      if (req.method !== "GET" || req.path.startsWith("/api/") || req.path.startsWith("/i/")) {
        next();
        return;
      }
      const seoPage = getSeoPageByPath(req.path);
      if (!seoPage) {
        next();
        return;
      }
      try {
        const rawTemplate = fs.readFileSync(path.resolve(__dirname, "index.html"), "utf8");
        const transformed = await vite.transformIndexHtml(req.originalUrl, rawTemplate);
        res
          .status(200)
          .set({ "Content-Type": "text/html" })
          .end(renderLandingPageHtml(transformed, seoPage));
      } catch (err) {
        next(err);
      }
    });

    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, "dist");
    const indexFile = path.join(distPath, "index.html");
    const distTemplate = fs.existsSync(indexFile)
      ? fs.readFileSync(indexFile, "utf8")
      : "";

    app.use(express.static(distPath, { index: false }));

    app.use((req, res, next) => {
      if (req.method !== "GET") {
        next();
        return;
      }

      if (req.path.startsWith("/api/")) {
        res.status(404).json({ error: "API endpoint not found." });
        return;
      }

      if (!distTemplate) {
        res.status(404).send("Build artifacts not found.");
        return;
      }

      const cleanPath = req.path.replace(/\/+$/, "") || "/";
      if (cleanPath === "/") {
        res.status(200).set({ "Content-Type": "text/html; charset=utf-8" }).send(renderHomepageHtml(distTemplate));
        return;
      }

      const seoPage = getSeoPageByPath(cleanPath);
      if (seoPage) {
        if (req.path !== seoPage.path) {
          res.redirect(301, seoPage.path);
          return;
        }
        res
          .status(200)
          .set({ "Content-Type": "text/html; charset=utf-8" })
          .send(renderLandingPageHtml(distTemplate, seoPage));
        return;
      }

      // Unknown non-API path: return HTTP 404 with noindex SPA shell so typos are not soft-404s
      res
        .status(404)
        .set({ "Content-Type": "text/html; charset=utf-8" })
        .send(renderNotFoundSpaHtml(distTemplate));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, "0.0.0.0", () => {
    console.log(`Dimension Studio server running on http://0.0.0.0:${port}`);
  });
}

startServer();
