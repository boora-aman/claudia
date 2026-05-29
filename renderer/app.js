/* global marked, hljs */

const $ = (sel) => document.querySelector(sel);

marked.setOptions({
  gfm: true,
  breaks: true,
  highlight: (code, lang) => {
    try {
      if (lang && hljs.getLanguage(lang)) return hljs.highlight(code, { language: lang }).value;
      return hljs.highlightAuto(code).value;
    } catch {
      return code;
    }
  },
});

const state = {
  sessions: [],
  activeSessionId: null,
  cwd: null,
  inflightRequestId: null,
  streamingMsgEl: null,
  streamingBuffer: '',
};

function escapeHtml(s) {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function getActive() {
  return state.sessions.find((s) => s.id === state.activeSessionId);
}

async function init() {
  state.cwd = await window.cc.homedir();
  $('#cwdPath').textContent = state.cwd.replace(new RegExp('^' + state.cwd), '~') || state.cwd;
  state.sessions = await window.cc.listSessions();

  const check = await window.cc.checkClaude();
  const status = $('#status');
  if (check.ok) {
    status.textContent = `claude ${check.version}`;
    status.classList.add('ok');
  } else {
    status.textContent = `claude CLI not found: ${check.error}`;
    status.classList.add('err');
  }

  if (state.sessions.length === 0) {
    await newChat();
  } else {
    setActive(state.sessions[0].id);
  }
  renderSidebar();
  wireUI();
}

function wireUI() {
  const input = $('#input');
  const sendBtn = $('#sendBtn');
  const cancelBtn = $('#cancelBtn');

  input.addEventListener('input', () => {
    sendBtn.disabled = input.value.trim().length === 0 || state.inflightRequestId !== null;
    input.style.height = 'auto';
    input.style.height = Math.min(input.scrollHeight, 220) + 'px';
  });

  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      submit();
    }
  });

  sendBtn.addEventListener('click', submit);
  cancelBtn.addEventListener('click', async () => {
    if (state.inflightRequestId) {
      await window.cc.cancel(state.inflightRequestId);
    }
  });

  $('#newChatBtn').addEventListener('click', newChat);
  $('#pickDirBtn').addEventListener('click', async () => {
    const dir = await window.cc.pickDir();
    if (dir) {
      state.cwd = dir;
      const active = getActive();
      if (active) {
        active.cwd = dir;
        await persistSessions();
      }
      $('#cwdPath').textContent = dir;
    }
  });

  document.querySelectorAll('.chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      input.value = chip.dataset.suggest;
      input.dispatchEvent(new Event('input'));
      input.focus();
    });
  });

  window.cc.onEvent(handleEvent);
  window.cc.onNewChat(newChat);
}

async function newChat() {
  const id = await window.cc.newSessionId();
  const session = {
    id,
    title: 'New chat',
    cwd: state.cwd,
    messages: [],
    claudeSessionId: null,
    createdAt: Date.now(),
  };
  state.sessions.unshift(session);
  await persistSessions();
  setActive(id);
  renderSidebar();
}

function setActive(id) {
  state.activeSessionId = id;
  const s = getActive();
  if (s) {
    $('#chatTitle').textContent = s.title;
    state.cwd = s.cwd || state.cwd;
    $('#cwdPath').textContent = state.cwd;
    renderMessages();
  }
  renderSidebar();
}

async function persistSessions() {
  await window.cc.saveSessions(state.sessions);
}

function renderSidebar() {
  const list = $('#sessionsList');
  list.innerHTML = '';
  for (const s of state.sessions) {
    const item = document.createElement('div');
    item.className = 'session-item' + (s.id === state.activeSessionId ? ' active' : '');
    item.innerHTML = `
      <span class="session-title">${escapeHtml(s.title)}</span>
      <button class="session-delete" title="Delete">×</button>
    `;
    item.addEventListener('click', (e) => {
      if (e.target.classList.contains('session-delete')) return;
      setActive(s.id);
    });
    item.querySelector('.session-delete').addEventListener('click', async (e) => {
      e.stopPropagation();
      state.sessions = state.sessions.filter((x) => x.id !== s.id);
      if (state.activeSessionId === s.id) {
        if (state.sessions.length === 0) await newChat();
        else setActive(state.sessions[0].id);
      }
      await persistSessions();
      renderSidebar();
    });
    list.appendChild(item);
  }
}

function renderMessages() {
  const container = $('#messages');
  const s = getActive();
  container.innerHTML = '';
  if (!s || s.messages.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'empty-state';
    empty.innerHTML = `
      <div class="empty-logo">◆</div>
      <h2>Welcome to Claudia</h2>
      <p>A desktop client for the <code>claude</code> CLI on your machine.</p>
      <div class="suggestions">
        <button class="chip" data-suggest="Summarize what's in this directory">Summarize this directory</button>
        <button class="chip" data-suggest="What can you do?">What can you do?</button>
        <button class="chip" data-suggest="Write a small Python script that prints today's date">Write a Python snippet</button>
      </div>
    `;
    container.appendChild(empty);
    empty.querySelectorAll('.chip').forEach((chip) => {
      chip.addEventListener('click', () => {
        const input = $('#input');
        input.value = chip.dataset.suggest;
        input.dispatchEvent(new Event('input'));
        input.focus();
      });
    });
    return;
  }
  for (const m of s.messages) {
    appendMessageEl(m);
  }
  scrollToBottom();
}

