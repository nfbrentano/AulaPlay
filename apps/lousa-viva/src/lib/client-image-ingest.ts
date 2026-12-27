export const MAX_LAUNCHER_IMAGES = 15;
export const MAX_CLIENT_IMAGE_DIMENSION = 1280;
export const CLIENT_IMAGE_JPEG_QUALITY = 0.78;
export const MAX_CLIENT_RAW_IMAGE_BYTES = 20 * 1024 * 1024; // 20 MB pre-compression safety guard

export const SUPPORTED_DOCUMENT_EXTENSIONS = [
  ".pdf",
  ".pptx",
  ".txt",
  ".json",
] as const;

export const UNIFIED_UPLOAD_ACCEPT =
  "image/png,image/jpeg,image/webp,.pdf,.pptx,.txt,.json,.aulaplay.json";

export function isSupportedLessonDocument(file: { name: string }): boolean {
  const lower = file.name.trim().toLowerCase();
  return SUPPORTED_DOCUMENT_EXTENSIONS.some((ext) => lower.endsWith(ext));
}

export interface UnifiedUploadClassification<
  T extends { name: string; type: string; size?: number },
> {
  kind: "document" | "images" | "empty";
  document: T | null;
  images: T[];
  rejectedNames: string[];
  mixedWarning: boolean;
  extraDocumentsCount: number;
}

/** Splits a mixed selection/drop into a single lesson document or a batch of slide images. */
export function classifyUnifiedUploadFiles<
  T extends { name: string; type: string; size?: number },
>(files: readonly T[]): UnifiedUploadClassification<T> {
  const documents: T[] = [];
  const images: T[] = [];
  const rejectedNames: string[] = [];

  for (const file of files) {
    if (isSupportedLessonDocument(file)) {
      documents.push(file);
      continue;
    }
    const ext = extractExtension(file.name);
    const normalizedType = file.type?.trim().toLowerCase() || "";
    const looksLikeSupportedImage =
      (ext && ext in EXTENSION_TO_MIME && (!normalizedType || ALLOWED_MIME_SET.has(normalizedType))) ||
      (!ext && ALLOWED_MIME_SET.has(normalizedType));
    if (looksLikeSupportedImage) {
      images.push(file);
    } else {
      rejectedNames.push(file.name?.trim() || "arquivo");
    }
  }

  if (documents.length > 0) {
    return {
      kind: "document",
      document: documents[0]!,
      images: [],
      rejectedNames,
      mixedWarning: images.length > 0,
      extraDocumentsCount: Math.max(0, documents.length - 1),
    };
  }
  if (images.length > 0) {
    return {
      kind: "images",
      document: null,
      images,
      rejectedNames,
      mixedWarning: false,
      extraDocumentsCount: 0,
    };
  }
  return {
    kind: "empty",
    document: null,
    images: [],
    rejectedNames,
    mixedWarning: false,
    extraDocumentsCount: 0,
  };
}

export type SupportedClientImageMime =
  | "image/png"
  | "image/jpeg"
  | "image/webp";

const ALLOWED_MIME_SET = new Set<string>([
  "image/png",
  "image/jpeg",
  "image/webp",
]);

const EXTENSION_TO_MIME: Record<string, SupportedClientImageMime> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
};

function extractExtension(filename: string): string {
  const parts = filename.trim().toLowerCase().split(".");
  return parts.length > 1 ? (parts[parts.length - 1] ?? "") : "";
}

export type SlideImageValidationResult =
  | { ok: true; mimeType: SupportedClientImageMime }
  | { ok: false; error: string };

export function validateSlideImageFile(file: {
  name: string;
  type: string;
  size?: number;
}): SlideImageValidationResult {
  const displayName = file.name?.trim() || "arquivo";
  const normalizedType = file.type?.trim().toLowerCase() || "";
  const ext = extractExtension(displayName);

  // Explicit rejection for SVG and other non-raster image types even if MIME starts with image/
  if (normalizedType === "image/svg+xml" || ext === "svg") {
    return {
      ok: false,
      error: `Arquivo "${displayName}" não é suportado (.svg). Envie ou cole apenas imagens PNG, JPG ou WebP.`,
    };
  }

  let resolvedMime: SupportedClientImageMime | null = null;
  if (normalizedType) {
    if (ALLOWED_MIME_SET.has(normalizedType)) {
      resolvedMime = normalizedType as SupportedClientImageMime;
    } else {
      return {
        ok: false,
        error: `Formato não suportado para "${displayName}" (${normalizedType}). Envie ou cole apenas imagens PNG, JPG ou WebP.`,
      };
    }
  } else if (ext && ext in EXTENSION_TO_MIME) {
    resolvedMime = EXTENSION_TO_MIME[ext]!;
  } else {
    return {
      ok: false,
      error: `Formato não suportado para "${displayName}". Envie ou cole apenas imagens PNG, JPG ou WebP.`,
    };
  }

  // Catch renamed executables or non-image extensions masquerading without valid image ext
  if (ext && !(ext in EXTENSION_TO_MIME)) {
    return {
      ok: false,
      error: `Extensão não suportada em "${displayName}". Envie ou cole apenas imagens .png, .jpg ou .webp.`,
    };
  }

  if (
    typeof file.size === "number" &&
    file.size > MAX_CLIENT_RAW_IMAGE_BYTES
  ) {
    return {
      ok: false,
      error: `A imagem "${displayName}" excede o limite de 20 MB.`,
    };
  }

  return { ok: true, mimeType: resolvedMime };
}

