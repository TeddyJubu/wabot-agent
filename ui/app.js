import { renderStudioComponent } from './openui.js';

const $ = (selector) => document.querySelector(selector);
const headings = { studio: 'Studio', activity: 'Activity', knowledge: 'Knowledge', agents: 'Agents', reminders: 'Reminders', research: 'Research', groups: 'Groups', operator: 'WhatsApp tools', pair: 'Pair device' };
let currentView = 'studio';
let generated;
let showingSource = false;
let viewVersion = 0;
let pairingTimer;
let noticeTimer;

function el(tag, text, className) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function append(parent, ...children) {
  parent.append(...children.filter(Boolean));
  return parent;
}

function action(text, handler, className = 'quiet') {
  const button = el('button', text, className);
  button.type = 'button';
  button.addEventListener('click', () => perform(button, handler));
  return button;
}

function textInput(label, name, value = '', options = {}) {
  const wrap = el('label', label);
  const input = el(options.multiline ? 'textarea' : 'input');
  input.name = name;
  input.value = value;
  if (options.type) input.type = options.type;
  if (options.required) input.required = true;
  if (options.pattern) input.pattern = options.pattern;
  if (options.multiline) input.rows = 3;
  return append(wrap, input);
}

function submitButton(label) {
  const button = el('button', label, 'primary');
  button.type = 'submit';
  return button;
}

function form(handler, ...children) {
  const node = append(el('form'), ...children);
  node.addEventListener('submit', (event) => {
    event.preventDefault();
    perform(event.submitter, () => handler(new FormData(node)));
  });
  return node;
}

function flash(message) {
  const notice = $('#notice');
  notice.textContent = message;
  notice.hidden = false;
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => { notice.hidden = true; }, 6500);
}

async function perform(button, handler) {
  if (button) button.disabled = true;
  try { await handler(); }
  catch (error) { flash(error.message); }
  finally { if (button) button.disabled = false; }
}

async function api(path, method = 'GET', body) {
  const options = { method, headers: { Accept: 'application/json' } };
  if (body !== undefined) {
    options.headers['Content-Type'] = 'application/json';
    options.body = JSON.stringify(body);
  }
  const response = await fetch(path, options);
  const value = await response.json();
  if (response.status === 401 && path !== '/api/auth/login' && !$('#login').open) $('#login').showModal();
  if (!response.ok) throw new Error(value.error || `Request returned HTTP ${response.status}.`);
  return value;
}

function turn(label, message) {
  $('.welcome')?.remove();
  const entry = el('div', undefined, label === 'You' ? 'turn' : 'turn agent');
  entry.append(el('small', label), document.createTextNode(message));
  $('#conversation').append(entry);
  entry.scrollIntoView({ block: 'nearest' });
}

function updatePreview(value) {
  generated = value;
  showingSource = false;
  $('#source-toggle').disabled = false;
  $('#send').hidden = value.method !== 'sendText';
  $('#send-format').hidden = !value.textFallback;
  drawMessage();
}

async function selectMessage(selection) {
  const value = await api('/api/openui/select', 'POST', { source: generated.source, selection });
  turn('Wabot', value.text);
  updatePreview(value);
}

function displayAction(item) {
  if (item.type === 'reply') return action(item.label, () => selectMessage({ type: 'reply', id: item.id }));
  if (item.type === 'copy') return action(item.label, async () => { await navigator.clipboard.writeText(item.code); flash('Copied to clipboard.'); });
  const href = item.type === 'call' ? `tel:${item.phoneNumber}` : item.url;
  if (typeof href !== 'string' || !/^(?:https?:\/\/|tel:\+?[0-9])/i.test(href)) return;
  const link = el('a', item.label);
  link.href = href;
  link.rel = 'noopener noreferrer';
  if (!href.startsWith('tel:')) link.target = '_blank';
  return link;
}