function appendMessageEl(m) {
  const wrap = document.createElement('div');
  wrap.className = 'msg ' + m.role;
  const role = document.createElement('div');
  role.className = 'msg-role ' + m.role;
  role.textContent = ({ user: 'You', assistant: 'Claude', tool: 'Tool', error: 'Error' }[m.role] || m.role);
  const body = document.createElement('div');
  body.className = 'msg-content';
  if (m.role === 'user') {
    body.textContent = m.content;
  } else if (m.role === 'assistant') {
    body.innerHTML = marked.parse(m.content || '');
    body.querySelectorAll('pre code').forEach((b) => hljs.highlightElement(b));
  } else if (m.role === 'tool') {
    const block = document.createElement('div');
    block.className = 'tool-block';
    block.innerHTML = `<div class="tool-name">${escapeHtml(m.toolName || 'tool')}</div>`;
    if (m.input) {
      const ip = document.createElement('div');
      ip.className = 'tool-input';
      ip.textContent = m.input;
      block.appendChild(ip);
    }
    if (m.result) {
      const rs = document.createElement('div');
      rs.className = 'tool-result';
      rs.textContent = m.result;
      block.appendChild(rs);
    }
    body.appendChild(block);
  } else {
    body.textContent = m.content || '';
  }
  wrap.appendChild(role);
  wrap.appendChild(body);
  $('#messages').appendChild(wrap);
  return { wrap, body };
}

function scrollToBottom() {
  const c = $('#messages');
  c.scrollTop = c.scrollHeight;
}

async function submit() {
  const input = $('#input');
  const text = input.value.trim();
  if (!text || state.inflightRequestId) return;
  const session = getActive();
  if (!session) return;

  input.value = '';
  input.style.height = 'auto';
  $('#sendBtn').disabled = true;
  $('#cancelBtn').hidden = false;

  session.messages.push({ role: 'user', content: text });
  if (session.title === 'New chat') {
    session.title = text.slice(0, 50) + (text.length > 50 ? '…' : '');
    $('#chatTitle').textContent = session.title;
    renderSidebar();
  }
  renderMessages();
  await persistSessions();

  state.streamingBuffer = '';
  state.streamingMsgEl = null;

  const requestId = 'req-' + Math.random().toString(36).slice(2);
  state.inflightRequestId = requestId;

  const result = await window.cc.send({
    requestId,
    message: text,
    sessionId: session.claudeSessionId,
    cwd: session.cwd || state.cwd,
  });

  if (!result.ok && result.stderr) {
    session.messages.push({ role: 'error', content: result.stderr });
    renderMessages();
  }
  if (result.sessionId && !session.claudeSessionId) {
    session.claudeSessionId = result.sessionId;
  }
  await persistSessions();

  state.inflightRequestId = null;
  $('#cancelBtn').hidden = true;
  $('#sendBtn').disabled = input.value.trim().length === 0;
  state.streamingMsgEl = null;
  state.streamingBuffer = '';
}

function handleEvent({ requestId, event }) {
  if (requestId !== state.inflightRequestId) return;
  const session = getActive();
  if (!session) return;

  if (event.type === 'system' && event.subtype === 'init') {
    if (event.session_id && !session.claudeSessionId) {
      session.claudeSessionId = event.session_id;
    }
    return;
  }

  if (event.type === 'assistant' && event.message) {
    const content = event.message.content || [];
    for (const block of content) {
      if (block.type === 'text') {
        appendAssistantText(block.text);
      } else if (block.type === 'tool_use') {
        const inputStr = block.input ? JSON.stringify(block.input, null, 2) : '';
        const msg = { role: 'tool', toolName: block.name, input: inputStr, result: null, _id: block.id };
        session.messages.push(msg);
        appendMessageEl(msg);
        scrollToBottom();
      }
    }
    return;
  }

  if (event.type === 'user' && event.message) {
    const content = event.message.content || [];
    for (const block of content) {
      if (block.type === 'tool_result') {
        const toolMsg = [...session.messages].reverse().find((m) => m.role === 'tool' && m._id === block.tool_use_id);
        if (toolMsg) {
          let resultText = '';
          if (typeof block.content === 'string') resultText = block.content;
          else if (Array.isArray(block.content)) resultText = block.content.map((c) => c.text || '').join('\n');
          toolMsg.result = resultText.length > 4000 ? resultText.slice(0, 4000) + '\n…(truncated)' : resultText;
          renderMessages();
        }
      }
    }
    return;
  }

  if (event.type === 'result') {
    state.streamingMsgEl = null;
    state.streamingBuffer = '';
    return;
  }

  if (event.type === 'spawn_error' || event.type === 'parse_error') {
    session.messages.push({ role: 'error', content: event.error || event.raw || 'Unknown error' });
    renderMessages();
    return;
  }

  if (event.type === 'done') {
    if (event.exitCode !== 0 && event.stderr) {
      session.messages.push({ role: 'error', content: event.stderr });
      renderMessages();
    }
  }
}

function appendAssistantText(text) {
  const session = getActive();
  if (!state.streamingMsgEl) {
    const msg = { role: 'assistant', content: text };
    session.messages.push(msg);
    const { body } = appendMessageEl(msg);
    state.streamingMsgEl = { msg, body };
    state.streamingBuffer = text;
  } else {
    state.streamingMsgEl.msg.content += text;
    state.streamingBuffer += text;
  }
  state.streamingMsgEl.body.innerHTML = marked.parse(state.streamingMsgEl.msg.content);
  state.streamingMsgEl.body.querySelectorAll('pre code').forEach((b) => hljs.highlightElement(b));
  scrollToBottom();
}

init();