export interface SlideImageBatchFilterResult<T extends { name: string; type: string; size?: number }> {
  accepted: T[];
  rejectedMessages: string[];
  truncatedCount: number;
}

export function filterSlideImageBatch<
  T extends { name: string; type: string; size?: number },
>(
  incomingFiles: readonly T[],
  existingCount: number,
  maxImages: number = MAX_LAUNCHER_IMAGES,
): SlideImageBatchFilterResult<T> {
  const accepted: T[] = [];
  const rejectedMessages: string[] = [];
  let truncatedCount = 0;
  let remainingSlots = Math.max(0, maxImages - existingCount);

  for (const file of incomingFiles) {
    const check = validateSlideImageFile(file);
    if (!check.ok) {
      rejectedMessages.push(check.error);
      continue;
    }
    if (remainingSlots <= 0) {
      truncatedCount += 1;
      continue;
    }
    accepted.push(file);
    remainingSlots -= 1;
  }

  return { accepted, rejectedMessages, truncatedCount };
}

export function extractClipboardFiles(
  clipboardData: DataTransfer | null,
): File[] {
  if (!clipboardData) {
    return [];
  }
  const collected: File[] = [];
  if (clipboardData.items && clipboardData.items.length > 0) {
    for (let i = 0; i < clipboardData.items.length; i += 1) {
      const item = clipboardData.items[i];
      if (item && item.kind === "file") {
        const file = item.getAsFile();
        if (file) {
          collected.push(file);
        }
      }
    }
  }
  if (collected.length === 0 && clipboardData.files && clipboardData.files.length > 0) {
    for (let i = 0; i < clipboardData.files.length; i += 1) {
      const file = clipboardData.files[i];
      if (file) {
        collected.push(file);
      }
    }
  }
  return collected;
}

function readBlobAsDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        resolve(reader.result);
      } else {
        reject(new Error("Falha ao ler a imagem selecionada."));
      }
    };
    reader.onerror = () => reject(new Error("Falha ao ler a imagem selecionada."));
    reader.readAsDataURL(blob);
  });
}

function loadImageElement(file: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error("Não foi possível decodificar a imagem."));
    };
    img.src = objectUrl;
  });
}

export async function compressImageFileToJpegDataUrl(
  file: File,
  options: {
    maxDimension?: number;
    quality?: number;
  } = {},
): Promise<string> {
  const maxDimension = options.maxDimension ?? MAX_CLIENT_IMAGE_DIMENSION;
  const quality = options.quality ?? CLIENT_IMAGE_JPEG_QUALITY;

  let source: CanvasImageSource | null = null;
  let width = 0;
  let height = 0;
  let closeBitmap: (() => void) | null = null;

  try {
    if (typeof createImageBitmap === "function") {
      try {
        const bitmap = await createImageBitmap(file);
        source = bitmap;
        width = bitmap.width;
        height = bitmap.height;
        closeBitmap = () => bitmap.close();
      } catch {
        // Fallback to HTMLImageElement below
      }
    }

    if (!source) {
      const img = await loadImageElement(file);
      source = img;
      width = img.naturalWidth || img.width;
      height = img.naturalHeight || img.height;
    }

    if (width <= 0 || height <= 0) {
      return await readBlobAsDataUrl(file);
    }

    const largestSide = Math.max(width, height);
    const scale = largestSide > maxDimension ? maxDimension / largestSide : 1;
    const targetWidth = Math.max(1, Math.round(width * scale));
    const targetHeight = Math.max(1, Math.round(height * scale));

    const canvas = document.createElement("canvas");
    canvas.width = targetWidth;
    canvas.height = targetHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      return await readBlobAsDataUrl(file);
    }

    // Fill solid white behind transparent PNGs/WebPs before JPEG encoding
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, targetWidth, targetHeight);
    ctx.drawImage(source, 0, 0, targetWidth, targetHeight);

    const compressed = canvas.toDataURL("image/jpeg", quality);
    if (compressed.startsWith("data:image/jpeg;base64,")) {
      return compressed;
    }
    return await readBlobAsDataUrl(file);
  } finally {
    if (closeBitmap) {
      try {
        closeBitmap();
      } catch {
        // Ignore cleanup errors
      }
    }
  }
}
