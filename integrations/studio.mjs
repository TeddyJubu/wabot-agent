import { createLibrary, createParser, defineComponent, jsonToOpenUI } from '@openuidev/lang-core';
import { z } from 'zod';
import { compileOpenUI, createOpenUIMessage, openwaLibrary } from '@open-wa/plugin-sdk/openui';

const short = z.string().trim().min(1).max(100);
const copy = z.string().trim().min(1).max(240);
const title = { title: short };
const id = z.string().regex(/^[a-zA-Z0-9_-]{1,48}$/);
const withUniqueIds = (shape) => z.array(shape).min(1).max(6)
  .refine((items) => new Set(items.map((item) => item.id)).size === items.length, 'IDs must be unique.');

const catalog = {
  OrderTimeline: {
    description: 'Show confirmed order or shipment milestones in order. Never invent tracking updates.',
    label: 'Order timeline',
    prompt: 'Show a sample order tracking timeline',
    match: /tracking|shipment|order timeline|order status|delivery status/i,
    props: z.strictObject({
      ...title, reference: short,
      steps: z.array(z.strictObject({ label: short, detail: copy.optional(), state: z.enum(['complete', 'current', 'pending']) })).min(1).max(6),
    }),
    example: {
      title: 'Order on its way', reference: 'Sample order #1042',
      steps: [
        { label: 'Order confirmed', state: 'complete' },
        { label: 'Packed', state: 'complete' },
        { label: 'In transit', state: 'current', detail: 'Handed to the carrier' },
        { label: 'Delivered', state: 'pending' },
      ],
    },
    lines: ({ reference, steps }) => [reference, ...steps.map(({ label, detail, state }) => `${label} · ${state}${detail ? ` — ${detail}` : ''}`)],
  },
  ComparisonTable: {
    description: 'Compare two or three options across the same criteria. Each row has one value per option.',
    label: 'Comparison',
    prompt: 'Compare sample plans side by side',
    match: /compar|side.by.side/i,
    props: z.strictObject({
      ...title, options: z.array(short).min(2).max(3),
      rows: z.array(z.strictObject({ label: short, values: z.array(short).min(2).max(3) })).min(1).max(6),
    }).refine(({ options, rows }) => rows.every((row) => row.values.length === options.length), 'Each row must match the number of options.'),
    example: {
      title: 'Sample plans', options: ['Starter', 'Team'],
      rows: [{ label: 'Seats', values: ['1', '5'] }, { label: 'Support', values: ['Email', 'Priority email'] }, { label: 'Billing', values: ['Monthly', 'Monthly or annual'] }],
    },
    lines: ({ options, rows }) => [options.join(" / "), ...rows.map(({ label, values }) => `${label}: ${values.join(" / ")}`)],
  },
  Checklist: {
    description: 'Break a process into steps the reader can check off locally.',
    label: 'Checklist',
    prompt: 'Make a sample onboarding checklist',
    match: /checklist|onboard|to.do/i,
    props: z.strictObject({
      ...title, items: withUniqueIds(z.strictObject({ id, label: short, checked: z.boolean() })),
    }),
    example: {
      title: 'Getting started',
      items: [{ id: 'welcome', label: 'Read the welcome guide', checked: true }, { id: 'profile', label: 'Complete your profile', checked: false }, { id: 'team', label: 'Meet your team', checked: false }],
    },
    lines: ({ items }) => items.map(({ label, checked }) => `${checked ? '✓' : '☐'} ${label}`),
  },
  FAQ: {
    description: 'Present short answers to common questions in an expandable list.',
    label: 'FAQ',
    prompt: 'Show a sample FAQ for a storefront',
    match: /\bfaq\b|frequently asked|common questions/i,
    props: z.strictObject({
      ...title, entries: z.array(z.strictObject({ question: short, answer: copy })).min(1).max(6),
    }),
    example: {
      title: 'Storefront FAQ',
      entries: [{ question: 'Where can I see my order status?', answer: 'Open your order confirmation and follow its tracking link.' }, { question: 'Who can help with an order?', answer: 'Contact the store and include your order reference.' }],
    },
    lines: ({ entries }) => entries.map(({ question, answer }) => `${question}\n${answer}`),
  },
  SupportTicket: {
    description: 'Summarize an existing support case with its confirmed status and next step.',
    label: 'Support ticket',
    prompt: 'Show a sample support ticket update',
    match: /support ticket|support case|ticket status/i,
    props: z.strictObject({
      ...title, reference: short, status: z.enum(['open', 'in_progress', 'waiting', 'resolved']),
      summary: copy, nextStep: copy.optional(),
    }),
    example: { title: 'Delivery question', reference: 'Sample ticket #582', status: 'waiting', summary: 'The support team has received the request.', nextStep: 'Share your order reference so support can locate the shipment.' },
    lines: ({ reference, status, summary, nextStep }) => [reference, `Status: ${status.replaceAll('_', ' ')}`, summary, nextStep && `Next step: ${nextStep}`],
  },
  AppointmentPicker: {
    description: 'Let someone express a preference among supplied appointment options. Selecting an option never books it.',
    label: 'Appointment options',
    prompt: 'Show sample appointment time options',
    match: /appointment.*(?:options|times|slots)|(?:select|choose|pick).*appointment|availability/i,
    props: z.strictObject({
      ...title, slots: withUniqueIds(z.strictObject({ id, label: short, detail: copy.optional() })),
    }),
    example: {
      title: 'Preferred consultation time',
      slots: [{ id: 'morning', label: 'Tuesday, 10:00 AM', detail: '30-minute consultation' }, { id: 'afternoon', label: 'Thursday, 2:30 PM', detail: '30-minute consultation' }],
    },
    lines: ({ slots }) => ['Reply with your preferred time:', ...slots.map(({ label, detail }) => detail ? `${label} — ${detail}` : label)],
  },
};

