// 姓名：董文博 | 学号：24002120307
// 时间：2026-12-12
// 本文件由大模型 GLM-5.3-Flash 辅助生成
// 知识库自动播种：服务器启动时若知识库为空，自动把 backend/kb-docs 下的知识文档
// 解析、切分、向量化并入库，保证云端临时数据目录重启后 RAG 仍开箱即用

const fs = require('fs');
const path = require('path');

const repo = require('./repo');
const rag = require('./rag');
const embeddings = require('./embeddings');
const store = require('./store');

const KB_DOCS_DIR = path.join(__dirname, '..', 'kb-docs');
const ALLOWED_EXT = ['.pdf', '.txt', '.md'];

async function seedKbIfEmpty() {
  try {
    const stats = await repo.get().kb.stats();
    if (stats.documents > 0) {
      console.log(`[知识库播种] 已有 ${stats.documents} 篇文档，跳过播种`);
      return;
    }
    const files = fs.existsSync(KB_DOCS_DIR)
      ? fs.readdirSync(KB_DOCS_DIR).filter((f) => ALLOWED_EXT.includes(path.extname(f).toLowerCase()))
      : [];
    if (!files.length) {
      console.log('[知识库播种] kb-docs 目录没有可入库的文档');
      return;
    }

    console.log(`[知识库播种] 知识库为空，开始自动入库 ${files.length} 篇文档…`);
    let docs = 0;
    let chunks = 0;
    let vectorized = 0;
    for (const file of files) {
      const ext = path.extname(file).toLowerCase();
      try {
        const buffer = fs.readFileSync(path.join(KB_DOCS_DIR, file));
        const text = await rag.parseDocument(buffer, ext);
        if (text.length < 20) throw new Error('文档内容过少');
        const rawChunks = rag.chunkText(text);
        if (!rawChunks.length) throw new Error('切分后没有有效内容');

        // 向量化；平台不支持或失败时 vector 为 null，检索自动回退 TF-IDF
        // eslint-disable-next-line no-await-in-loop
        const vectors = await embeddings.embedTexts(rawChunks);
        if (vectors) vectorized += 1;

        const id = 'doc_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
        const filePath = store.saveUploadFile(id, ext, buffer);
        // eslint-disable-next-line no-await-in-loop
        await repo.get().kb.addDocument({
          id,
          name: file,
          type: ext.slice(1),
          size: buffer.length,
          chars: text.length,
          status: 'ready',
          filePath,
          chunks: rawChunks.map((chunk, index) => ({
            text: chunk,
            vector: vectors ? vectors[index] : null
          })),
          createdAt: new Date().toISOString()
        });
        docs += 1;
        chunks += rawChunks.length;
        console.log(
          `[知识库播种] 《${file}》：${text.length} 字 / ${rawChunks.length} 片段${vectors ? '（已向量化）' : '（TF-IDF 回退）'}`
        );
      } catch (err) {
        console.warn(`[知识库播种] ${file} 入库失败：${err.message}`);
      }
    }
    console.log(`[知识库播种] 完成：新增 ${docs} 篇文档 / ${chunks} 个片段（${vectorized} 篇已向量化）`);
  } catch (err) {
    console.warn('[知识库播种] 执行失败：', err.message);
  }
}

module.exports = { seedKbIfEmpty };
