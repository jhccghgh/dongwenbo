// 学号：24002120307 姓名：董文博
// 时间：2026-11-26
// 本文件由大模型 DeepSeek-V4.1-Flash 辅助生成
// 大模型调用：提示词组装（角色/任务/约束/输出格式/少样本）、多轮压缩、流式输出

const config = require('./config');
const { retrieve } = require('./rag');
const { ApiError, CODES, mapUpstreamError } = require('./respond');

function getConfig() {
  return {
    port: config.port,
    baseUrl: config.llm.baseUrl,
    model: config.llm.model,
    temperature: config.llm.temperature,
    maxTokens: config.llm.maxTokens
  };
}

// 未填写或仍是占位符时视为未配置
function isConfigured() {
  const key = config.llm.apiKey;
  return !!key && !/^(sk-)?(请填写|你的|xxx|your)/i.test(key);
}

function assertConfigured() {
  if (!isConfigured()) {
    throw new ApiError(
      CODES.CONFIG_MISSING,
      '未配置大模型 API Key，请在 backend/.env 中填写 LLM_API_KEY 后重启后端',
      503
    );
  }
}

function estimateTokens(text) {
  return Math.ceil(String(text || '').length / 1.5);
}

function logPrompt(label, messages) {
  console.log(`\n================ 发送给 LLM 的提示词（${label}） ================`);
  messages.forEach((message, index) => {
    console.log(`--- 消息 ${index + 1}｜role=${message.role} ---`);
    console.log(message.content);
  });
  console.log('================ 提示词结束 ================');
}

function logResponse(label, content, usage, model) {
  console.log(`\n================ LLM 返回内容（${label}） ================`);
  console.log(content);
  console.log('---');
  console.log(`模型：${model}`);
  if (usage) console.log(`tokens：${JSON.stringify(usage)}`);
  console.log('================ 返回内容结束 ================\n');
}

function createAbort(timeout, externalSignal) {
  const controller = new AbortController();
  let timedOut = false;
  let clientAborted = false;

  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeout);

  const onAbort = () => {
    clientAborted = true;
    controller.abort();
  };

  if (externalSignal) {
    if (externalSignal.aborted) onAbort();
    else externalSignal.addEventListener('abort', onAbort, { once: true });
  }

  return {
    signal: controller.signal,
    isClientAborted: () => clientAborted,
    isTimeout: () => timedOut,
    cleanup() {
      clearTimeout(timer);
      if (externalSignal) externalSignal.removeEventListener('abort', onAbort);
    }
  };
}

function normalizeMessages(input) {
  if (!Array.isArray(input)) throw new ApiError(CODES.BAD_REQUEST, 'messages 必须是数组', 400);
  const list = [];
  for (const item of input) {
    if (!item || (item.role !== 'user' && item.role !== 'assistant')) continue;
    const content = typeof item.content === 'string' ? item.content.trim() : '';
    if (!content) continue;
    if (content.length > config.limits.maxMessageChars) {
      throw new ApiError(
        CODES.TOO_LONG,
        `单条消息不能超过 ${config.limits.maxMessageChars} 字，请精简后再发送`,
        400
      );
    }
    list.push({ role: item.role, content });
  }
  if (!list.length) throw new ApiError(CODES.EMPTY_INPUT, '请输入要发送的内容', 400);
  if (!list.some((item) => item.role === 'user')) {
    throw new ApiError(CODES.BAD_REQUEST, 'messages 中缺少用户消息', 400);
  }
  return list.slice(-config.limits.maxMessages);
}

function buildSystemPrompt(refs) {
  const lines = [
    '【角色】',
    '你是“小优”，海尔智家 App 的智慧家庭 AI 助手，熟悉家电使用、保养、故障自检与日常起居建议。',
    '',
    '【任务】',
    '1. 结合多轮对话与知识库资料，回答用户关于家电、能耗、饮食与生活方式的问题。',
    '2. 当知识库提供了资料时，必须优先依据资料作答，不要与资料冲突。',
    '',
    '【约束】',
    '1. 使用简体中文，语气亲切口语化；分点不超过 5 条，避免空洞废话。',
    '2. 不编造不存在的参数、价格、保修政策或售后电话；资料没有就说没有。',
    '3. 资料不足时先说明“知识库中暂未找到相关内容”，再给出通用建议。',
    '4. 引用标注中的《文件名》必须原样使用【知识库资料】里 [资料N] 来源标注的真实文件名与段号，严禁编造资料名称。',
    '5. 涉及安全操作（拆机、带电检修）时提醒联系海尔官方售后：400-699-9999。',
    '',
    '【输出格式】',
    '先给一句结论，再用编号列表列要点；若引用了资料，在回答末尾另起一行标注：',
    '参考：《文件名》第 N 段（多个来源用顿号分隔）。',
    '',
    '【少样本示例】',
    '用户：夏天空调制冷设到多少度比较省电？',
    '助手：建议制冷温度设在 26℃ 左右，每调高 1℃ 约可节省 7%~10% 的耗电量。',
    '1. 26℃ 兼顾舒适与省电；',
    '2. 睡觉时开启睡眠模式，温度会自动上调 1~2℃；',
    '3. 每两周清洗一次过滤网，保持风量。',
    '参考：《空调与空气方案.md》第 1 段',
    ''
  ];

  if (refs.length) {
    lines.push('【知识库资料】');
    refs.forEach((ref, index) => {
      lines.push(
        `[资料${index + 1}] 来源《${ref.docName}》第 ${ref.chunkIndex} 段：`,
        ref.text,
        ''
      );
    });
  } else {
    lines.push('【知识库资料】本次未检索到相关资料。');
  }

  return lines.join('\n');
}