function renderQuestions(props) {
  const questions = props.questions.map((question) => {
    const fieldset = append(el('fieldset'), el('legend', question.label));
    for (const option of question.options) {
      const input = el('input');
      input.type = question.type === 'singleSelect' ? 'radio' : 'checkbox';
      input.name = `option:${question.id}`;
      input.value = option.id;
      fieldset.append(append(el('label'), input, el('span', option.label)));
    }
    if (question.allowCustomAnswer) fieldset.append(textInput('Custom answer', `custom:${question.id}`));
    return fieldset;
  });
  return form(async (data) => {
    const answers = Object.create(null);
    for (const question of props.questions) {
      const choices = data.getAll(`option:${question.id}`);
      const custom = String(data.get(`custom:${question.id}`) ?? '').trim();
      const values = custom && question.type === 'singleSelect' ? [custom] : choices.concat(custom ? [custom] : []);
      if (values.length) answers[question.id] = question.type === 'singleSelect' ? values[0] : values;
    }
    if (!Object.keys(answers).length) throw new Error('Choose or enter an answer.');
    await selectMessage({ type: 'form', answers });
  }, ...questions, submitButton('Submit answers'));
}

function drawMessage() {
  $('#source-toggle').textContent = showingSource ? 'View preview' : 'View source';
  const stage = $('#message-stage');
  if (showingSource) {
    stage.replaceChildren(el('pre', generated.source, 'code'));
    return;
  }
  const { component, props } = generated;
  const studio = renderStudioComponent(component, props, (label, selection) => action(label, () => selectMessage(selection)));
  if (studio) {
    stage.replaceChildren(studio);
    return;
  }
  const card = el('article', undefined, 'bubble');
  if (props.title) card.append(el('h3', props.title));
  if (props.body || props.text) card.append(el('p', props.body || props.text));
  if (component === 'Receipt') {
    const details = el('dl');
    for (const { label, value } of props.fields) details.append(el('dt', label), el('dd', value));
    card.append(details);
  }
  if (component === 'BookingCard') {
    const booking = props.booking;
    const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short', timeZone: props.timeZone });
    const details = [booking.startAt, booking.endAt].filter(Boolean).map((value) => dateFormat.format(new Date(value)));
    if (booking.location) details.push(booking.location);
    card.append(el('p', details.join('\n')));
    for (const [label, url] of [['Booking details', booking.url], ['Manage booking', booking.managementUrl]]) {
      if (url) append(card, displayAction({ type: 'url', label, url }));
    }
  }
  if (props.actions?.length) card.append(append(el('div', undefined, 'actions'), ...props.actions.map(displayAction)));
  if (component === 'ChoiceList') {
    for (const section of props.sections) {
      const choices = append(el('div', undefined, 'actions'), section.title && el('strong', section.title));
      for (const item of section.rows) {
        const button = action(item.title, () => selectMessage({ type: 'list', id: item.id }));
        if (item.description) button.append(el('br'), el('small', item.description));
        choices.append(button);
      }
      card.append(choices);
    }
  }
  if (component === 'Form') card.append(renderQuestions(props));
  if (props.footer) card.append(el('small', props.footer));
  stage.replaceChildren(card);
}

$('#source-toggle').addEventListener('click', () => { showingSource = !showingSource; drawMessage(); });
$('#composer').addEventListener('submit', (event) => {
  event.preventDefault();
  perform(event.submitter, async () => {
    const prompt = $('#prompt').value.trim();
    if (!prompt) return;
    turn('You', prompt);
    const value = await api('/api/chat', 'POST', { prompt, role: $('#role').value });
    $('#prompt').value = '';
    turn('Wabot', value.component);
    updatePreview(value);
  });
});

function fillPrompt(prompt) {
  $('#prompt').value = prompt;
  $('#prompt').focus();
}

const starterPicker = $('#starter-picker');
starterPicker.addEventListener('change', () => {
  if (starterPicker.value) fillPrompt(starterPicker.value);
  starterPicker.selectedIndex = 0;
});

for (const button of document.querySelectorAll('[data-prompt]')) {
  button.addEventListener('click', () => fillPrompt(button.dataset.prompt));
  starterPicker.add(new Option(button.firstChild.textContent.trim(), button.dataset.prompt));
}

async function loadStudioCatalog() {
  const suggestions = $('#starter-prompts');
  if (starterPicker.dataset.loaded) return;
  const components = await api('/api/openui/catalog');
  if (!Array.isArray(components)) return;
  for (const { label, prompt } of components) {
    const button = el('button', label);
    button.type = 'button';
    const arrow = el('span', '↗');
    arrow.setAttribute('aria-hidden', 'true');
    button.append(arrow);
    button.addEventListener('click', () => fillPrompt(prompt));
    suggestions?.append(button);
    starterPicker.add(new Option(label, prompt));
  }
  starterPicker.dataset.loaded = 'true';
}

