const multer = require('multer');

// Files are kept in memory and written straight into the leave_requests
// table (LONGBLOB) rather than the filesystem — the Vercel serverless
// deployment has no writable/persistent disk to save uploads to.
const ALLOWED_MIMETYPES = new Set([
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
]);

const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5MB

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_FILE_SIZE_BYTES },
  fileFilter: (req, file, cb) => {
    if (!ALLOWED_MIMETYPES.has(file.mimetype)) {
      return cb(new Error('Unsupported file type. Please upload a PDF, Word document, or image (JPG/PNG/WEBP).'));
    }
    cb(null, true);
  }
});

/**
 * Wraps multer's single-file upload so its errors come back as the same
 * { success: false, message } JSON shape the rest of the API uses,
 * instead of multer's default error page/stack trace.
 */
function uploadDocument(req, res, next) {
  upload.single('document')(req, res, (err) => {
    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        return res.status(400).json({ success: false, message: 'Document is too large. Maximum file size is 5MB.' });
      }
      return res.status(400).json({ success: false, message: `Upload error: ${err.message}` });
    } else if (err) {
      return res.status(400).json({ success: false, message: err.message });
    }
    next();
  });
}

module.exports = { uploadDocument, MAX_FILE_SIZE_BYTES };
