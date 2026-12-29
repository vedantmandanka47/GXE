const multer = require('multer');
const path = require('path');

const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5MB — matches Supabase Storage bucket limit

const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/pjpeg',
  'image/png',
  'image/webp',
  'application/pdf'
]);

const ALLOWED_EXTENSIONS = new Set([
  '.jpg',
  '.jpeg',
  '.png',
  '.webp',
  '.pdf'
]);

/**
 * Validates file signature / magic bytes from buffer
 * @param {Buffer} buffer 
 * @param {string} mimeType 
 * @returns {boolean}
 */
function validateMagicBytes(buffer, mimeType) {
  if (!buffer || buffer.length < 4) return false;

  // JPEG: FF D8 FF (image/jpeg, image/jpg, image/pjpeg)
  if (mimeType === 'image/jpeg' || mimeType === 'image/jpg' || mimeType === 'image/pjpeg') {
    return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (mimeType === 'image/png') {
    return (
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47
    );
  }

  // WebP: RIFF....WEBP (52 49 46 46 .... 57 45 42 50)
  if (mimeType === 'image/webp') {
    if (buffer.length < 12) return false;
    const isRiff =
      buffer[0] === 0x52 &&
      buffer[1] === 0x49 &&
      buffer[2] === 0x46 &&
      buffer[3] === 0x46;
    const isWebp =
      buffer[8] === 0x57 &&
      buffer[9] === 0x45 &&
      buffer[10] === 0x42 &&
      buffer[11] === 0x50;
    return isRiff && isWebp;
  }

  // PDF: %PDF (25 50 44 46)
  if (mimeType === 'application/pdf') {
    return (
      buffer[0] === 0x25 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x44 &&
      buffer[3] === 0x46
    );
  }

  return false;
}

const memoryUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_FILE_SIZE,
    files: 1
  },
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (!ALLOWED_EXTENSIONS.has(ext) || !ALLOWED_MIME_TYPES.has(file.mimetype)) {
      const err = new Error('Unsupported file type. Only JPEG, PNG, WebP, and PDF are allowed.');
      err.code = 'UNSUPPORTED_MEDIA_TYPE';
      return cb(err);
    }
    cb(null, true);
  }
}).single('idCard');

function uploadIdCardMiddleware(req, res, next) {
  memoryUpload(req, res, (err) => {
    if (err) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        return res.status(413).json({
          success: false,
          message: 'File too large. Maximum allowed size is 5MB.'
        });
      }
      if (err.code === 'UNSUPPORTED_MEDIA_TYPE') {
        return res.status(415).json({
          success: false,
          message: err.message
        });
      }
      return res.status(400).json({
        success: false,
        message: err.message || 'File upload error.'
      });
    }

    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: 'No file uploaded. Please attach an institute ID card under field name "idCard".'
      });
    }

    // Inspect actual file bytes
    if (!validateMagicBytes(req.file.buffer, req.file.mimetype)) {
      return res.status(415).json({
        success: false,
        message: 'File content does not match its reported format/MIME type.'
      });
    }

    next();
  });
}

const pdfMemoryUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 15 * 1024 * 1024, // 15MB limit for problem statement PDF
    files: 1
  },
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (ext !== '.pdf' || file.mimetype !== 'application/pdf') {
      const err = new Error('Invalid file type. Only PDF documents (.pdf) are allowed.');
      err.code = 'UNSUPPORTED_MEDIA_TYPE';
      return cb(err);
    }
    cb(null, true);
  }
}).single('pdf');

function uploadPdfMiddleware(req, res, next) {
  pdfMemoryUpload(req, res, (err) => {
    if (err) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        return res.status(413).json({
          success: false,
          message: 'PDF file too large. Maximum allowed size is 15MB.'
        });
      }
      if (err.code === 'UNSUPPORTED_MEDIA_TYPE') {
        return res.status(415).json({
          success: false,
          message: err.message
        });
      }
      return res.status(400).json({
        success: false,
        message: err.message || 'PDF upload error.'
      });
    }

    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: 'No file uploaded. Please attach a PDF document under field name "pdf".'
      });
    }

    const bytes = req.file.buffer;
    if (!/^%PDF-[12]\.\d/.test(bytes.subarray(0, 8).toString('latin1')) ||
        !/%%EOF\s*$/.test(bytes.subarray(-1024).toString('latin1'))) {
      return res.status(415).json({
        success: false,
        message: 'File content is not a valid PDF document.'
      });
    }

    next();
  });
}

module.exports = {
  uploadIdCardMiddleware,
  uploadPdfMiddleware,
  validateMagicBytes,
  ALLOWED_MIME_TYPES,
  ALLOWED_EXTENSIONS,
  MAX_FILE_SIZE
};