$('#send').addEventListener('submit', (event) => {
  event.preventDefault();
  perform(event.submitter, async () => {
    const result = await api('/api/whatsapp/send', 'POST', { to: $('#recipient').value.trim(), source: generated.source });
    flash(result.dry_run ? 'Dry run recorded. No WhatsApp message was sent.' : 'Message submitted to wabot.');
  });
});

function surface(title, ...children) {
  return append(el('section', undefined, 'surface'), title && el('h2', title), ...children);
}

function item(title, body, data) {
  return append(el('article', undefined, 'item'), el('h3', title), body && el('p', body), data && el('pre', JSON.stringify(data, null, 2)));
}

function detailHeader(title, description) {
  return [el('h1', title), el('p', description)];
}

async function renderActivity(root, kind = 'runs') {
  const metrics = await api('/api/activity/metrics');
  const data = await api(`/api/activity/${kind}`);
  const summary = el('div', undefined, 'kpis');
  for (const [key, label] of [['runs', 'Runs'], ['inbox', 'Inbound'], ['input_tokens', 'Input tokens'], ['output_tokens', 'Output tokens']]) {
    summary.append(append(el('div', undefined, 'kpi'), el('strong', metrics[key]), el('span', label)));
  }
  const tabs = el('div', undefined, 'tabs');
  for (const [key, label] of [['runs', 'Runs'], ['inbox', 'Inbox'], ['events', 'Events']]) {
    const button = action(label, () => renderActivity(root, key));
    button.setAttribute('aria-pressed', key === kind);
    tabs.append(button);
  }
  const list = data.map((record) => item(record.component || record.kind || record.push_name || record.from || String(record.id), record.prompt || record.text, kind === 'events' ? record.data : undefined));
  root.replaceChildren(...detailHeader('Activity', 'Review model runs, inbound messages, and service events.'), summary, tabs, surface('', ...(list.length ? list : [el('p', 'No activity yet.')])));
}

function contactMemory() {
  const panel = el('div');
  async function load(jid) {
    const path = `/api/memory/${encodeURIComponent(jid).replaceAll('%40', '@')}`;
    const facts = await api(path);
    const list = facts.map(({ key, value }) => append(item(key, value), action('Remove', async () => {
      if (!window.confirm(`Remove the ${key} fact?`)) return;
      await api(`${path}/facts/${encodeURIComponent(key)}`, 'DELETE');
      await load(jid);
    })));
    panel.replaceChildren(el('h3', jid), ...list,
      form(async (data) => {
        await api(`${path}/facts`, 'PUT', Object.fromEntries(data));
        await load(jid);
      }, append(el('div', undefined, 'form-grid'), textInput('Key', 'key', '', { required: true }),
        textInput('Fact', 'value', '', { required: true })), submitButton('Save fact')));
  }
  return surface('Contact facts',
    form((data) => load(String(data.get('contact')).trim()), textInput('Contact JID', 'contact', '', { required: true }), submitButton('Look up contact')),
    panel);
}

async function renderResearch(root) {
  const { configured, jobs } = await api('/api/research');
  const results = el('div');
  for (const job of jobs) {
    const row = item(`Job ${job.id} · ${job.status}`, job.prompt);
    if (job.status === 'pending') row.append(action('Cancel', async () => {
      await api(`/api/research/${job.id}`, 'DELETE');
      await renderResearch(root);
    }));
    if (['complete', 'failed'].includes(job.status)) row.append(action('View result', async () => {
      const current = await api(`/api/research/${job.id}`);
      const result = el('pre', JSON.stringify(current.result, null, 2), 'code');
      row.querySelector('pre')?.remove();
      row.append(result);
    }));
    results.append(row);
  }
  const editor = configured ? form(async (data) => {
    await api('/api/research', 'POST', Object.fromEntries(data));
    await renderResearch(root);
  }, textInput('Research question', 'prompt', '', { required: true, multiline: true }), submitButton('Start research'))
    : el('p', 'Set WABOT_AGENT_WEB_AGENT_URL to connect a research service.');
  root.replaceChildren(...detailHeader('Research', 'Run and review web research jobs.'), surface('New research', editor),
    surface('Research jobs', action('Refresh', () => renderResearch(root)), jobs.length ? results : el('p', 'No jobs yet.')));
}

