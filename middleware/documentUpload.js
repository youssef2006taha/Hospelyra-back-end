import multer from "multer";
import AppError from "../utils/AppError.js";

export const MAX_DOCUMENT_SIZE = 5 * 1024 * 1024;
export const MAX_OWNERSHIP_FILES = 5;

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_DOCUMENT_SIZE,
    files: MAX_OWNERSHIP_FILES,
  },
});

export const receiveDocument = (fieldName, multiple = false) => (request, response, next) => {
  const receive = multiple
    ? upload.array(fieldName, MAX_OWNERSHIP_FILES)
    : upload.single(fieldName);

  receive(request, response, (error) => {
    if (!error) {
      return next();
    }

    if (error instanceof multer.MulterError && error.code === "LIMIT_FILE_SIZE") {
      return next(new AppError(413, "Document exceeds the 5 MB size limit"));
    }
    if (error instanceof multer.MulterError && error.code === "LIMIT_UNEXPECTED_FILE") {
      return next(new AppError(400, "Unexpected document field or too many files"));
    }
    return next(new AppError(400, "Invalid document upload"));
  });
};
