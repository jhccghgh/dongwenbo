// 学号：24002120307 姓名：董文博
// 时间：2026-11-26
// 本文件由大模型 DeepSeek-V4.1-Flash 辅助生成
// 文本向量化（硅基流动 /embeddings，OpenAI 兼容）；失败时上层自动回退关键词检索

const config = require('./config');

let warned = false;

function warnOnce(message) {
  if (warned) return;
  warned = true;
  console.warn('[向量化] ' + message + '，本次改用 TF-IDF 关键词检索');
}

function isEnabled() {
  return config.embedding.enabled && !!config.llm.apiKey;
}

async function requestEmbeddings(inputs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), config.embedding.timeout);
  try {
    const response = await fetch(`${config.llm.baseUrl}/embeddings`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${config.llm.apiKey}`
      },
      body: JSON.stringify({
        model: config.embedding.model,
        input: inputs,
        encoding_format: 'float'
      }),
      signal: controller.signal
    });
    const raw = await response.text();
    if (!response.ok) {
      throw new Error(`embeddings 接口返回 ${response.status}：${raw.slice(0, 160)}`);
    }
    const json = JSON.parse(raw);
    if (!json.data || json.data.length !== inputs.length) {
      throw new Error('embeddings 返回数量不匹配');
    }
    return json.data
      .sort((a, b) => a.index - b.index)
      .map((item) => (Array.isArray(item.embedding) ? item.embedding : null));
  } catch (err) {
    if (err.name === 'AbortError') throw new Error(`向量化超时（${config.embedding.timeout / 1000}s）`);
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

// 批量向量化，任何失败都返回 null（由检索层回退）
async function embedTexts(texts) {
  const list = (texts || []).map((item) => String(item || '').slice(0, 2000));
  if (!isEnabled() || !list.some((item) => item.trim())) return null;

  const vectors = [];
  try {
    for (let start = 0; start < list.length; start += config.embedding.batchSize) {
      const batch = list.slice(start, start + config.embedding.batchSize);
      // eslint-disable-next-line no-await-in-loop
      const result = await requestEmbeddings(batch);
      result.forEach((vector) => vectors.push(vector));
    }
    if (vectors.some((vector) => !vector)) throw new Error('部分向量为空');
    console.log(`[向量化] 已生成 ${vectors.length} 条向量（模型 ${config.embedding.model}）`);
    return vectors;
  } catch (err) {
    warnOnce(err.message);
    return null;
  }
}

async function embedOne(text) {
  const vectors = await embedTexts([text]);
  return vectors ? vectors[0] : null;
}

function cosine(a, b) {
  if (!Array.isArray(a) || !Array.isArray(b) || !a.length || a.length !== b.length) return 0;
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < a.length; i += 1) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  if (!na || !nb) return 0;
  return dot / (Math.sqrt(na) * Math.sqrt(nb));
}

module.exports = { embedTexts, embedOne, cosine, isEnabled };