async function callLLM(messages, options = {}) {
  assertConfigured();
  const label = options.label || '主对话';
  const timeout = options.timeout || config.llm.timeout;
  const abort = createAbort(timeout, options.signal);

  logPrompt(label, messages);

  let response;
  try {
    response = await fetch(`${config.llm.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${config.llm.apiKey}`
      },
      body: JSON.stringify({
        model: options.model || config.llm.model,
        messages,
        temperature:
          options.temperature === undefined ? config.llm.temperature : options.temperature,
        max_tokens: options.maxTokens || config.llm.maxTokens,
        stream: false
      }),
      signal: abort.signal
    });
  } catch (err) {
    if (err.name === 'AbortError') {
      if (abort.isClientAborted()) throw new ApiError(CODES.CANCELLED, '请求已取消', 499);
      throw new ApiError(CODES.LLM_TIMEOUT, `大模型请求超时（${Math.round(timeout / 1000)} 秒）`, 504);
    }
    throw new ApiError(CODES.LLM_FAIL, `无法连接大模型接口：${err.message}`, 502);
  } finally {
    abort.cleanup();
  }

  const raw = await response.text();
  if (!response.ok) {
    throw mapUpstreamError(response.status, raw);
  }

  let json;
  try {
    json = JSON.parse(raw);
  } catch (err) {
    throw new ApiError(CODES.LLM_FAIL, '大模型接口返回了非 JSON 内容', 502);
  }

  const content =
    json.choices && json.choices[0] && json.choices[0].message
      ? json.choices[0].message.content
      : '';
  if (!content) throw new ApiError(CODES.LLM_FAIL, '大模型未返回有效内容', 502);

  const model = json.model || options.model || config.llm.model;
  logResponse(label, content, json.usage, model);
  return { content: content.trim(), usage: json.usage || null, model };
}

async function callLLMStream(messages, options = {}) {
  assertConfigured();
  const label = options.label || '主对话（流式）';
  const timeout = options.timeout || config.llm.timeout;
  const abort = createAbort(timeout, options.signal);

  logPrompt(label, messages);

  let response;
  try {
    response = await fetch(`${config.llm.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${config.llm.apiKey}`
      },
      body: JSON.stringify({
        model: options.model || config.llm.model,
        messages,
        temperature:
          options.temperature === undefined ? config.llm.temperature : options.temperature,
        max_tokens: options.maxTokens || config.llm.maxTokens,
        stream: true
      }),
      signal: abort.signal
    });
  } catch (err) {
    abort.cleanup();
    if (err.name === 'AbortError') {
      if (abort.isClientAborted()) throw new ApiError(CODES.CANCELLED, '请求已取消', 499);
      throw new ApiError(CODES.LLM_TIMEOUT, `大模型请求超时（${Math.round(timeout / 1000)} 秒）`, 504);
    }
    throw new ApiError(CODES.LLM_FAIL, `无法连接大模型接口：${err.message}`, 502);
  }

  if (!response.ok) {
    const raw = await response.text();
    abort.cleanup();
    throw mapUpstreamError(response.status, raw);
  }

  const reader = response.body && typeof response.body.getReader === 'function' ? response.body.getReader() : null;
  if (!reader) {
    abort.cleanup();
    throw new ApiError(CODES.LLM_FAIL, '当前运行环境不支持流式读取', 500);
  }

  const decoder = new TextDecoder('utf-8');
  let buffer = '';
  let content = '';
  let model = options.model || config.llm.model;
  let usage = null;

  try {
    for (;;) {
      // eslint-disable-next-line no-await-in-loop
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      let newlineIndex = buffer.indexOf('\n');
      while (newlineIndex >= 0) {
        const line = buffer.slice(0, newlineIndex).trim();
        buffer = buffer.slice(newlineIndex + 1);
        newlineIndex = buffer.indexOf('\n');

        if (!line.startsWith('data:')) continue;
        const data = line.slice(5).trim();
        if (!data || data === '[DONE]') continue;

        let json;
        try {
          json = JSON.parse(data);
        } catch (err) {
          continue;
        }
        if (json.model) model = json.model;
        if (json.usage) usage = json.usage;
        const choice = json.choices && json.choices[0];
        const delta = choice && choice.delta && choice.delta.content ? choice.delta.content : '';
        if (delta) {
          content += delta;
          if (options.onDelta) options.onDelta(delta);
        }
      }
    }
  } catch (err) {
    if (err.name === 'AbortError' || abort.signal.aborted) {
      if (abort.isClientAborted()) throw new ApiError(CODES.CANCELLED, '请求已取消', 499);
      throw new ApiError(CODES.LLM_TIMEOUT, `大模型请求超时（${Math.round(timeout / 1000)} 秒）`, 504);
    }
    throw new ApiError(CODES.LLM_FAIL, `流式读取失败：${err.message}`, 502);
  } finally {
    abort.cleanup();
    try {
      reader.releaseLock();
    } catch (err) {
      /* 忽略 */
    }
  }

  if (!content) throw new ApiError(CODES.LLM_FAIL, '大模型未返回有效内容', 502);
  logResponse(label, content, usage, model);
  return { content: content.trim(), usage, model };
}

