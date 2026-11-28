import multer from 'multer';
import path from 'node:path';
import fs from 'node:fs';
import { Request, Response, NextFunction } from 'express';
import { env } from '../config/env';
import { generateUuidV7 } from '../utils/uuid';

const uploadBaseDir = path.resolve(process.cwd(), env.UPLOAD_DIR);
const productsUploadDir = path.join(uploadBaseDir, 'products');
const bulkUploadDir = path.join(uploadBaseDir, 'bulk');

// Ensure upload directories exist
if (!fs.existsSync(productsUploadDir)) {
  fs.mkdirSync(productsUploadDir, { recursive: true });
}
if (!fs.existsSync(bulkUploadDir)) {
  fs.mkdirSync(bulkUploadDir, { recursive: true });
}

const IMAGE_MIME_TO_EXT: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/gif': '.gif',
};

const ALLOWED_IMAGE_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.webp', '.gif']);

function detectImageMimeFromHeader(header: Buffer): string | null {
  if (header.length >= 3 && header[0] === 0xff && header[1] === 0xd8 && header[2] === 0xff) {
    return 'image/jpeg';
  }
  if (
    header.length >= 8 &&
    header[0] === 0x89 &&
    header[1] === 0x50 &&
    header[2] === 0x4e &&
    header[3] === 0x47 &&
    header[4] === 0x0d &&
    header[5] === 0x0a &&
    header[6] === 0x1a &&
    header[7] === 0x0a
  ) {
    return 'image/png';
  }
  if (header.length >= 6) {
    const sig6 = header.subarray(0, 6).toString('ascii');
    if (sig6 === 'GIF87a' || sig6 === 'GIF89a') {
      return 'image/gif';
    }
  }
  if (
    header.length >= 12 &&
    header.subarray(0, 4).toString('ascii') === 'RIFF' &&
    header.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'image/webp';
  }
  return null;
}

// Multer storage for product images
const imageStorage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, productsUploadDir);
  },
  filename: (_req, file, cb) => {
    const safeExt = IMAGE_MIME_TO_EXT[file.mimetype] || '.bin';
    const uniqueName = `${generateUuidV7()}${safeExt}`;
    cb(null, uniqueName);
  },
});

const imageFileFilter = (
  _req: Express.Request,
  file: Express.Multer.File,
  cb: multer.FileFilterCallback
) => {
  const ext = path.extname(file.originalname).toLowerCase();
  if (file.mimetype in IMAGE_MIME_TO_EXT && ALLOWED_IMAGE_EXTENSIONS.has(ext)) {
    cb(null, true);
  } else {
    cb(new Error('Invalid file type: Only JPEG, PNG, WEBP, and GIF images are permitted.'));
  }
};

export async function verifyUploadedImageMagicBytes(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  if (!req.file) {
    next();
    return;
  }

  let handle: fs.promises.FileHandle | null = null;
  try {
    handle = await fs.promises.open(req.file.path, 'r');
    const buf = Buffer.alloc(12);
    const { bytesRead } = await handle.read(buf, 0, 12, 0);
    const detectedMime = detectImageMimeFromHeader(buf.subarray(0, bytesRead));

    if (!detectedMime || detectedMime !== req.file.mimetype) {
      await handle.close();
      handle = null;
      await fs.promises.unlink(req.file.path).catch(() => {});
      res.status(400).json({
        success: false,
        message: 'Invalid file type: File signature does not match the declared image format.',
      });
      return;
    }

    next();
  } catch (err) {
    if (handle) {
      await handle.close().catch(() => {});
    }
    await fs.promises.unlink(req.file.path).catch(() => {});
    next(err);
  } finally {
    if (handle) {
      await handle.close().catch(() => {});
    }
  }
}

export const uploadProductImage = multer({
  storage: imageStorage,
  limits: {
    fileSize: 10 * 1024 * 1024, // 10MB maximum for images
  },
  fileFilter: imageFileFilter,
});

// Multer storage for bulk upload files (CSV / Excel)
const bulkStorage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, bulkUploadDir);
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const uniqueName = `bulk_${generateUuidV7()}${ext}`;
    cb(null, uniqueName);
  },
});

const bulkFileFilter = (
  _req: Express.Request,
  file: Express.Multer.File,
  cb: multer.FileFilterCallback
) => {
  const ext = path.extname(file.originalname).toLowerCase();
  const allowedExtensions = ['.csv', '.xlsx', '.xls'];
  const allowedMimes = [
    'text/csv',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'application/octet-stream',
    'text/plain',
  ];

  if (allowedExtensions.includes(ext) || allowedMimes.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new Error('Invalid file type: Only CSV, XLSX, or XLS files are accepted for bulk upload.'));
  }
};

export const uploadBulkFile = multer({
  storage: bulkStorage,
  limits: {
    fileSize: env.MAX_FILE_SIZE_MB * 1024 * 1024,
  },
  fileFilter: bulkFileFilter,
});
