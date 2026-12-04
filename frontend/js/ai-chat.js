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

  function dwb_apiUrl(path) {
    return state.apiBase + path;
  }

  function log(tag, color, payload) {
    console.log('%c[小优]' + tag, 'color:' + color + ';font-weight:600', payload);
  }

  function dwb_scrollBottom(force) {
    var scroller = $('aiScroll');
    if (!scroller) return;
    if (force || scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight < 180) {
      scroller.scrollTop = scroller.scrollHeight;
    }
  }

  function dwb_friendlyError(err) {
    var message = (err && err.message) || '网络异常';
    if (/failed to fetch|networkerror|load failed|fetch failed/i.test(message)) {
      return '无法连接后端服务，请确认已启动 backend（默认端口 8307）';
    }
    return message;
  }

  function dwb_showToast(text) {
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

  function dwb_formatSize(bytes) {
    if (!bytes) return '0KB';
    if (bytes < 1024) return bytes + 'B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + 'KB';
    return (bytes / 1024 / 1024).toFixed(1) + 'MB';
  }

  /* ---------------- Markdown 渲染（原生实现，无第三方库） ---------------- */

  function dwb_escapeHtml(text) {
    return String(text)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function dwb_inlineFormat(text) {
    var s = dwb_escapeHtml(text);
    s = s.replace(/`([^`]+)`/g, '<code>$1</code>');
    s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    s = s.replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<em>$2</em>');
    s = s.replace(
      /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g,
      '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>'
    );
    return s;
  }

  function dwb_codeBlockHtml(lang, code) {
    return (
      '<pre class="dwb_md-code"><button class="dwb_md-copy" type="button">复制</button>' +
      '<code data-lang="' +
      dwb_escapeHtml(lang || 'text') +
      '">' +
      dwb_escapeHtml(code.replace(/\n$/, '')) +
      '</code></pre>'
    );
  }

  function dwb_renderMarkdown(source) {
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

    function dwb_closeList() {
      if (listType) {
        html.push('</' + listType + '>');
        listType = null;
      }
    }

    lines.forEach(function (raw) {
      var line = raw.trim();
      var codeMatch = line.match(/^@@CODE(\d+)@@$/);
      if (codeMatch) {
        dwb_closeList();
        var block = codes[Number(codeMatch[1])];
        html.push(dwb_codeBlockHtml(block.lang, block.code));
        return;
      }
      if (!line) {
        dwb_closeList();
        return;
      }

      var heading = line.match(/^(#{1,6})\s+(.*)$/);
      if (heading) {
        dwb_closeList();
        var level = heading[1].length;
        html.push('<h' + level + '>' + dwb_inlineFormat(heading[2]) + '</h' + level + '>');
        return;
      }

      var unordered = line.match(/^[-*]\s+(.*)$/);
      if (unordered) {
        if (listType !== 'ul') {
          dwb_closeList();
          listType = 'ul';
          html.push('<ul>');
        }
        html.push('<li>' + dwb_inlineFormat(unordered[1]) + '</li>');
        return;
      }

      var ordered = line.match(/^\d+[.)]\s+(.*)$/);
      if (ordered) {
        if (listType !== 'ol') {
          dwb_closeList();
          listType = 'ol';
          html.push('<ol>');
        }
        html.push('<li>' + dwb_inlineFormat(ordered[1]) + '</li>');
        return;
      }

      if (/^>\s?/.test(line)) {
        dwb_closeList();
        html.push('<blockquote>' + dwb_inlineFormat(line.replace(/^>\s?/, '')) + '</blockquote>');
        return;
      }

      if (/^(-{3,}|\*{3,})$/.test(line)) {
        dwb_closeList();
        html.push('<hr>');
        return;
      }

      dwb_closeList();
      html.push('<p>' + dwb_inlineFormat(line) + '</p>');
    });
    dwb_closeList();

    return html.join('');
  }

  /* ---------------- 后端探测与通用请求 ---------------- */

  function dwb_probe(base) {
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

  async function dwb_detectApi() {
    var candidates = [];

    // 同源访问（http://localhost:8307/ai.html）优先
    if (location.protocol === 'http:' || location.protocol === 'https:') {
      candidates.push('');
    }
    candidates.push('http://localhost:8307', 'http://127.0.0.1:8307');
    candidates.push('http://localhost:3000', 'http://127.0.0.1:3000');

    for (var i = 0; i < candidates.length; i += 1) {
      // eslint-disable-next-line no-await-in-loop
      var ok = await dwb_probe(candidates[i]);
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

    log('[请求]', '#2979ff', { method: method, url: dwb_apiUrl(path), body: body });
    var response = await fetch(dwb_apiUrl(path), options);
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

  function dwb_hideWelcome() {
    var welcome = $('aiWelcome');
    if (welcome) welcome.classList.add('hide');
  }

  function dwb_showWelcome() {
    var welcome = $('aiWelcome');
    if (welcome) welcome.classList.remove('hide');
    var chat = $('aiChat');
    if (chat) {
      chat.textContent = '';
      chat.classList.remove('show');
    }
    state.messages = [];
  }

  function dwb_appendMessage(role, content, extra) {
    dwb_hideWelcome();
    var chat = $('aiChat');
    chat.classList.add('show');

    var wrapper = document.createElement('div');
    wrapper.className = 'ai-msg ' + (role === 'user' ? 'user' : 'bot');

    var bubble = document.createElement('div');
    bubble.className = 'bubble ' + (role === 'user' ? 'user' : 'bot');
    if (role === 'user') bubble.textContent = content;
    else bubble.innerHTML = dwb_renderMarkdown(content);

    wrapper.appendChild(bubble);
    chat.appendChild(wrapper);

    if (extra && extra.references && extra.references.length) dwb_appendRefs(bubble, extra.references);
    if (extra && extra.model) dwb_appendMeta(bubble, extra);
    dwb_scrollBottom(true);
    return bubble;
  }

  function dwb_appendRefs(bubble, refs) {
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

  function dwb_appendMeta(bubble, data) {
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

  function dwb_beginBot() {
    dwb_hideWelcome();
    var chat = $('aiChat');
    chat.classList.add('show');
    var wrapper = document.createElement('div');
    wrapper.className = 'ai-msg bot';
    var bubble = document.createElement('div');
    bubble.className = 'bubble bot';
    bubble.innerHTML =
      '<div class="dwb_ai-loading"><span></span><span></span><span></span></div>';
    wrapper.appendChild(bubble);
    chat.appendChild(wrapper);
    dwb_scrollBottom(true);
    return bubble;
  }

  function dwb_updateBot(bubble, markdown) {
    bubble.innerHTML = dwb_renderMarkdown(markdown);
    dwb_scrollBottom(false);
  }

  function dwb_appendError(text) {
    var bubble = dwb_beginBot();
    bubble.innerHTML = dwb_renderMarkdown('⚠️ ' + text);
  }

  /* ---------------- 流式对话 ---------------- */

  function dwb_parseSSE(raw) {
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

  async function dwb_streamReply(text) {
    var bubble = dwb_beginBot();
    var current = { el: bubble, md: '', refs: [], meta: {}, saved: false };
    state.currentBot = current;

    var controller = new AbortController();
    state.controller = controller;

    var payload = {
      sessionId: state.sessionId,
      message: text,
      useRag: dwb_isRagOn()
    };
    log('[请求]', '#2979ff', { method: 'POST', url: dwb_apiUrl('/api/ai/chat/stream'), body: payload });

    var response = await fetch(dwb_apiUrl('/api/ai/chat/stream'), {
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

    function dwb_scheduleRender() {
      if (renderPending) return;
      renderPending = true;
      window.requestAnimationFrame(function () {
        renderPending = false;
        dwb_updateBot(bubble, current.md);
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

        var parsed = dwb_parseSSE(raw);
        if (!parsed) continue;

        if (parsed.event === 'meta') {
          current.refs = parsed.data.references || [];
          current.meta.model = parsed.data.model;
          if (parsed.data.sessionId) state.sessionId = parsed.data.sessionId;
        } else if (parsed.event === 'delta') {
          current.md += parsed.data.content || '';
          dwb_scheduleRender();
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

    dwb_updateBot(bubble, current.md || '（没有返回内容）');
    if (current.refs.length) dwb_appendRefs(bubble, current.refs);
    dwb_appendMeta(bubble, current.meta);

    state.messages.push({ role: 'assistant', content: current.md });
    current.saved = true;
    state.currentBot = null;
    return current;
  }

  /* ---------------- 发送 / 停止 ---------------- */

  function dwb_isRagOn() {
    var toggle = $('dwbRagToggle');
    return !toggle || toggle.checked;
  }

  function dwb_setBusy(busy) {
    state.sending = busy;
    var send = $('aiSend');
    var stop = $('aiStop');
    if (send) {
      send.disabled = busy;
      send.hidden = busy;
    }
    if (stop) stop.hidden = !busy;
  }

  function dwb_autoGrow() {
    var input = $('aiInput');
    if (!input) return;
    input.style.height = 'auto';
    input.style.height = Math.min(input.scrollHeight, 96) + 'px';
  }

  async function dwb_sendAI() {
    if (state.sending) return;
    var input = $('aiInput');
    if (!input) return;

    var text = input.value.trim();
    if (!text) {
      dwb_showToast('请输入内容后再发送');
      return;
    }
    if (text.length > MAX_INPUT) {
      dwb_showToast('单条消息不能超过 ' + MAX_INPUT + ' 字');
      return;
    }

    if (!state.apiReady) {
      var connected = await dwb_detectApi();
      if (!connected) {
        dwb_appendError('后端服务未连接，请先启动 backend（npm dwb_start）后刷新页面');
        return;
      }
    }

    input.value = '';
    dwb_autoGrow();
    dwb_appendMessage('user', text);
    state.messages.push({ role: 'user', content: text });

    dwb_setBusy(true);
    try {
      if (!state.sessionId) {
        var created = await api('POST', '/api/ai/sessions', {
          title: text.slice(0, 20)
        });
        state.sessionId = created.data.session.id;
        log('[会话] 新建会话 ' + state.sessionId, '#8e44ad');
      }
      await dwb_streamReply(text);
      await dwb_loadSessions();
    } catch (err) {
      var current = state.currentBot;
      if (err.name === 'AbortError') {
        console.warn('[小优][中断] 用户停止生成');
        if (current) {
          dwb_updateBot(current.el, current.md || '（已停止生成）');
          if (current.md) {
            dwb_appendMeta(current.el, { note: '已停止生成' });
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
            dwb_updateBot(current.el, current.md);
            dwb_appendMeta(current.el, { note: '生成中断：' + dwb_friendlyError(err) });
            state.messages.push({ role: 'assistant', content: current.md });
            current.saved = true;
          } else {
            dwb_updateBot(current.el, '⚠️ ' + dwb_friendlyError(err));
            dwb_appendMeta(current.el, { note: '生成失败' });
          }
        } else {
          dwb_appendError(dwb_friendlyError(err));
        }
      }
    } finally {
      state.currentBot = null;
      state.controller = null;
      dwb_setBusy(false);
      dwb_loadSessions();
    }
  }

  function dwb_stopGenerate() {
    if (state.controller) {
      state.controller.abort();
      dwb_showToast('已停止生成');
    }
  }

  function dwb_askAI(topic) {
    var input = $('aiInput');
    if (!input || state.sending) return;
    input.value = topic;
    dwb_autoGrow();
    dwb_sendAI();
  }

  /* ---------------- 会话管理 ---------------- */

  function dwb_renderSessions(list) {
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
        dwb_renameSession(session);
      };

      var remove = document.createElement('span');
      remove.textContent = '删除';
      remove.onclick = function (event) {
        event.stopPropagation();
        dwb_deleteSession(session);
      };

      tools.appendChild(rename);
      tools.appendChild(remove);

      item.appendChild(title);
      item.appendChild(preview);
      item.appendChild(tools);
      item.onclick = function () {
        dwb_openSession(session.id);
      };
      box.appendChild(item);
    });
  }

  async function dwb_loadSessions() {
    if (!state.apiReady) return [];
    try {
      var json = await api('GET', '/api/ai/sessions');
      var list = json.data.sessions || [];
      dwb_renderSessions(list);
      return list;
    } catch (err) {
      console.warn('[小优] 读取会话列表失败：', err.message);
      return [];
    }
  }

  async function dwb_openSession(id) {
    try {
      var json = await api('GET', '/api/ai/sessions/' + encodeURIComponent(id) + '/messages');
      state.sessionId = id;
      state.messages = (json.data.messages || []).map(function (item) {
        return { role: item.role, content: item.content };
      });
      dwb_clearChat();
      if (!state.messages.length) {
        dwb_showWelcome();
      } else {
        state.messages.forEach(function (item) {
          dwb_appendMessage(item.role, item.content);
        });
      }
      dwb_closeDrawer();
      await dwb_loadSessions();
    } catch (err) {
      dwb_showToast('加载会话失败：' + dwb_friendlyError(err));
    }
  }

  function dwb_clearChat() {
    var chat = $('aiChat');
    if (chat) {
      chat.textContent = '';
      chat.classList.remove('show');
    }
  }

  function dwb_newSession() {
    if (state.sending) {
      dwb_showToast('请先停止当前生成');
      return;
    }
    state.sessionId = null;
    state.messages = [];
    dwb_showWelcome();
    dwb_closeDrawer();
    var input = $('aiInput');
    if (input) input.focus();
  }

  async function dwb_renameSession(session) {
    var title = window.prompt('重命名会话', session.title || '新对话');
    if (title === null) return;
    title = title.trim();
    if (!title) {
      dwb_showToast('标题不能为空');
      return;
    }
    try {
      await api('PATCH', '/api/ai/sessions/' + encodeURIComponent(session.id), { title: title });
      await dwb_loadSessions();
      dwb_showToast('已重命名');
    } catch (err) {
      dwb_showToast('重命名失败：' + dwb_friendlyError(err));
    }
  }

  async function dwb_deleteSession(session) {
    if (!window.confirm('确定删除会话「' + (session.title || '新对话') + '」吗？')) return;
    try {
      await api('DELETE', '/api/ai/sessions/' + encodeURIComponent(session.id));
      if (state.sessionId === session.id) {
        state.sessionId = null;
        dwb_newSession();
      }
      await dwb_loadSessions();
      dwb_showToast('会话已删除');
    } catch (err) {
      dwb_showToast('删除失败：' + dwb_friendlyError(err));
    }
  }

  function dwb_openDrawer() {
    var mask = $('aiDrawerMask');
    if (mask) mask.classList.add('show');
    dwb_loadSessions();
  }

  function dwb_closeDrawer() {
    var mask = $('aiDrawerMask');
    if (mask) mask.classList.remove('show');
  }

  /* ---------------- 知识库 ---------------- */

  function dwb_setKbStatus(text) {
    var status = $('dwbKbStatus');
    if (status) status.textContent = text;
  }

  function dwb_updateKbCount(count) {
    var label = $('dwbKbCount');
    if (label) label.textContent = '知识库 ' + count + ' 篇 ›';
  }

  function dwb_setProgress(percent) {
    var bar = $('dwbKbProgress');
    if (!bar) return;
    bar.classList.add('show');
    var inner = bar.querySelector('span');
    if (inner) inner.style.width = Math.max(0, Math.min(100, percent)) + '%';
  }

  function dwb_hideProgress(delay) {
    var bar = $('dwbKbProgress');
    if (!bar) return;
    setTimeout(function () {
      bar.classList.remove('show');
      var inner = bar.querySelector('span');
      if (inner) inner.style.width = '0%';
    }, delay || 600);
  }

  function dwb_statusText(status) {
    if (status === 'parsing') return '解析中';
    if (status === 'failed') return '解析失败';
    return '已就绪';
  }

  function dwb_renderDocuments(documents) {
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
        dwb_formatSize(doc.size) +
        ' · ' +
        doc.chunks +
        ' 个片段 · ' +
        doc.chars +
        ' 字';

      info.appendChild(name);
      info.appendChild(meta);

      var tag = document.createElement('span');
      tag.className = 'ai-kb-tag ' + (doc.status || 'ready');
      tag.textContent = dwb_statusText(doc.status);

      var remove = document.createElement('span');
      remove.className = 'ai-kb-dwb_del';
      remove.textContent = '删除';
      remove.onclick = function () {
        dwb_deleteDocument(doc);
      };

      row.appendChild(info);
      row.appendChild(tag);
      row.appendChild(remove);
      list.appendChild(row);
    });
  }

  async function dwb_loadDocuments() {
    var list = $('dwbKbList');
    try {
      var json = await api('GET', '/api/ai/kb/documents');
      var documents = json.data.documents || [];
      dwb_renderDocuments(documents);
      dwb_updateKbCount(documents.length);
      return documents;
    } catch (err) {
      dwb_updateKbCount(0);
      if (state.apiReady) dwb_setKbStatus('知识库读取失败：' + dwb_friendlyError(err));
      if (list) {
        list.textContent = '';
        var empty = document.createElement('div');
        empty.className = 'ai-kb-empty';
        empty.textContent = state.apiReady
          ? '知识库读取失败，请稍后重试'
          : '无法连接后端，请先启动 backend（npm dwb_start）';
        list.appendChild(empty);
      }
      return [];
    }
  }

  function dwb_openKb() {
    var mask = $('dwbKbMask');
    if (mask) mask.classList.add('show');
    dwb_setKbStatus('支持最大 10MB，同名文档会自动覆盖');
    dwb_loadDocuments();
  }

  function dwb_closeKb() {
    var mask = $('dwbKbMask');
    if (mask) mask.classList.remove('show');
  }

  function dwb_uploadKb() {
    var input = $('dwbKbFile');
    if (!input || !input.files || !input.files[0]) return;

    var file = input.files[0];
    var ext = (file.name.match(/\.[^.]+$/) || [''])[0].toLowerCase();
    if (['.pdf', '.txt', '.md'].indexOf(ext) < 0) {
      dwb_setKbStatus('仅支持 PDF / TXT / MD 文件');
      input.value = '';
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      dwb_setKbStatus('文件超过 10MB 限制');
      input.value = '';
      return;
    }

    if (!state.apiReady) {
      dwb_setKbStatus('后端未连接，请先启动 backend');
      input.value = '';
      return;
    }

    var form = new FormData();
    form.append('file', file);
    dwb_setKbStatus('正在上传《' + file.name + '》…');
    dwb_setProgress(0);

    var xhr = new XMLHttpRequest();
    xhr.open('POST', dwb_apiUrl('/api/ai/kb/upload'));
    log('[请求]', '#2979ff', {
      method: 'POST',
      url: dwb_apiUrl('/api/ai/kb/upload'),
      file: { name: file.name, size: file.size, type: file.type }
    });

    xhr.upload.onprogress = function (event) {
      if (!event.lengthComputable) return;
      var percent = (event.loaded / event.total) * 100;
      dwb_setProgress(percent);
      dwb_setKbStatus('上传中 ' + percent.toFixed(0) + '%（解析与向量化可能需要几秒）');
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
        dwb_setProgress(100);
        var doc = json.data.document;
        dwb_setKbStatus(
          '已入库《' +
            doc.name +
            '》：' +
            doc.chunks +
            ' 个片段，' +
            (json.data.vectorized ? '向量化完成' : '已回退关键词检索')
        );
        dwb_hideProgress(800);
        input.value = '';
        dwb_loadDocuments();
        dwb_showToast('知识库已更新');
      } else {
        dwb_setKbStatus('上传失败：' + ((json && json.msg) || 'HTTP ' + xhr.status));
        dwb_hideProgress(400);
        input.value = '';
      }
    };

    xhr.onerror = function () {
      console.error('[小优][错误] 上传请求失败');
      dwb_setKbStatus('上传失败：网络异常，请确认后端已启动');
      dwb_hideProgress(400);
      input.value = '';
    };

    xhr.send(form);
  }

  async function dwb_deleteDocument(doc) {
    if (!window.confirm('确定删除《' + doc.name + '》吗？')) return;
    dwb_setKbStatus('正在删除《' + doc.name + '》…');
    try {
      await api('DELETE', '/api/ai/kb/documents/' + encodeURIComponent(doc.id));
      dwb_setKbStatus('已删除《' + doc.name + '》');
      await dwb_loadDocuments();
      dwb_showToast('文档已删除');
    } catch (err) {
      dwb_setKbStatus('删除失败：' + dwb_friendlyError(err));
    }
  }

  /* ---------------- 事件绑定与初始化 ---------------- */

  function dwb_initRagToggle() {
    var toggle = $('dwbRagToggle');
    if (!toggle) return;
    var saved = localStorage.getItem(RAG_KEY);
    toggle.checked = saved === null ? true : saved === '1';
    toggle.onchange = function () {
      localStorage.setItem(RAG_KEY, toggle.checked ? '1' : '0');
    };
  }

  function dwb_bindEvents() {
    var input = $('aiInput');
    if (input) {
      input.addEventListener('keydown', function (event) {
        if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
          event.preventDefault();
          dwb_sendAI();
        }
      });
      input.addEventListener('input', dwb_autoGrow);
    }

    var send = $('aiSend');
    if (send) send.addEventListener('click', dwb_sendAI);

    var stop = $('aiStop');
    if (stop) stop.addEventListener('click', dwb_stopGenerate);

    var kbBtn = $('aiKbBtn');
    if (kbBtn) kbBtn.addEventListener('click', dwb_openKb);

    var sessionBtn = $('aiSessionBtn');
    if (sessionBtn) sessionBtn.addEventListener('click', dwb_openDrawer);

    var drawerMask = $('aiDrawerMask');
    if (drawerMask) {
      drawerMask.addEventListener('click', function (event) {
        if (event.target === drawerMask) dwb_closeDrawer();
      });
    }

    var drawerClose = $('aiDrawerClose');
    if (drawerClose) drawerClose.addEventListener('click', dwb_closeDrawer);

    var drawerNew = $('aiDrawerNew');
    if (drawerNew) drawerNew.addEventListener('click', dwb_newSession);

    var newChat = $('aiNewChat');
    if (newChat) newChat.addEventListener('click', dwb_newSession);

    // 代码块复制（事件委托）
    var chat = $('aiChat');
    if (chat) {
      chat.addEventListener('click', function (event) {
        var target = event.target;
        if (target && target.classList && target.classList.contains('dwb_md-copy')) {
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
                dwb_showToast('复制失败，请手动选择文本');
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

  async function dwb_init() {
    dwb_bindEvents();
    dwb_initRagToggle();

    var ok = await dwb_detectApi();
    if (!ok) {
      dwb_updateKbCount(0);
      dwb_setKbStatus('后端未连接');
      dwb_appendError('后端服务未连接。请在 backend 目录执行 npm dwb_start，再访问 http://localhost:8307/ai.html');
      return;
    }

    try {
      var health = await api('GET', '/api/health');
      log('[健康检查]', '#8e44ad', health.data);
      if (!health.data.hasApiKey) {
        dwb_showToast('后端未配置 LLM_API_KEY，请检查 backend/.env');
      }
    } catch (err) {
      console.warn('[小优] 健康检查失败：', err.message);
    }

    await dwb_loadDocuments();
    var sessions = await dwb_loadSessions();
    if (sessions.length) {
      await dwb_openSession(sessions[0].id);
      log('[会话] 已加载最近会话：' + sessions[0].title, '#8e44ad');
    }
  }

  window.sendAI = dwb_sendAI;
  window.askAI = dwb_askAI;
  window.openKb = dwb_openKb;
  window.closeKb = dwb_closeKb;
  window.uploadKb = dwb_uploadKb;

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', dwb_init);
  } else {
    dwb_init();
  }
})();
