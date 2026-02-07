import { NextRequest, NextResponse } from "next/server";
import ffmpeg from "fluent-ffmpeg";
import ffmpegInstaller from "@ffmpeg-installer/ffmpeg";
import fs from "fs";
import path from "path";
import os from "os";
import dns from "node:dns/promises";
import net from "node:net";
import crypto from "node:crypto";

ffmpeg.setFfmpegPath(ffmpegInstaller.path);

const MAX_CLIP_DURATION_SECONDS = 120;
const MAX_EMOJIS = 8;
const MAX_MEDIA_BYTES = 5 * 1024 * 1024;
const FETCH_TIMEOUT_MS = 8000;

const CURATED_EMOJI_URLS = new Set([
  "https://fonts.gstatic.com/s/e/notoemoji/latest/1f525/512.gif",
  "https://fonts.gstatic.com/s/e/notoemoji/latest/1f602/512.gif",
  "https://fonts.gstatic.com/s/e/notoemoji/latest/1f4af/512.gif",
]);

const ALLOW_EXTERNAL_EMOJIS =
  process.env.ALLOW_EXTERNAL_EMOJIS?.toLowerCase() === "true";
const ALLOWED_EMOJI_HOSTS = parseAllowList(process.env.ALLOWED_EMOJI_HOSTS);
const ALLOWED_VIDEO_HOSTS = parseAllowList(process.env.ALLOWED_VIDEO_HOSTS);
const CURATED_EMOJI_HOSTS = parseAllowList("fonts.gstatic.com");
const FONT_PATH = resolveFontPath();

type CropBox = {
  x: number;
  y: number;
  w: number;
  h: number;
};

type EmojiInput = {
  url: string;
  x: number;
  y: number;
  scale: number;
};

type RequestBody = {
  videoUrl?: string;
  startTime?: number;
  endTime?: number;
  portrait?: boolean;
  splitView?: boolean;
  camCrop?: CropBox;
  screenCrop?: CropBox;
  text?: string;
  title?: string;
  brandName?: string;
  live?: boolean;
  duration?: number;
  logo?: string | null;
  emojis?: EmojiInput[];
};

class BadRequestError extends Error {}

function parseAllowList(raw?: string): Set<string> {
  if (!raw) return new Set();
  return new Set(
    raw
      .split(",")
      .map((entry) => entry.trim().toLowerCase())
      .filter(Boolean),
  );
}

function resolveFontPath(): string | null {
  const candidates = [
    process.env.FFMPEG_FONT_FILE,
    "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
    "/usr/share/fonts/dejavu/DejaVuSans.ttf",
    "/System/Library/Fonts/Helvetica.ttc",
  ].filter((value): value is string => Boolean(value));

  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }

  return null;
}

function escapeFilterValue(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/:/g, "\\:").replace(/'/g, "\\'");
}

function escapeDrawText(value: string): string {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/:/g, "\\:")
    .replace(/'/g, "\\'")
    .replace(/%/g, "\\%")
    .replace(/\n/g, " ");
}

function isPrivateIp(ipAddress: string): boolean {
  if (net.isIPv4(ipAddress)) {
    const [a, b] = ipAddress.split(".").map((n) => Number.parseInt(n, 10));
    if (a === 10 || a === 127 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    return false;
  }

  if (net.isIPv6(ipAddress)) {
    const value = ipAddress.toLowerCase();
    if (value === "::1") return true;
    if (value.startsWith("fe8") || value.startsWith("fe9")) return true;
    if (value.startsWith("fea") || value.startsWith("feb")) return true;
    if (value.startsWith("fc") || value.startsWith("fd")) return true;
    if (value.startsWith("::ffff:")) {
      const mapped = value.substring("::ffff:".length);
      if (net.isIPv4(mapped)) return isPrivateIp(mapped);
    }
    return false;
  }

  return true;
}

function isHostAllowed(hostname: string, allowList: Set<string>): boolean {
  if (allowList.size === 0) return true;

  for (const entry of allowList) {
    if (entry.startsWith("*.")) {
      const suffix = entry.substring(2);
      if (hostname === suffix || hostname.endsWith(`.${suffix}`)) return true;
      continue;
    }

    if (hostname === entry) return true;
  }

  return false;
}

async function validateRemoteUrl(
  rawUrl: string,
  allowList: Set<string>,
): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new BadRequestError("Invalid URL");
  }

  if (!["http:", "https:"].includes(parsed.protocol)) {
    throw new BadRequestError("Only HTTP(S) URLs are allowed");
  }

  const hostname = parsed.hostname.toLowerCase();
  if (hostname === "localhost") {
    throw new BadRequestError("Localhost URLs are not allowed");
  }

  if (!isHostAllowed(hostname, allowList)) {
    throw new BadRequestError(`Host not allowed: ${hostname}`);
  }

  if (net.isIP(hostname) && isPrivateIp(hostname)) {
    throw new BadRequestError("Private IP URLs are not allowed");
  }

  try {
    const lookups = await dns.lookup(hostname, { all: true, verbatim: true });
    if (lookups.length === 0) {
      throw new BadRequestError("Could not resolve host");
    }
    if (lookups.some(({ address }) => isPrivateIp(address))) {
      throw new BadRequestError("Host resolves to private IP");
    }
  } catch (error) {
    if (error instanceof BadRequestError) throw error;
    throw new BadRequestError("Could not resolve host");
  }

  return parsed;
}

