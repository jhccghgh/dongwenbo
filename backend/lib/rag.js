// 学号：24002120307 姓名：董文博
// 时间：2026-11-26
// 本文件由大模型 DeepSeek-V4.1-Flash 辅助生成
// RAG 核心：文档解析、文本切分、向量检索（失败回退中文 bigram TF-IDF）

const repo = require('./repo');
const embeddings = require('./embeddings');

const CHUNK_SIZE = 520;
const CHUNK_OVERLAP = 80;

function cleanText(text) {
  return String(text || '')
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

// TXT 默认按 UTF-8 解码，乱码比例较高时回退 GBK
function decodeBuffer(buffer) {
  const utf8 = new TextDecoder('utf-8').decode(buffer);
  const bad = (utf8.match(/\uFFFD/g) || []).length;
  if (bad / Math.max(utf8.length, 1) > 0.01) {
    try {
      return new TextDecoder('gbk').decode(buffer);
    } catch (err) {
      return utf8;
    }
  }
  return utf8;
}

async function parseDocument(buffer, ext) {
  if (ext === '.pdf') {
    const pdfParse = require('pdf-parse');
    const data = await pdfParse(buffer);
    return cleanText(data.text);
  }
  // .txt / .md
  return cleanText(decodeBuffer(buffer));
}

// 按标点/换行优先切分，块间保留少量重叠，避免语义被截断
function chunkText(text, size = CHUNK_SIZE, overlap = CHUNK_OVERLAP) {
  const content = cleanText(text);
  if (!content) return [];
  if (content.length <= size) return [content];

  const chunks = [];
  let start = 0;
  while (start < content.length) {
    let end = Math.min(start + size, content.length);
    if (end < content.length) {
      const windowText = content.slice(start, end);
      const mark = Math.max(
        windowText.lastIndexOf('。'),
        windowText.lastIndexOf('！'),
        windowText.lastIndexOf('？'),
        windowText.lastIndexOf('；'),
        windowText.lastIndexOf('\n'),
        windowText.lastIndexOf('.')
      );
      if (mark > size * 0.45) end = start + mark + 1;
    }
    const piece = content.slice(start, end).trim();
    if (piece.length >= 15) chunks.push(piece);
    if (end >= content.length) break;
    start = Math.max(end - overlap, start + 1);
  }
  return chunks;
}

// 中文按连续汉字段生成 bigram，英文/数字按词切分
function tokenize(text) {
  const lower = String(text || '').toLowerCase();
  const tokens = [];

  (lower.match(/[a-z][a-z0-9_-]{1,}/g) || []).forEach((word) => tokens.push(word));
  (lower.match(/[0-9]{2,}/g) || []).forEach((num) => tokens.push(num));

  (lower.match(/[\u4e00-\u9fa5]+/g) || []).forEach((run) => {
    if (run.length === 1) {
      tokens.push(run);
      return;
    }
    for (let i = 0; i < run.length - 1; i += 1) {
      tokens.push(run.slice(i, i + 2));
    }
  });

  return tokens;
}

function countTokens(tokens) {
  const map = new Map();
  tokens.forEach((token) => map.set(token, (map.get(token) || 0) + 1));
  return map;
}

function cosineScore(queryCounts, chunkCounts, idf) {
  let dot = 0;
  let queryNorm = 0;
  let chunkNorm = 0;

  queryCounts.forEach((count, token) => {
    const weight = (1 + Math.log(count)) * idf(token);
    queryNorm += weight * weight;
    const chunkWeight = chunkCounts.has(token)
      ? (1 + Math.log(chunkCounts.get(token))) * idf(token)
      : 0;
    dot += weight * chunkWeight;
  });
  chunkCounts.forEach((count, token) => {
    const weight = (1 + Math.log(count)) * idf(token);
    chunkNorm += weight * weight;
  });

  if (!queryNorm || !chunkNorm) return 0;
  return dot / (Math.sqrt(queryNorm) * Math.sqrt(chunkNorm));
}

function tfidfScores(queryTokens, chunks) {
  const chunkTokens = chunks.map((chunk) => tokenize(chunk.text));
  const documentFrequency = new Map();
  chunkTokens.forEach((tokens) => {
    new Set(tokens).forEach((token) => {
      documentFrequency.set(token, (documentFrequency.get(token) || 0) + 1);
    });
  });

  const total = chunks.length;
  const idf = (token) => Math.log((total + 1) / ((documentFrequency.get(token) || 0) + 1)) + 1;
  const queryCounts = countTokens(queryTokens);

  return chunks.map((chunk, index) => {
    let score = cosineScore(queryCounts, countTokens(chunkTokens[index]), idf);
    const nameHit = queryTokens.some((token) => chunk.docName.toLowerCase().includes(token));
    if (nameHit) score += 0.05;
    return score;
  });
}

// 返回与问题最相关的知识库片段（向量 + 关键词混合评分）
async function retrieve(query, topK = 4) {
  const chunks = await repo.get().kb.allChunks();
  if (!chunks.length) return [];

  const queryTokens = tokenize(query).filter((token) => token.length > 1 || /[a-z0-9]/.test(token));
  const keywords = tokenize(query);
  if (!keywords.length) return [];

  const keywordScores = tfidfScores(keywords, chunks);
  const maxKeyword = Math.max(...keywordScores, 0.0001);
  const hasVector = chunks.some((chunk) => Array.isArray(chunk.vector) && chunk.vector.length);
  const queryVector = hasVector && queryTokens.length ? await embeddings.embedOne(query) : null;

  const scored = chunks.map((chunk, index) => {
    const keywordScore = keywordScores[index];
    let score = keywordScore;
    if (queryVector && Array.isArray(chunk.vector) && chunk.vector.length) {
      const vectorScore = embeddings.cosine(queryVector, chunk.vector);
      score = 0.7 * Math.max(vectorScore, 0) + 0.3 * (keywordScore / maxKeyword);
    }
    return { ...chunk, score };
  });

  const threshold = queryVector ? 0.15 : 0.03;
  return scored
    .filter((chunk) => chunk.score > threshold)
    .sort((a, b) => b.score - a.score)
    .slice(0, topK);
}

module.exports = {
  parseDocument,
  chunkText,
  retrieve,
  tokenize,
  cleanText
};