const studioComponents = Object.entries(catalog).map(([name, { props, description }]) =>
  defineComponent({ name, props, description, component: null }));
const nativeComponents = Object.values(openwaLibrary.components).filter(({ name }) => name !== 'Message');
const components = [...nativeComponents, ...studioComponents];
const message = defineComponent({
  name: 'Message',
  props: z.strictObject({ content: z.union(components.map(({ ref }) => ref)) }),
  description: 'One message to the current person.',
  component: null,
});
const library = createLibrary({ id: 'wabot-studio', root: 'Message', components: [message, ...components] });
const parser = createParser(library.toJSONSchema(), library.root);

export function studioCatalog() {
  return Object.entries(catalog).map(([component, { label, prompt }]) => ({ component, label, prompt }));
}

export function studioExample(prompt) {
  if (/^Preferred appointment:/i.test(prompt)) return { matched: false };
  const match = Object.keys(catalog).find((name) => catalog[name].match.test(prompt));
  return match ? buildStudio(match, catalog[match].example) : { matched: false };
}

export function studioPrompt() {
  return library.prompt({
    toolCalls: false, bindings: false, builtinFunctions: false,
    additionalRules: [
      'Return exactly one Message containing one component. Use only literal data and component references.',
      'Use studio cards for their specific purpose and core message components for text, receipts, bookings, buttons, lists or surveys.',
      'Use known facts only. Label requested examples clearly. Never invent order, support or booking state.',
      'The host supplies recipients. Do not include queries, mutations, tools, state or executable actions.',
    ],
  });
}

function buildStudio(component, props) {
  const definition = catalog[component];
  const clean = definition.props.parse(props);
  const source = jsonToOpenUI({
    type: 'element', typeName: 'Message', partial: false,
    props: { content: { type: 'element', typeName: component, partial: false, props: clean } },
  }, library);
  const allText = [clean.title, ...definition.lines(clean)].filter(Boolean).join('\n');
  const fallback = compileOpenUI(createOpenUIMessage('TextMessage', { text: allText }));
  return { component, props: clean, source, method: fallback.method, value: fallback.value, text: fallback.text, textFallback: true };
}

export function compileStudio(source) {
  if (typeof source !== 'string' || source.length > 64_000 || !source.trim()) return compileOpenUI(source);
  const result = parser.parse(source);
  const content = result.root?.props.content;
  const name = content?.typeName;
  if (!Object.hasOwn(catalog, name)) return compileOpenUI(source);
  if (result.root.typeName !== 'Message' || result.root.partial || content.type !== 'element' || content.partial ||
      result.meta.incomplete || result.meta.errors.length || result.meta.unresolved.length || result.meta.orphaned.length ||
      result.rootExpression || result.queryStatements.length || result.mutationStatements.length ||
      Object.keys(result.stateDeclarations).length) {
    throw new Error('Use one complete, static studio message.');
  }
  return buildStudio(name, content.props);
}

export function appointmentSelection(compiled, selection) {
  const picked = z.strictObject({ type: z.literal('appointment'), id }).parse(selection);
  const slot = compiled.props.slots.find((item) => item.id === picked.id);
  if (!slot) throw new Error('Appointment option does not match the message.');
  return { text: `Preferred appointment: ${slot.label}` };
}