function decodeLogo(logo: string): { buffer: Buffer; extension: string } {
  const matches = logo.match(/^data:image\/([a-zA-Z0-9+.-]+);base64,(.+)$/);
  if (!matches || matches.length !== 3) {
    throw new BadRequestError("Logo must be a valid base64 image");
  }

  const mimeType = matches[1];
  const base64Data = matches[2];
  const buffer = Buffer.from(base64Data, "base64");
  if (buffer.length === 0 || buffer.length > MAX_MEDIA_BYTES) {
    throw new BadRequestError("Logo size is invalid");
  }

  let extension = "png";
  if (mimeType === "svg+xml") extension = "svg";
  else if (mimeType === "jpeg" || mimeType === "jpg") extension = "jpg";
  else if (mimeType === "gif") extension = "gif";
  else if (mimeType === "webp") extension = "webp";

  return { buffer, extension };
}

async function downloadToFile(
  sourceUrl: string,
  outputPath: string,
  maxBytes: number,
): Promise<void> {
  const response = await fetch(sourceUrl, {
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  });
  if (!response.ok) {
    throw new BadRequestError(`Failed to download media: ${response.status}`);
  }

  const contentLength = response.headers.get("content-length");
  if (contentLength) {
    const total = Number.parseInt(contentLength, 10);
    if (Number.isFinite(total) && total > maxBytes) {
      throw new BadRequestError("Media exceeds size limit");
    }
  }

  if (!response.body) {
    throw new BadRequestError("Media response body is empty");
  }

  const reader = response.body.getReader();
  const chunks: Buffer[] = [];
  let bytesRead = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    const chunk = Buffer.from(value);
    bytesRead += chunk.byteLength;
    if (bytesRead > maxBytes) {
      throw new BadRequestError("Media exceeds size limit");
    }

    chunks.push(chunk);
  }

  if (bytesRead === 0) {
    throw new BadRequestError("Downloaded media is empty");
  }

  fs.writeFileSync(outputPath, Buffer.concat(chunks));
}

