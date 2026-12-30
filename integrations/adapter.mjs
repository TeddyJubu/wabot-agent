import QRCode from 'qrcode';
import {
  compileOpenUI, createOpenUIMessage, openUIPrompt, openUIResponseText,
  OpenUISelectionSchema,
} from '@open-wa/plugin-sdk/openui';
import { appointmentSelection, compileStudio, studioCatalog, studioExample, studioPrompt } from './studio.mjs';

function multipart(body) {
  const { file, filename, mime, ...fields } = body;
  if (typeof file !== 'string' || !/^[A-Za-z0-9+/]+={0,2}$/.test(file)) {
    throw new Error('Invalid attachment encoding.');
  }
  const bytes = Buffer.from(file, 'base64');
  if (bytes.length > 720_000 || bytes.toString('base64') !== file) {
    throw new Error('Invalid or oversized attachment.');
  }
  const form = new FormData();
  const safeFilename = String(filename || 'attachment').split(/[\\/]/).at(-1).slice(0, 200);
  form.append('file', new Blob([bytes], { type: mime || 'application/octet-stream' }), safeFilename);
  form.append('filename', safeFilename);
  for (const [key, value] of Object.entries(fields)) form.append(key, value);
  return form;
}

async function request({ url, method, token, body, wabot, upload }) {
  const headers = { Accept: 'application/json' };
  if (token && wabot) headers["X-Token"] = token;
  else if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== null && !upload) headers['Content-Type'] = 'application/json';
  const reply = await fetch(url, {
    method, headers, body: body === null ? undefined : upload ? multipart(body) : JSON.stringify(body),
    redirect: 'error', signal: AbortSignal.timeout(25000),
  });
  const reader = reply.body?.getReader();
  const decoder = new TextDecoder();
  let length = 0;
  let text = '';
  while (reader) {
    const { value, done } = await reader.read();
    if (done) break;
    length += value.length;
    if (length > 2_000_000) {
      await reader.cancel();
      throw new Error('Upstream response exceeds the size limit.');
    }
    text += decoder.decode(value, { stream: true });
  }
  text += decoder.decode();
  if (!reply.ok) return { ok: false, status: reply.status, error: 'Upstream request failed.' };
  return { ok: true, status: reply.status, data: text ? JSON.parse(text) : {} };
}

try {
  const chunks = [];
  for await (const chunk of process.stdin) chunks.push(chunk);
  const input = JSON.parse(Buffer.concat(chunks).toString('utf8'));
  let output;
  switch (process.argv[2]) {
    case 'prompt': output = { prompt: input?.native ? openUIPrompt() : studioPrompt() }; break;
    case 'compile': output = input.native ? compileOpenUI(input.source) : compileStudio(input.source); break;
    case 'catalog': output = studioCatalog(); break;
    case 'demo': output = studioExample(input.prompt); break;
    case 'build': {
      const source = createOpenUIMessage(input.component, input.props);
      output = compileOpenUI(source);
      break;
    }
    case 'selection': {
      const compiled = compileStudio(input.source);
      if (compiled.component === 'AppointmentPicker') {
        output = appointmentSelection(compiled, input.selection);
        break;
      }
      const content = compiled.interactive;
      const selection = OpenUISelectionSchema.parse(input.selection);
      const text = content && openUIResponseText(content, selection);
      if (!text) throw new Error('Selection does not match the message.');
      output = { text };
      break;
    }
    case 'qr':
      output = { image: await QRCode.toDataURL(input.qr, { margin: 2, width: 280 }) };
      break;
    case 'request':
      output = await request(input);
      break;
    default: throw new Error('Unknown adapter operation.');
  }
  process.stdout.write(JSON.stringify(output));
} catch (error) {
  const message = process.argv[2] === 'request' ? 'Upstream is unavailable or returned invalid JSON.'
    : (error instanceof Error ? error.message : 'OpenUI operation failed.');
  process.stdout.write(JSON.stringify({ error: message.slice(0, 1000) }));
}
