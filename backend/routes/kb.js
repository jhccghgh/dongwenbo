// 学号：24002120307 姓名：董文博
// 时间：2026-11-26
// 本文件由大模型 DeepSeek-V4.1-Flash 辅助生成
// 知识库接口：上传（格式校验/解析/切分/向量化入库）、列表、删除

const path = require('path');
const express = require('express');
const multer = require('multer');

const config = require('../lib/config');
const store = require('../lib/store');
const rag = require('../lib/rag');
const embeddings = require('../lib/embeddings');
const repo = require('../lib/repo');
const { ok, ApiError, CODES } = require('../lib/respond');

const router = express.Router();
const ALLOWED_EXT = ['.pdf', '.txt', '.md'];

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: config.limits.maxFileSize },
  fileFilter(req, file, callback) {
    const ext = path.extname(file.originalname || '').toLowerCase();
    if (!ALLOWED_EXT.includes(ext)) {
      return callback(new ApiError(CODES.FILE_INVALID, '仅支持 PDF / TXT / MD 文件', 400));
    }
    callback(null, true);
  }
});

// multipart 文件名按 UTF-8 处理，避免中文文档名乱码
function fixFileName(name) {
  if (!name) return '未命名文档';
  if (/[\u4e00-\u9fa5]/.test(name)) return name;
  const decoded = Buffer.from(name, 'latin1').toString('utf8');
  return decoded.includes('\uFFFD') ? name : decoded;
}

router.get('/kb/documents', async (req, res, next) => {
  try {
    const documents = await repo.get().kb.listDocuments();
    ok(res, { documents });
  } catch (err) {
    next(err);
  }
});

router.post('/kb/upload', upload.single('file'), async (req, res, next) => {
  try {
    if (!req.file) throw new ApiError(CODES.BAD_REQUEST, '请选择要上传的文件', 400);

    const name = fixFileName(req.file.originalname);
    const ext = path.extname(name).toLowerCase() || '.txt';
    if (!ALLOWED_EXT.includes(ext)) {
      throw new ApiError(CODES.FILE_INVALID, '仅支持 PDF / TXT / MD 文件', 400);
    }

    let text = '';
    try {
      text = await rag.parseDocument(req.file.buffer, ext);
    } catch (err) {
      throw new ApiError(
        CODES.FILE_INVALID,
        `解析 ${ext.slice(1).toUpperCase()} 失败：${err.message}`,
        400
      );
    }
    if (text.length < 20) {
      throw new ApiError(
        CODES.FILE_INVALID,
        '文档内容过少或无法解析出文字（扫描版 PDF 需先做 OCR 识别）',
        400
      );
    }

    const rawChunks = rag.chunkText(text);
    if (!rawChunks.length) throw new ApiError(CODES.FILE_INVALID, '文档切分后没有有效内容', 400);

    // 向量化入库；平台不支持或失败时 vector 为 null，检索自动回退 TF-IDF
    const vectors = await embeddings.embedTexts(rawChunks);
    const chunks = rawChunks.map((chunk, index) => ({
      text: chunk,
      vector: vectors ? vectors[index] : null
    }));

    const id = 'doc_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    const filePath = store.saveUploadFile(id, ext, req.file.buffer);

    const document = {
      id,
      name,
      type: ext.slice(1),
      size: req.file.size,
      chars: text.length,
      status: 'ready',
      filePath,
      chunks,
      createdAt: new Date().toISOString()
    };
    await repo.get().kb.addDocument(document);

    console.log(
      `[知识库] 已入库《${name}》：${text.length} 字，${chunks.length} 个片段，向量 ${
        vectors ? '已生成' : '未生成（回退关键词检索）'
      }`
    );

    ok(
      res,
      {
        document: {
          id,
          name,
          type: document.type,
          size: document.size,
          chars: document.chars,
          status: document.status,
          chunks: chunks.length,
          createdAt: document.createdAt
        },
        vectorized: !!vectors,
        preview: text.slice(0, 200)
      },
      '上传并解析成功'
    );
  } catch (err) {
    next(err);
  }
});

router.delete('/kb/documents/:id', async (req, res, next) => {
  try {
    const result = await repo.get().kb.removeDocument(req.params.id);
    if (!result || !result.ok) throw new ApiError(CODES.NOT_FOUND, '文档不存在或已被删除', 404);
    if (result.filePath) store.removeFileQuietly(result.filePath);
    console.log(`[知识库] 已删除文档 ${req.params.id}`);
    ok(res, { id: req.params.id }, '文档已删除');
  } catch (err) {
    next(err);
  }
});

module.exports = router;