async function renderRecords(root, kind) {
  const records = await api(`/api/records/${kind}`);
  const isAgents = kind === 'agents';
  const editor = (id = '', value = {}) => form(async (data) => {
    const key = String(data.get('id')).trim();
    if (!id && records.some((record) => record.id === key)) throw new Error('That ID is already in use.');
    const payload = Object.fromEntries(data);
    delete payload.id;
    await api(`/api/records/${kind}/${encodeURIComponent(key)}`, 'PUT', payload);
    await loadAgents();
    await renderRecords(root, kind);
  }, ...(id ? [append(el('label', 'ID'), Object.assign(el('input'), { name: 'id', value: id, readOnly: true }))]
    : [textInput('ID', 'id', '', { required: true, pattern: '[a-zA-Z0-9_][a-zA-Z0-9_.-]*' })]),
  ...(isAgents ? [textInput('Name', 'name', value.name, { required: true }), textInput('Model override', 'model', value.model)] : []),
  textInput(isAgents ? 'Instructions' : 'Content', isAgents ? 'instructions' : 'content', isAgents ? value.instructions : value.content, { multiline: true, required: true }),
  append(el('div', undefined, 'toolbar'), submitButton('Save'), id && action('Remove', async () => {
    if (!window.confirm(`Remove ${id}?`)) return;
    await api(`/api/records/${kind}/${encodeURIComponent(id)}`, 'DELETE');
    await loadAgents();
    await renderRecords(root, kind);
  })));
  const title = isAgents ? 'Agents' : 'Knowledge';
  const description = isAgents ? 'Create workspace agent profiles and customize model instructions.' : 'Manage shared instructions and workspace notes. Use “instructions” as the ID for shared model context.';
  root.replaceChildren(...detailHeader(title, description),
    ...records.map(({ id, value }) => surface(value.name || id, editor(id, value))),
    surface(isAgents ? 'New agent' : 'New note', editor()), ...(!isAgents ? [contactMemory()] : []));
}

async function renderReminders(root) {
  const reminders = await api('/api/reminders');
  const editor = form(async (data) => {
    const date = new Date(data.get('date'));
    await api('/api/reminders', 'POST', { recipient: data.get('recipient'), message: data.get('message'), due_at: Math.floor(date.getTime() / 1000) });
    await renderReminders(root);
  }, append(el('div', undefined, 'form-grid'), textInput('Recipient JID', 'recipient', '', { required: true }), textInput('Due date', 'date', '', { type: 'datetime-local', required: true })),
  textInput('Message', 'message', '', { required: true, multiline: true }), submitButton('Schedule'));
  const list = reminders.map((entry) => append(item(entry.recipient, `${entry.message}\n${new Date(entry.due_at * 1000).toLocaleString()} · ${entry.status}`),
    entry.status === 'pending' && action('Cancel', async () => { await api(`/api/reminders/${entry.id}`, 'DELETE'); await renderReminders(root); })));
  root.replaceChildren(...detailHeader('Reminders', 'Schedule WhatsApp messages and review delivery status.'), surface('Schedule a reminder', editor), surface('Scheduled messages', ...(list.length ? list : [el('p', 'No reminders yet.')])));
}

function selectInput(label, name, options) {
  const select = el('select');
  select.name = name;
  for (const [value, text] of options) select.add(new Option(text, value));
  return append(el('label', label), select);
}

function listInput(value) {
  return String(value || '').split(',').map((entry) => entry.trim()).filter(Boolean);
}

function attachmentData(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.addEventListener('load', () => resolve(String(reader.result).split(',')[1]));
    reader.addEventListener('error', () => reject(new Error('Could not read the file.')));
    reader.readAsDataURL(file);
  });
}