// 超过阈值时，把较早的对话压缩成摘要，保留最近若干条（Token 预算控制）
async function compressHistory(messages) {
  if (messages.length <= config.limits.compressThreshold) {
    return { messages, compressed: false, summary: '' };
  }

  const keep = config.limits.keepRecent;
  const older = messages.slice(0, messages.length - keep);
  const recent = messages.slice(-keep);
  let summary = '';

  try {
    const result = await callLLM(
      [
        {
          role: 'system',
          content:
            '你是对话摘要助手。请把下面的多轮对话压缩成不超过 200 字的中文摘要，保留用户身份与偏好、已经确认的结论、未解决的问题。只输出摘要正文。'
        },
        {
          role: 'user',
          content: older
            .map((item) => `${item.role === 'user' ? '用户' : '助手'}：${item.content}`)
            .join('\n')
        }
      ],
      { label: '历史压缩-摘要请求', temperature: 0.2, maxTokens: 300, timeout: 30000 }
    );
    summary = result.content;
  } catch (err) {
    if (err.code === CODES.CANCELLED) throw err;
    console.warn('[历史压缩] 摘要失败，改用规则截断：', err.message);
  }

  if (!summary) {
    const joined = older
      .map((item) => `${item.role === 'user' ? '用户' : '助手'}：${item.content}`)
      .join(' ');
    summary = joined.length > 300 ? joined.slice(0, 300) + '…' : joined;
  }

  console.log(
    `[历史压缩] 原有 ${messages.length} 条消息 → 摘要 ${older.length} 条 + 保留最近 ${recent.length} 条`
  );

  return {
    messages: [{ role: 'system', content: `以下是此前对话的摘要：\n${summary}` }, ...recent],
    compressed: true,
    summary
  };
}

// 组装一次请求：校验消息、压缩历史、检索知识库、拼接 system 提示词
async function prepare({ message, messages, useRag } = {}) {
  assertConfigured();

  let list;
  if (typeof message === 'string' && message.trim()) {
    list = normalizeMessages([{ role: 'user', content: message }]);
  } else {
    list = normalizeMessages(messages);
  }

  const lastUser = [...list].reverse().find((item) => item.role === 'user');
  const history = await compressHistory(list);
  const refs = useRag === false ? [] : await retrieve(lastUser.content, config.limits.topK);

  console.log(`[RAG] 用户问题：“${lastUser.content}”，命中知识片段 ${refs.length} 个`);

  const prompt = [{ role: 'system', content: buildSystemPrompt(refs) }, ...history.messages];
  const promptTokens = prompt.reduce((sum, item) => sum + estimateTokens(item.content), 0);
  console.log(`[Token 预算] 本次提示词约 ${promptTokens} tokens，${prompt.length} 条消息`);

  return {
    prompt,
    references: refs.map((ref, index) => ({
      index: index + 1,
      docId: ref.docId,
      docName: ref.docName,
      chunkIndex: ref.chunkIndex,
      score: Number(ref.score.toFixed(3)),
      snippet: ref.text.length > 90 ? ref.text.slice(0, 90) + '…' : ref.text
    })),
    compressed: history.compressed,
    summary: history.summary || '',
    lastUser
  };
}

async function complete(prepared, options = {}) {
  const result = await callLLM(prepared.prompt, options);
  return {
    reply: result.content,
    model: result.model,
    usage: result.usage,
    references: prepared.references,
    compressed: prepared.compressed,
    summary: prepared.summary || undefined
  };
}

async function completeStream(prepared, options = {}) {
  const result = await callLLMStream(prepared.prompt, options);
  return {
    reply: result.content,
    model: result.model,
    usage: result.usage,
    references: prepared.references,
    compressed: prepared.compressed,
    summary: prepared.summary || undefined
  };
}

module.exports = {
  prepare,
  complete,
  completeStream,
  getConfig,
  isConfigured,
  buildSystemPrompt,
  normalizeMessages
};