function sanitizeTitle(title: string | undefined): string {
  if (!title) return "clip";

  const safe = title
    .replace(/[^a-zA-Z0-9]/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
  return safe || "clip";
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function validateCrop(crop?: CropBox): void {
  if (!crop) return;
  const values = [crop.x, crop.y, crop.w, crop.h];
  if (values.some((value) => typeof value !== "number" || !Number.isFinite(value))) {
    throw new BadRequestError("Invalid crop values");
  }

  if (crop.w <= 0 || crop.h <= 0 || crop.x < 0 || crop.y < 0) {
    throw new BadRequestError("Invalid crop bounds");
  }

  if (crop.x + crop.w > 1 || crop.y + crop.h > 1) {
    throw new BadRequestError("Crop exceeds frame bounds");
  }
}

export async function POST(req: NextRequest) {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "twitch-clipper-"));
  try {
    const body = (await req.json()) as RequestBody;
    const {
      videoUrl,
      startTime,
      endTime,
      portrait,
      text,
      splitView,
      camCrop,
      screenCrop,
      title,
      brandName,
      live,
      logo,
      emojis,
    } = body;

    if (!videoUrl) {
      throw new BadRequestError("videoUrl is required");
    }

    const videoUri = await validateRemoteUrl(videoUrl, ALLOWED_VIDEO_HOSTS);
    const clipIsLive = Boolean(live);

    if (!clipIsLive) {
      if (
        typeof startTime !== "number" ||
        typeof endTime !== "number" ||
        !Number.isFinite(startTime) ||
        !Number.isFinite(endTime)
      ) {
        throw new BadRequestError("startTime and endTime are required");
      }
      if (startTime < 0 || endTime <= startTime) {
        throw new BadRequestError("Invalid clip time range");
      }
      if (endTime - startTime > MAX_CLIP_DURATION_SECONDS) {
        throw new BadRequestError(
          `Clip duration cannot exceed ${MAX_CLIP_DURATION_SECONDS}s`,
        );
      }
    }

    let duration: number;
    if (clipIsLive) {
      const requested = body.duration ?? 30;
      if (
        typeof requested !== "number" ||
        !Number.isFinite(requested) ||
        requested <= 0
      ) {
        throw new BadRequestError("Invalid live duration");
      }

      duration = Math.min(requested, MAX_CLIP_DURATION_SECONDS);
    } else {
      duration = (endTime as number) - (startTime as number);
    }

    validateCrop(camCrop);
    validateCrop(screenCrop);

    let logoPath = "";
    if (logo) {
      const decodedLogo = decodeLogo(logo);
      logoPath = path.join(
        tempDir,
        `logo-${crypto.randomUUID()}.${decodedLogo.extension}`,
      );
      fs.writeFileSync(logoPath, decodedLogo.buffer);
    }
    if (logoPath && !fs.existsSync(logoPath)) {
      throw new BadRequestError("Failed to prepare logo");
    }

    const processedEmojis: { path: string; x: number; y: number; scale: number }[] = [];
    if (Array.isArray(emojis) && emojis.length > 0) {
      if (emojis.length > MAX_EMOJIS) {
        throw new BadRequestError(`Maximum ${MAX_EMOJIS} emojis are allowed`);
      }

      for (const [index, emoji] of emojis.entries()) {
        if (!emoji?.url) continue;

        if (!ALLOW_EXTERNAL_EMOJIS && !CURATED_EMOJI_URLS.has(emoji.url)) {
          throw new BadRequestError("Only curated emojis are allowed");
        }

        const emojiAllowList = ALLOW_EXTERNAL_EMOJIS
          ? ALLOWED_EMOJI_HOSTS
          : CURATED_EMOJI_HOSTS;
        await validateRemoteUrl(emoji.url, emojiAllowList);

        const emojiPath = path.join(tempDir, `emoji-${index}-${crypto.randomUUID()}.gif`);
        await downloadToFile(emoji.url, emojiPath, MAX_MEDIA_BYTES);

        processedEmojis.push({
          path: emojiPath,
          x: clamp(typeof emoji.x === "number" ? emoji.x : 0, 0, 100),
          y: clamp(typeof emoji.y === "number" ? emoji.y : 0, 0, 100),
          scale: clamp(typeof emoji.scale === "number" ? emoji.scale : 1, 0.2, 5),
        });
      }
    }

    const validTitle = sanitizeTitle(title);
    const filename = `${validTitle}-${Date.now()}.mp4`;
    const clipsDir = path.join(process.cwd(), "public", "clips");
    fs.mkdirSync(clipsDir, { recursive: true });
    const outputPath = path.join(clipsDir, filename);

    await new Promise<void>((resolve, reject) => {
      const command = ffmpeg(videoUri.toString());
      command.inputOptions(["-protocol_whitelist https,http,tcp,tls,crypto"]);

      if (clipIsLive) {
        command.inputOptions([`-sseof -${duration}`]);
        command.outputOptions([`-t ${duration}`]);
      } else {
        command.setStartTime(startTime as number).setDuration(duration);
      }

      if (logoPath) {
        command.input(logoPath);
      }

      processedEmojis.forEach((emoji) => {
        command.input(emoji.path);
      });

      command
        .output(outputPath)
        .on("end", () => resolve())
        .on("error", (err, _stdout, stderr) => {
          console.error("FFmpeg error:", err.message);
          console.error("FFmpeg stderr output:", stderr);
          reject(err);
        });

      const filters: string[] = [];
      let outputStream = "0:v";

      if (splitView && camCrop && screenCrop) {
        const camW = `iw*${camCrop.w}`;
        const camH = `ih*${camCrop.h}`;
        const camX = `iw*${camCrop.x}`;
        const camY = `ih*${camCrop.y}`;

        const screenW = `iw*${screenCrop.w}`;
        const screenH = `ih*${screenCrop.h}`;
        const screenX = `iw*${screenCrop.x}`;
        const screenY = `ih*${screenCrop.y}`;

        filters.push("[0:v]split=2[v1][v2]");
        filters.push(
          `[v1]crop=w=${camW}:h=${camH}:x=${camX}:y=${camY},scale=1080:576:force_original_aspect_ratio=increase,crop=1080:576[top]`,
        );
        filters.push(
          `[v2]crop=w=${screenW}:h=${screenH}:x=${screenX}:y=${screenY},scale=1080:1344:force_original_aspect_ratio=increase,crop=1080:1344[bottom]`,
        );
        filters.push("[top][bottom]vstack[base]");
        outputStream = "[base]";
      } else if (portrait) {
        if (screenCrop) {
          const cropW = `iw*${screenCrop.w}`;
          const cropH = `ih*${screenCrop.h}`;
          const cropX = `iw*${screenCrop.x}`;
          const cropY = `ih*${screenCrop.y}`;
          filters.push(
            `[0:v]crop=w=${cropW}:h=${cropH}:x=${cropX}:y=${cropY},scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920[base]`,
          );
        } else {
          filters.push("[0:v]crop=ih*(9/16):ih[base]");
        }
        outputStream = "[base]";
      } else {
        filters.push("[0:v]null[base]");
        outputStream = "[base]";
      }

      let inputIndex = 1;
      if (logoPath) {
        filters.push(`[${inputIndex}:v]scale=150:-1[logo]`);
        const nextStream = "[outv_logo]";
        filters.push(`${outputStream}[logo]overlay=main_w-overlay_w-20:20${nextStream}`);
        outputStream = nextStream;
        inputIndex++;
      }

      if (processedEmojis.length > 0) {
        processedEmojis.forEach((emoji, index) => {
          const streamName = `emoji${index}`;
          const width = Math.max(1, Math.round(64 * emoji.scale));
          const xValue = `main_w*${emoji.x / 100}`;
          const yValue = `main_h*${emoji.y / 100}`;
          filters.push(`[${inputIndex}:v]scale=${width}:-1[${streamName}]`);

          const nextStream = `[outv_emoji_${index}]`;
          filters.push(
            `${outputStream}[${streamName}]overlay=x=${xValue}:y=${yValue}${nextStream}`,
          );
          outputStream = nextStream;
          inputIndex++;
        });
      }

      const textFontOption = FONT_PATH
        ? `fontfile=${escapeFilterValue(FONT_PATH)}`
        : "font=Sans";

      if (text && !splitView) {
        const safeText = escapeDrawText(text);
        const nextStream = "[outv_text]";
        filters.push(
          `${outputStream}drawtext=${textFontOption}:text='${safeText}':fontcolor=white:fontsize=48:borderw=2:bordercolor=black:x=(w-text_w)/2:y=h-th-50${nextStream}`,
        );
        outputStream = nextStream;
      }

      if (brandName) {
        const safeBrandName = escapeDrawText(brandName);
        const nextStream = "[outv_brand]";
        filters.push(
          `${outputStream}drawtext=${textFontOption}:text='${safeBrandName}':fontcolor=white@0.8:fontsize=24:borderw=1:bordercolor=black:x=w-text_w-20:y=20${nextStream}`,
        );
        outputStream = nextStream;
      }

      const finalMap = outputStream.replace(/[\[\]]/g, "");
      command.complexFilter(filters, finalMap);
      command.outputOptions(["-map 0:a?", "-movflags +faststart"]);
      command.run();
    });

    return NextResponse.json({
      success: true,
      clipUrl: `/clips/${filename}`,
    });
  } catch (error) {
    if (error instanceof BadRequestError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    console.error("Clipping error:", error);
    return NextResponse.json({ error: "Failed to create clip" }, { status: 500 });
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
}
