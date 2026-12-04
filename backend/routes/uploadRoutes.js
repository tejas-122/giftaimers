const { errorMessage } = require("../utils/security");
const express = require("express");
const router = express.Router();
const multer = require("multer");
const cloudinary = require("cloudinary").v2;
const { protectAdmin } = require("../middleware/auth");

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});

const storage = multer.memoryStorage();
const upload = multer({ storage, limits: { fileSize: 4 * 1024 * 1024, files: 1, fields: 0, parts: 1 } });

// POST /api/upload  (admin) - form-data field name: "image"
router.post("/", protectAdmin, upload.single("image"), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ message: "No file uploaded" });

    const b = req.file.buffer;
    const jpeg = b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;
    const png = b.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
    const webp = b.toString("ascii", 0, 4) === "RIFF" && b.toString("ascii", 8, 12) === "WEBP";
    if (!jpeg && !png && !webp) return res.status(400).json({ message: "Upload a JPEG, PNG or WebP image" });
    const streamUpload = () =>
      new Promise((resolve, reject) => {
        const stream = cloudinary.uploader.upload_stream(
          { folder: "giftaimers/products", resource_type: "image", allowed_formats: ["jpg", "png", "webp"], format: "webp", transformation: [{ width: 2000, height: 2000, crop: "limit" }] },
          (error, result) => (result ? resolve(result) : reject(error))
        );
        stream.end(req.file.buffer);
      });

    const result = await streamUpload();
    res.json({ url: result.secure_url, publicId: result.public_id });
  } catch (err) {
    res.status(err.status === 400 ? 400 : 500).json({ message: errorMessage(err) });
  }
});

module.exports = router;
