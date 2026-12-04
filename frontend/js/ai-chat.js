// 学号：24002120307 姓名：董文博
// 时间：2026-11-26
// 本文件由大模型 DeepSeek-V4.1-Flash 辅助生成
// AI 小优前端：真实后端接口、SSE 流式输出、Markdown 渲染、会话管理、知识库上传进度

(function () {
  'use strict';

  var MAX_INPUT = 4000;
  var RAG_KEY = 'dwb_ai_rag_enabled';

  var state = {
    apiBase: '',
    apiReady: false,
    sessionId: null,
    messages: [],
    sending: false,
    controller: null,
    currentBot: null
  };

  /* ---------------- 基础工具 ---------------- */

  function $(id) {
    return document.getElementById(id);
  }

  function apiUrl(path) {
    return state.apiBase + path;
  }

  function log(tag, color, payload) {
    console.log('%c[小优]' + tag, 'color:' + color + ';font-weight:600', payload);
  }

  function scrollBottom(force) {
    var scroller = $('aiScroll');
    if (!scroller) return;
    if (force || scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight < 180) {
      scroller.scrollTop = scroller.scrollHeight;
    }
  }

  function friendlyError(err) {
    var message = (err && err.message) || '网络异常';
    if (/failed to fetch|networkerror|load failed|fetch failed/i.test(message)) {
      return '无法连接后端服务，请确认已启动 backend（默认端口 8307）';
    }
    return message;
  }

  function showToast(text) {
    var toast = document.createElement('div');
    toast.className = 'ai-toast';
    toast.textContent = text;
    document.body.appendChild(toast);
    setTimeout(function () {
      toast.classList.add('out');
    }, 1800);
    setTimeout(function () {
      if (toast.parentNode) toast.parentNode.removeChild(toast);
    }, 2400);
  }

  function formatSize(bytes) {
    if (!bytes) return '0KB';
    if (bytes < 1024) return bytes + 'B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + 'KB';
    return (bytes / 1024 / 1024).toFixed(1) + 'MB';
  }

  /* ---------------- Markdown 渲染（原生实现，无第三方库） ---------------- */

  function escapeHtml(text) {
    return String(text)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function inlineFormat(text) {
    var s = escapeHtml(text);
    s = s.replace(/`([^`]+)`/g, '<code>$1</code>');
    s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    s = s.replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<em>$2</em>');
    s = s.replace(
      /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g,
      '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>'
    );
    return s;
  }

  function codeBlockHtml(lang, code) {
    return (
      '<pre class="md-code"><button class="md-copy" type="button">复制</button>' +
      '<code data-lang="' +
      escapeHtml(lang || 'text') +
      '">' +
      escapeHtml(code.replace(/\n$/, '')) +
      '</code></pre>'
    );
  }

  function renderMarkdown(source) {
    var src = String(source || '').replace(/\r\n?/g, '\n');
    // 流式输出时可能出现未闭合代码块，先补齐以便正常渲染
    if ((src.match(/```/g) || []).length % 2 === 1) src += '\n```';

    var codes = [];
    src = src.replace(/```([^\n`]*)\n([\s\S]*?)```/g, function (match, lang, code) {
      codes.push({ lang: lang.trim(), code: code });
      return '\n@@CODE' + (codes.length - 1) + '@@\n';
    });

    var lines = src.split('\n');
    var html = [];
    var listType = null;

    function closeList() {
      if (listType) {
        html.push('</' + listType + '>');
        listType = null;
      }
    }

    lines.forEach(function (raw) {
      var line = raw.trim();
      var codeMatch = line.match(/^@@CODE(\d+)@@$/);
      if (codeMatch) {
        closeList();
        var block = codes[Number(codeMatch[1])];
        html.push(codeBlockHtml(block.lang, block.code));
        return;
      }
      if (!line) {
        closeList();
        return;
      }

      var heading = line.match(/^(#{1,6})\s+(.*)$/);
      if (heading) {
        closeList();
        var level = heading[1].length;
        html.push('<h' + level + '>' + inlineFormat(heading[2]) + '</h' + level + '>');
        return;
      }

      var unordered = line.match(/^[-*]\s+(.*)$/);
      if (unordered) {
        if (listType !== 'ul') {
          closeList();
          listType = 'ul';
          html.push('<ul>');
        }
        html.push('<li>' + inlineFormat(unordered[1]) + '</li>');
        return;
      }

      var ordered = line.match(/^\d+[.)]\s+(.*)$/);
      if (ordered) {
        if (listType !== 'ol') {
          closeList();
          listType = 'ol';
          html.push('<ol>');
        }
        html.push('<li>' + inlineFormat(ordered[1]) + '</li>');
        return;
      }

      if (/^>\s?/.test(line)) {
        closeList();
        html.push('<blockquote>' + inlineFormat(line.replace(/^>\s?/, '')) + '</blockquote>');
        return;
      }

      if (/^(-{3,}|\*{3,})$/.test(line)) {
        closeList();
        html.push('<hr>');
        return;
      }

      closeList();
      html.push('<p>' + inlineFormat(line) + '</p>');
    });
    closeList();

    return html.join('');
  }

  /* ---------------- 后端探测与通用请求 ---------------- */

  function probe(base) {
    var controller = new AbortController();
    var timer = setTimeout(function () {
      controller.abort();
    }, 1500);
    return fetch(base + '/api/health', { signal: controller.signal })
      .then(function (response) {
        return response.json();
      })
      .then(function (json) {
        return !!(json && json.code === 0 && json.data && json.data.ok);
      })
      .catch(function () {
        return false;
      })
      .finally(function () {
        clearTimeout(timer);
      });
  }

  async function detectApi() {
    var candidates = [];

    // 同源访问（http://localhost:8307/ai.html）优先
    if (location.protocol === 'http:' || location.protocol === 'https:') {
      candidates.push('');
    }
    candidates.push('http://localhost:8307', 'http://127.0.0.1:8307');
    candidates.push('http://localhost:3000', 'http://127.0.0.1:3000');

    for (var i = 0; i < candidates.length; i += 1) {
      // eslint-disable-next-line no-await-in-loop
      var ok = await probe(candidates[i]);
      if (ok) {
        state.apiBase = candidates[i];
        state.apiReady = true;
        log('[接口] 已连接后端 ' + (candidates[i] || location.origin), '#2979ff');
        return true;
      }
    }
    state.apiReady = false;
    console.error('[小优][错误] 未检测到后端服务，请先启动 backend');
    return false;
  }

  async function api(method, path, body) {
    var options = { method: method, headers: {} };
    if (body !== undefined) {
      options.headers['Content-Type'] = 'application/json';
      options.body = JSON.stringify(body);
    }

    log('[请求]', '#2979ff', { method: method, url: apiUrl(path), body: body });
    var response = await fetch(apiUrl(path), options);
    var json = null;
    try {
      json = await response.json();
    } catch (err) {
      json = null;
    }
    log('[响应]', '#2ecc71', { status: response.status, url: path, body: json });

    if (!response.ok || !json || json.code !== 0) {
      throw new Error((json && json.msg) || '请求失败（HTTP ' + response.status + '）');
    }
    return json;
  }

  /* ---------------- 聊天气泡 ---------------- */

  function hideWelcome() {
    var welcome = $('aiWelcome');
    if (welcome) welcome.classList.add('hide');
  }

  function showWelcome() {
    var welcome = $('aiWelcome');
    if (welcome) welcome.classList.remove('hide');
    var chat = $('aiChat');
    if (chat) {
      chat.textContent = '';
      chat.classList.remove('show');
    }
    state.messages = [];
  }

  function appendMessage(role, content, extra) {
    hideWelcome();
    var chat = $('aiChat');
    chat.classList.add('show');

    var wrapper = document.createElement('div');
    wrapper.className = 'ai-msg ' + (role === 'user' ? 'user' : 'bot');

    var bubble = document.createElement('div');
    bubble.className = 'bubble ' + (role === 'user' ? 'user' : 'bot');
    if (role === 'user') bubble.textContent = content;
    else bubble.innerHTML = renderMarkdown(content);

    wrapper.appendChild(bubble);
    chat.appendChild(wrapper);

    if (extra && extra.references && extra.references.length) appendRefs(bubble, extra.references);
    if (extra && extra.model) appendMeta(bubble, extra);
    scrollBottom(true);
    return bubble;
  }

  function appendRefs(bubble, refs) {
    var box = document.createElement('div');
    box.className = 'ai-ref';
    var title = document.createElement('div');
    title.className = 'ai-ref-title';
    title.textContent = '参考来源';
    box.appendChild(title);

    refs.forEach(function (ref) {
      var item = document.createElement('span');
      item.className = 'ai-ref-item';
      item.textContent = '《' + ref.docName + '》第 ' + ref.chunkIndex + ' 段';
      item.title = ref.snippet || '';
      item.onclick = function () {
        window.alert(
          '《' + ref.docName + '》第 ' + ref.chunkIndex + ' 段\n\n' + (ref.snippet || '')
        );
      };
      box.appendChild(item);
    });
    bubble.appendChild(box);
  }

  function appendMeta(bubble, data) {
    var parts = [];
    if (data.note) parts.push(data.note);
    if (data.model) parts.push('模型 ' + data.model);
    if (data.usage && data.usage.total_tokens) parts.push('tokens ' + data.usage.total_tokens);
    if (data.elapsed) parts.push((data.elapsed / 1000).toFixed(1) + 's');
    if (!parts.length) return;

    var meta = document.createElement('div');
    meta.className = 'ai-msg-meta';
    meta.textContent = parts.join(' · ');
    bubble.appendChild(meta);
  }

  function beginBot() {
    hideWelcome();
    var chat = $('aiChat');
    chat.classList.add('show');
    var wrapper = document.createElement('div');
    wrapper.className = 'ai-msg bot';
    var bubble = document.createElement('div');
    bubble.className = 'bubble bot';
    bubble.innerHTML =
      '<div class="ai-loading"><span></span><span></span><span></span></div>';
    wrapper.appendChild(bubble);
    chat.appendChild(wrapper);
    scrollBottom(true);
    return bubble;
  }

  function updateBot(bubble, markdown) {
    bubble.innerHTML = renderMarkdown(markdown);
    scrollBottom(false);
  }

  function appendError(text) {
    var bubble = beginBot();
    bubble.innerHTML = renderMarkdown('⚠️ ' + text);
  }

  /* ---------------- 流式对话 ---------------- */

  function parseSSE(raw) {
    var event = 'message';
    var dataLines = [];
    raw.split('\n').forEach(function (line) {
      if (line.indexOf('event:') === 0) event = line.slice(6).trim();
      else if (line.indexOf('data:') === 0) dataLines.push(line.slice(5).trim());
    });
    if (!dataLines.length) return null;
    try {
      return { event: event, data: JSON.parse(dataLines.join('\n')) };
    } catch (err) {
      return null;
    }
  }

  async function streamReply(text) {
    var bubble = beginBot();
    var current = { el: bubble, md: '', refs: [], meta: {}, saved: false };
    state.currentBot = current;

    var controller = new AbortController();
    state.controller = controller;

    var payload = {
      sessionId: state.sessionId,
      message: text,
      useRag: isRagOn()
    };
    log('[请求]', '#2979ff', { method: 'POST', url: apiUrl('/api/ai/chat/stream'), body: payload });

    var response = await fetch(apiUrl('/api/ai/chat/stream'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: controller.signal
    });

    var contentType = response.headers.get('content-type') || '';
    if (!response.ok || contentType.indexOf('text/event-stream') < 0) {
      var errorJson = null;
      try {
        errorJson = await response.json();
      } catch (err) {
        errorJson = null;
      }
      log('[响应]', '#e74c3c', { status: response.status, body: errorJson });
      throw new Error((errorJson && errorJson.msg) || '请求失败（HTTP ' + response.status + '）');
    }

    log('[流式响应]', '#2ecc71', { status: response.status, type: contentType });

    var reader = response.body.getReader();
    var decoder = new TextDecoder('utf-8');
    var buffer = '';
    var finished = false;
    var renderPending = false;

    function scheduleRender() {
      if (renderPending) return;
      renderPending = true;
      window.requestAnimationFrame(function () {
        renderPending = false;
        updateBot(bubble, current.md);
      });
    }

    while (!finished) {
      // eslint-disable-next-line no-await-in-loop
      var chunk = await reader.read();
      if (chunk.done) break;
      buffer += decoder.decode(chunk.value, { stream: true });

      var index = buffer.indexOf('\n\n');
      while (index >= 0) {
        var raw = buffer.slice(0, index);
        buffer = buffer.slice(index + 2);
        index = buffer.indexOf('\n\n');

        var parsed = parseSSE(raw);
        if (!parsed) continue;

        if (parsed.event === 'meta') {
          current.refs = parsed.data.references || [];
          current.meta.model = parsed.data.model;
          if (parsed.data.sessionId) state.sessionId = parsed.data.sessionId;
        } else if (parsed.event === 'delta') {
          current.md += parsed.data.content || '';
          scheduleRender();
        } else if (parsed.event === 'done') {
          if (parsed.data.reply) current.md = parsed.data.reply;
          current.meta = parsed.data;
          current.refs = parsed.data.references || current.refs;
          finished = true;
        } else if (parsed.event === 'error') {
          throw new Error(parsed.data.msg || '生成失败，请稍后重试');
        }
      }
    }

    updateBot(bubble, current.md || '（没有返回内容）');
    if (current.refs.length) appendRefs(bubble, current.refs);
    appendMeta(bubble, current.meta);

    state.messages.push({ role: 'assistant', content: current.md });
    current.saved = true;
    state.currentBot = null;
    return current;
  }

  /* ---------------- 发送 / 停止 ---------------- */

  function isRagOn() {
    var toggle = $('dwbRagToggle');
    return !toggle || toggle.checked;
  }

  function setBusy(busy) {
    state.sending = busy;
    var send = $('aiSend');
    var stop = $('aiStop');
    if (send) {
      send.disabled = busy;
      send.hidden = busy;
    }
    if (stop) stop.hidden = !busy;
  }

  function autoGrow() {
    var input = $('aiInput');
    if (!input) return;
    input.style.height = 'auto';
    input.style.height = Math.min(input.scrollHeight, 96) + 'px';
  }

  async function sendAI() {
    if (state.sending) return;
    var input = $('aiInput');
    if (!input) return;

    var text = input.value.trim();
    if (!text) {
      showToast('请输入内容后再发送');
      return;
    }
    if (text.length > MAX_INPUT) {
      showToast('单条消息不能超过 ' + MAX_INPUT + ' 字');
      return;
    }

    if (!state.apiReady) {
      var connected = await detectApi();
      if (!connected) {
        appendError('后端服务未连接，请先启动 backend（npm start）后刷新页面');
        return;
      }
    }

    input.value = '';
    autoGrow();
    appendMessage('user', text);
    state.messages.push({ role: 'user', content: text });

    setBusy(true);
    try {
      if (!state.sessionId) {
        var created = await api('POST', '/api/ai/sessions', {
          title: text.slice(0, 20)
        });
        state.sessionId = created.data.session.id;
        log('[会话] 新建会话 ' + state.sessionId, '#8e44ad');
      }
      await streamReply(text);
      await loadSessions();
    } catch (err) {
      var current = state.currentBot;
      if (err.name === 'AbortError') {
        console.warn('[小优][中断] 用户停止生成');
        if (current) {
          updateBot(current.el, current.md || '（已停止生成）');
          if (current.md) {
            appendMeta(current.el, { note: '已停止生成' });
            if (!current.saved) {
              state.messages.push({ role: 'assistant', content: current.md });
              current.saved = true;
            }
          }
        }
      } else {
        console.error('[小优][错误]', err);
        if (current && !current.saved) {
          if (current.md) {
            updateBot(current.el, current.md);
            appendMeta(current.el, { note: '生成中断：' + friendlyError(err) });
            state.messages.push({ role: 'assistant', content: current.md });
            current.saved = true;
          } else {
            updateBot(current.el, '⚠️ ' + friendlyError(err));
            appendMeta(current.el, { note: '生成失败' });
          }
        } else {
          appendError(friendlyError(err));
        }
      }
    } finally {
      state.currentBot = null;
      state.controller = null;
      setBusy(false);
      loadSessions();
    }
  }

  function stopGenerate() {
    if (state.controller) {
      state.controller.abort();
      showToast('已停止生成');
    }
  }

  function askAI(topic) {
    var input = $('aiInput');
    if (!input || state.sending) return;
    input.value = topic;
    autoGrow();
    sendAI();
  }

  /* ---------------- 会话管理 ---------------- */

  function renderSessions(list) {
    var box = $('aiSessionList');
    if (!box) return;
    box.textContent = '';

    if (!list.length) {
      var empty = document.createElement('div');
      empty.className = 'ai-kb-empty';
      empty.textContent = '还没有历史会话，发一条消息就会自动创建';
      box.appendChild(empty);
      return;
    }

    list.forEach(function (session) {
      var item = document.createElement('div');
      item.className = 'ai-session-item' + (session.id === state.sessionId ? ' active' : '');

      var title = document.createElement('div');
      title.className = 'ai-session-title';
      title.textContent = session.title || '新对话';

      var preview = document.createElement('div');
      preview.className = 'ai-session-preview';
      preview.textContent = session.count + ' 条消息' + (session.preview ? ' · ' + session.preview : '');

      var tools = document.createElement('div');
      tools.className = 'ai-session-tools';

      var rename = document.createElement('span');
      rename.textContent = '重命名';
      rename.onclick = function (event) {
        event.stopPropagation();
        renameSession(session);
      };

      var remove = document.createElement('span');
      remove.textContent = '删除';
      remove.onclick = function (event) {
        event.stopPropagation();
        deleteSession(session);
      };

      tools.appendChild(rename);
      tools.appendChild(remove);

      item.appendChild(title);
      item.appendChild(preview);
      item.appendChild(tools);
      item.onclick = function () {
        openSession(session.id);
      };
      box.appendChild(item);
    });
  }

  async function loadSessions() {
    if (!state.apiReady) return [];
    try {
      var json = await api('GET', '/api/ai/sessions');
      var list = json.data.sessions || [];
      renderSessions(list);
      return list;
    } catch (err) {
      console.warn('[小优] 读取会话列表失败：', err.message);
      return [];
    }
  }

  async function openSession(id) {
    try {
      var json = await api('GET', '/api/ai/sessions/' + encodeURIComponent(id) + '/messages');
      state.sessionId = id;
      state.messages = (json.data.messages || []).map(function (item) {
        return { role: item.role, content: item.content };
      });
      clearChat();
      if (!state.messages.length) {
        showWelcome();
      } else {
        state.messages.forEach(function (item) {
          appendMessage(item.role, item.content);
        });
      }
      closeDrawer();
      await loadSessions();
    } catch (err) {
      showToast('加载会话失败：' + friendlyError(err));
    }
  }

  function clearChat() {
    var chat = $('aiChat');
    if (chat) {
      chat.textContent = '';
      chat.classList.remove('show');
    }
  }

  function newSession() {
    if (state.sending) {
      showToast('请先停止当前生成');
      return;
    }
    state.sessionId = null;
    state.messages = [];
    showWelcome();
    closeDrawer();
    var input = $('aiInput');
    if (input) input.focus();
  }

  async function renameSession(session) {
    var title = window.prompt('重命名会话', session.title || '新对话');
    if (title === null) return;
    title = title.trim();
    if (!title) {
      showToast('标题不能为空');
      return;
    }
    try {
      await api('PATCH', '/api/ai/sessions/' + encodeURIComponent(session.id), { title: title });
      await loadSessions();
      showToast('已重命名');
    } catch (err) {
      showToast('重命名失败：' + friendlyError(err));
    }
  }

  async function deleteSession(session) {
    if (!window.confirm('确定删除会话「' + (session.title || '新对话') + '」吗？')) return;
    try {
      await api('DELETE', '/api/ai/sessions/' + encodeURIComponent(session.id));
      if (state.sessionId === session.id) {
        state.sessionId = null;
        newSession();
      }
      await loadSessions();
      showToast('会话已删除');
    } catch (err) {
      showToast('删除失败：' + friendlyError(err));
    }
  }

  function openDrawer() {
    var mask = $('aiDrawerMask');
    if (mask) mask.classList.add('show');
    loadSessions();
  }

  function closeDrawer() {
    var mask = $('aiDrawerMask');
    if (mask) mask.classList.remove('show');
  }

  /* ---------------- 知识库 ---------------- */

  function setKbStatus(text) {
    var status = $('dwbKbStatus');
    if (status) status.textContent = text;
  }

  function updateKbCount(count) {
    var label = $('dwbKbCount');
    if (label) label.textContent = '知识库 ' + count + ' 篇 ›';
  }

  function setProgress(percent) {
    var bar = $('dwbKbProgress');
    if (!bar) return;
    bar.classList.add('show');
    var inner = bar.querySelector('span');
    if (inner) inner.style.width = Math.max(0, Math.min(100, percent)) + '%';
  }

  function hideProgress(delay) {
    var bar = $('dwbKbProgress');
    if (!bar) return;
    setTimeout(function () {
      bar.classList.remove('show');
      var inner = bar.querySelector('span');
      if (inner) inner.style.width = '0%';
    }, delay || 600);
  }

  function statusText(status) {
    if (status === 'parsing') return '解析中';
    if (status === 'failed') return '解析失败';
    return '已就绪';
  }

  function renderDocuments(documents) {
    var list = $('dwbKbList');
    if (!list) return;
    list.textContent = '';

    if (!documents.length) {
      var empty = document.createElement('div');
      empty.className = 'ai-kb-empty';
      empty.textContent = '知识库还是空的，先上传一份 PDF / TXT 说明书吧';
      list.appendChild(empty);
      return;
    }

    documents.forEach(function (doc) {
      var row = document.createElement('div');
      row.className = 'ai-kb-doc';

      var info = document.createElement('div');
      info.className = 'ai-kb-doc-info';

      var name = document.createElement('div');
      name.className = 'ai-kb-doc-name';
      name.textContent = doc.name;

      var meta = document.createElement('div');
      meta.className = 'ai-kb-doc-meta';
      meta.textContent =
        String(doc.type || '').toUpperCase() +
        ' · ' +
        formatSize(doc.size) +
        ' · ' +
        doc.chunks +
        ' 个片段 · ' +
        doc.chars +
        ' 字';

      info.appendChild(name);
      info.appendChild(meta);

      var tag = document.createElement('span');
      tag.className = 'ai-kb-tag ' + (doc.status || 'ready');
      tag.textContent = statusText(doc.status);

      var remove = document.createElement('span');
      remove.className = 'ai-kb-del';
      remove.textContent = '删除';
      remove.onclick = function () {
        deleteDocument(doc);
      };

      row.appendChild(info);
      row.appendChild(tag);
      row.appendChild(remove);
      list.appendChild(row);
    });
  }

  async function loadDocuments() {
    var list = $('dwbKbList');
    try {
      var json = await api('GET', '/api/ai/kb/documents');
      var documents = json.data.documents || [];
      renderDocuments(documents);
      updateKbCount(documents.length);
      return documents;
    } catch (err) {
      updateKbCount(0);
      if (state.apiReady) setKbStatus('知识库读取失败：' + friendlyError(err));
      if (list) {
        list.textContent = '';
        var empty = document.createElement('div');
        empty.className = 'ai-kb-empty';
        empty.textContent = state.apiReady
          ? '知识库读取失败，请稍后重试'
          : '无法连接后端，请先启动 backend（npm start）';
        list.appendChild(empty);
      }
      return [];
    }
  }

  function openKb() {
    var mask = $('dwbKbMask');
    if (mask) mask.classList.add('show');
    setKbStatus('支持最大 10MB，同名文档会自动覆盖');
    loadDocuments();
  }

  function closeKb() {
    var mask = $('dwbKbMask');
    if (mask) mask.classList.remove('show');
  }

  function uploadKb() {
    var input = $('dwbKbFile');
    if (!input || !input.files || !input.files[0]) return;

    var file = input.files[0];
    var ext = (file.name.match(/\.[^.]+$/) || [''])[0].toLowerCase();
    if (['.pdf', '.txt', '.md'].indexOf(ext) < 0) {
      setKbStatus('仅支持 PDF / TXT / MD 文件');
      input.value = '';
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setKbStatus('文件超过 10MB 限制');
      input.value = '';
      return;
    }

    if (!state.apiReady) {
      setKbStatus('后端未连接，请先启动 backend');
      input.value = '';
      return;
    }

    var form = new FormData();
    form.append('file', file);
    setKbStatus('正在上传《' + file.name + '》…');
    setProgress(0);

    var xhr = new XMLHttpRequest();
    xhr.open('POST', apiUrl('/api/ai/kb/upload'));
    log('[请求]', '#2979ff', {
      method: 'POST',
      url: apiUrl('/api/ai/kb/upload'),
      file: { name: file.name, size: file.size, type: file.type }
    });

    xhr.upload.onprogress = function (event) {
      if (!event.lengthComputable) return;
      var percent = (event.loaded / event.total) * 100;
      setProgress(percent);
      setKbStatus('上传中 ' + percent.toFixed(0) + '%（解析与向量化可能需要几秒）');
    };

    xhr.onload = function () {
      var json = null;
      try {
        json = JSON.parse(xhr.responseText);
      } catch (err) {
        json = null;
      }
      log('[响应]', '#2ecc71', { status: xhr.status, url: '/api/ai/kb/upload', body: json });

      if (xhr.status >= 200 && xhr.status < 300 && json && json.code === 0) {
        setProgress(100);
        var doc = json.data.document;
        setKbStatus(
          '已入库《' +
            doc.name +
            '》：' +
            doc.chunks +
            ' 个片段，' +
            (json.data.vectorized ? '向量化完成' : '已回退关键词检索')
        );
        hideProgress(800);
        input.value = '';
        loadDocuments();
        showToast('知识库已更新');
      } else {
        setKbStatus('上传失败：' + ((json && json.msg) || 'HTTP ' + xhr.status));
        hideProgress(400);
        input.value = '';
      }
    };

    xhr.onerror = function () {
      console.error('[小优][错误] 上传请求失败');
      setKbStatus('上传失败：网络异常，请确认后端已启动');
      hideProgress(400);
      input.value = '';
    };

    xhr.send(form);
  }

  async function deleteDocument(doc) {
    if (!window.confirm('确定删除《' + doc.name + '》吗？')) return;
    setKbStatus('正在删除《' + doc.name + '》…');
    try {
      await api('DELETE', '/api/ai/kb/documents/' + encodeURIComponent(doc.id));
      setKbStatus('已删除《' + doc.name + '》');
      await loadDocuments();
      showToast('文档已删除');
    } catch (err) {
      setKbStatus('删除失败：' + friendlyError(err));
    }
  }

  /* ---------------- 事件绑定与初始化 ---------------- */

  function initRagToggle() {
    var toggle = $('dwbRagToggle');
    if (!toggle) return;
    var saved = localStorage.getItem(RAG_KEY);
    toggle.checked = saved === null ? true : saved === '1';
    toggle.onchange = function () {
      localStorage.setItem(RAG_KEY, toggle.checked ? '1' : '0');
    };
  }

  function bindEvents() {
    var input = $('aiInput');
    if (input) {
      input.addEventListener('keydown', function (event) {
        if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
          event.preventDefault();
          sendAI();
        }
      });
      input.addEventListener('input', autoGrow);
    }

    var send = $('aiSend');
    if (send) send.addEventListener('click', sendAI);

    var stop = $('aiStop');
    if (stop) stop.addEventListener('click', stopGenerate);

    var kbBtn = $('aiKbBtn');
    if (kbBtn) kbBtn.addEventListener('click', openKb);

    var sessionBtn = $('aiSessionBtn');
    if (sessionBtn) sessionBtn.addEventListener('click', openDrawer);

    var drawerMask = $('aiDrawerMask');
    if (drawerMask) {
      drawerMask.addEventListener('click', function (event) {
        if (event.target === drawerMask) closeDrawer();
      });
    }

    var drawerClose = $('aiDrawerClose');
    if (drawerClose) drawerClose.addEventListener('click', closeDrawer);

    var drawerNew = $('aiDrawerNew');
    if (drawerNew) drawerNew.addEventListener('click', newSession);

    var newChat = $('aiNewChat');
    if (newChat) newChat.addEventListener('click', newSession);

    // 代码块复制（事件委托）
    var chat = $('aiChat');
    if (chat) {
      chat.addEventListener('click', function (event) {
        var target = event.target;
        if (target && target.classList && target.classList.contains('md-copy')) {
          var code = target.parentNode.querySelector('code');
          if (!code) return;
          var text = code.textContent;
          if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(text).then(
              function () {
                target.textContent = '已复制';
                setTimeout(function () {
                  target.textContent = '复制';
                }, 1200);
              },
              function () {
                showToast('复制失败，请手动选择文本');
              }
            );
          } else {
            var area = document.createElement('textarea');
            area.value = text;
            document.body.appendChild(area);
            area.select();
            document.execCommand('copy');
            document.body.removeChild(area);
            target.textContent = '已复制';
          }
        }
      });
    }
  }

  async function init() {
    bindEvents();
    initRagToggle();

    var ok = await detectApi();
    if (!ok) {
      updateKbCount(0);
      setKbStatus('后端未连接');
      appendError('后端服务未连接。请在 backend 目录执行 npm start，再访问 http://localhost:8307/ai.html');
      return;
    }

    try {
      var health = await api('GET', '/api/health');
      log('[健康检查]', '#8e44ad', health.data);
      if (!health.data.hasApiKey) {
        showToast('后端未配置 LLM_API_KEY，请检查 backend/.env');
      }
    } catch (err) {
      console.warn('[小优] 健康检查失败：', err.message);
    }

    await loadDocuments();
    var sessions = await loadSessions();
    if (sessions.length) {
      await openSession(sessions[0].id);
      log('[会话] 已加载最近会话：' + sessions[0].title, '#8e44ad');
    }
  }

  window.sendAI = sendAI;
  window.askAI = askAI;
  window.openKb = openKb;
  window.closeKb = closeKb;
  window.uploadKb = uploadKb;

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