function renderOperator(root) {
  const media = form(async (data) => {
    const file = data.get('file');
    if (!file?.size || file.size > 720000) throw new Error('Choose a file up to 720 KB.');
    const result = await api('/api/whatsapp/media', 'POST', {
      to: data.get('to'), kind: data.get('kind'), caption: data.get('caption'),
      mime: file.type, filename: file.name, file: await attachmentData(file),
    });
    flash(result.dry_run ? 'Attachment dry run recorded.' : 'Attachment submitted to wabot.');
  }, append(el('div', undefined, 'form-grid'),
    textInput('Recipient JID', 'to', '', { required: true }),
    selectInput('Attachment type', 'kind', [['image', 'Image'], ['document', 'Document'], ['audio', 'Audio'], ['video', 'Video']])),
  textInput('File', 'file', '', { required: true, type: 'file' }), textInput('Caption', 'caption'), submitButton('Submit attachment'));

  const result = el('pre', '', 'code');
  result.hidden = true;
  const operations = form(async (data) => {
    const op = data.get('operation');
    const payload = {
      chat: String(data.get('chat')).trim(),
      phones: listInput(data.get('ids')),
      message_ids: listInput(data.get('ids')),
      message_id: data.get('ids'),
      text: data.get('text'), reaction: data.get('text'), state: data.get('text') || 'composing',
      mute: data.has('enabled'), archive: data.has('enabled'), pin: data.has('enabled'),
    };
    if (['edit', 'revoke'].includes(op) && !window.confirm(`Apply ${op} to this WhatsApp message?`)) return;
    const value = await api(`/api/whatsapp/operation/${op}`, 'POST', payload);
    result.textContent = JSON.stringify(value, null, 2);
    result.hidden = false;
  }, append(el('div', undefined, 'form-grid'),
    selectInput('Operation', 'operation', [['contacts', 'Find contacts'], ['profile', 'User profile'], ['react', 'React'], ['edit', 'Edit'], ['revoke', 'Revoke'],
      ['read', 'Mark read'], ['typing', 'Typing indicator'], ['mute', 'Mute'], ['archive', 'Archive'], ['pin', 'Pin']]),
    textInput('Chat JID', 'chat'), textInput('Phone numbers or message IDs', 'ids'), textInput('Message text, reaction, or typing state', 'text')),
  append(el('label', 'Enable mute, archive, or pin'), Object.assign(el('input'), { name: 'enabled', type: 'checkbox', className: 'toggle' })),
  submitButton('Run operation'));
  root.replaceChildren(...detailHeader('WhatsApp tools', 'Submit attachments and perform operations on the linked device.'), surface('Attachment', media), surface('Chat and message operations', operations, result));
}

async function renderGroups(root) {
  const result = await api('/api/whatsapp/groups').catch((error) => ({ error: error.message }));
  const groups = Array.isArray(result) ? result : result.groups || [];
  const create = form(async (data) => {
    const response = await api('/api/whatsapp/groups', 'POST', { name: data.get('name'), participants: String(data.get('participants')).split(',').map((entry) => entry.trim()).filter(Boolean) });
    if (response.dry_run) flash('Group creation was a dry run.');
    await renderGroups(root);
  }, textInput('Group name', 'name', '', { required: true }), textInput('Participant JIDs, separated by commas', 'participants'), submitButton('Create group'));
  const output = el('pre', '', 'code');
  output.hidden = true;
  const manage = form(async (data) => {
    const operation = data.get('operation');
    const id = encodeURIComponent(String(data.get('jid')).trim()).replaceAll('%40', '@');
    const path = `/api/whatsapp/groups/${id}`;
    const value = String(data.get('value')).trim();
    let result;
    if (operation === 'details') result = await api(path);
    else if (['name', 'topic', 'announce', 'locked'].includes(operation)) {
      result = await api(path, 'PATCH', { [operation]: ['announce', 'locked'].includes(operation) ? value === 'true' : value });
    } else if (['add', 'remove', 'promote', 'demote'].includes(operation)) {
      result = await api(`${path}/participants`, 'POST', { participants: listInput(value), action: operation });
    } else if (operation === 'invite' || operation === 'reset-invite') {
      result = await api(`${path}/invite`, 'POST', { reset: operation === 'reset-invite' });
    } else if (operation === 'join') {
      result = await api('/api/whatsapp/groups/join', 'POST', { invite_link: value });
    } else if (operation === 'leave' && window.confirm('Leave this WhatsApp group?')) {
      result = await api(`${path}/leave`, 'POST', {});
    } else return;
    output.textContent = JSON.stringify(result, null, 2);
    output.hidden = false;
  }, append(el('div', undefined, 'form-grid'), textInput('Group JID', 'jid'),
    selectInput('Operation', 'operation', [['details', 'Details'], ['name', 'Rename'], ['topic', 'Change topic'], ['announce', 'Set announcements only'],
      ['locked', 'Set group lock'], ['add', 'Add participants'], ['remove', 'Remove participants'], ['promote', 'Promote participants'],
      ['demote', 'Demote participants'], ['invite', 'Get invite link'], ['reset-invite', 'Reset invite link'], ['join', 'Join by invite'], ['leave', 'Leave']]),
    textInput('Value, participant JIDs, or invite link', 'value')), submitButton('Run group operation'));
  root.replaceChildren(...detailHeader('Groups', 'View and manage groups on the linked device.'),
    surface('Groups', ...groups.map((group) => item(group.name || group.jid, group.jid)), (result.error || !groups.length) && el('p', result.error || 'No groups returned.')),
    surface('Create a group', create), surface('Manage a group', manage, output));
}

async function renderPair(root, version) {
  const pair = await api('/api/whatsapp/pairing');
  if (version !== viewVersion) return;
  const { status, image, error } = pair;
  const img = image ? Object.assign(el('img', undefined, 'qr'), { src: image, alt: 'WhatsApp linked-device pairing QR code' }) : undefined;
  root.replaceChildren(...detailHeader('Pair device', 'Link WhatsApp from Linked devices on your phone.'),
    surface(status?.connected ? 'Device connected' : 'Pairing code', img, el('p', error || status?.detail || (status?.connected ? 'WhatsApp is ready.' : image ? 'Scan the QR code with WhatsApp.' : 'Waiting for a pairing code.')), action('Refresh now', () => { clearTimeout(pairingTimer); return renderPair(root, version); })));
  pairingTimer = setTimeout(() => { if (version === viewVersion) renderPair(root, version).catch((failure) => flash(failure.message)); }, 5000);
}

async function loadAgents() {
  const agents = await api('/api/records/agents');
  const role = $('#role');
  const previous = role.value;
  role.replaceChildren(new Option('Default', ''), ...agents.map(({ id, value }) => new Option(value.name || id, id)));
  if (agents.some(({ id }) => id === previous)) role.value = previous;
}

async function changeView(view) {
  const version = ++viewVersion;
  clearTimeout(pairingTimer);
  currentView = view;
  $('#crumb').textContent = headings[view];
  for (const button of document.querySelectorAll('[data-view]')) {
    if (button.dataset.view === view) button.setAttribute('aria-current', 'page');
    else button.removeAttribute('aria-current');
  }
  $('#studio').hidden = view !== 'studio';
  const target = $('#detail');
  target.hidden = view === 'studio';
  if (view === 'studio') return;
  const root = el('div');
  target.replaceChildren(root);
  root.append(...detailHeader(headings[view], 'Loading…'));
  try {
    if (view === 'activity') await renderActivity(root);
    if (view === 'knowledge' || view === 'agents') await renderRecords(root, view);
    if (view === 'reminders') await renderReminders(root);
    if (view === 'research') await renderResearch(root);
    if (view === 'groups') await renderGroups(root);
    if (view === 'operator') renderOperator(root);
    if (view === 'pair') await renderPair(root, version);
  } catch (error) {
    root.replaceChildren(...detailHeader(headings[view], error.message));
  }
}

async function ready() {
  const status = await api('/ready');
  $('#status').textContent = status.provider === 'offline' ? 'Offline mode' : status.provider;
  $('#policy-label').textContent = `Send policy: ${status.send_policy}`;
  $('#logout').hidden = !window.sessionStorage.getItem('signed-in');
  await Promise.all([loadAgents(), loadStudioCatalog()]);
  if (currentView !== 'studio') await changeView(currentView);
}

for (const button of document.querySelectorAll('[data-view]')) {
  button.addEventListener('click', () => changeView(button.dataset.view));
}
$('#login').addEventListener('cancel', (event) => event.preventDefault());
$('#login-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  $('#login-error').textContent = '';
  try {
    await api('/api/auth/login', 'POST', Object.fromEntries(new FormData(event.currentTarget)));
    window.sessionStorage.setItem('signed-in', '1');
    $('#login-form').reset();
    $('#login').close();
    await ready();
  } catch (error) { $('#login-error').textContent = error.message; }
});
$('#logout').addEventListener('click', async () => {
  await api('/api/auth/logout', 'POST');
  window.sessionStorage.removeItem('signed-in');
  window.location.reload();
});

if (location.pathname === '/pair') currentView = 'pair';
if (location.pathname === '/knowledge') currentView = 'knowledge';
ready().catch((error) => {
  $('#status').textContent = $('#login').open ? 'Sign-in required' : 'Workspace unavailable';
  if (!$('#login').open) flash(error.message);
});
