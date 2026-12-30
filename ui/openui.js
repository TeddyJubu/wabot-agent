function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
}

const checklistState = new WeakMap();

const renderers = {
  OrderTimeline(props) {
    const card = element('div');
    card.append(element('p', props.reference, 'studio-reference'));
    const timeline = element('ol', undefined, 'studio-timeline');
    for (const step of props.steps) {
      const row = element('li');
      row.dataset.state = step.state;
      if (step.state === 'current') row.setAttribute('aria-current', 'step');
      const status = { complete: 'Complete', current: 'In progress', pending: 'Pending' }[step.state];
      row.append(element('strong', step.label), element('span', status, 'studio-state'));
      if (step.detail) row.append(element('p', step.detail));
      timeline.append(row);
    }
    card.append(timeline);
    return card;
  },

  ComparisonTable(props) {
    const scroll = element('div', undefined, 'studio-table-scroll');
    scroll.tabIndex = 0;
    scroll.setAttribute('role', 'region');
    scroll.setAttribute('aria-label', props.title);
    const table = element('table', undefined, 'studio-table');
    const header = table.createTHead().insertRow();
    for (const label of ['Feature', ...props.options]) {
      const cell = element('th', label);
      cell.scope = 'col';
      header.append(cell);
    }
    const body = table.createTBody();
    for (const row of props.rows) {
      const tr = body.insertRow();
      const heading = element('th', row.label);
      heading.scope = 'row';
      tr.append(heading, ...row.values.map((value) => element('td', value)));
    }
    scroll.append(table);
    return scroll;
  },

  Checklist(props) {
    const items = element('ul', undefined, 'studio-checklist');
    const state = checklistState.get(props) ?? new Map(props.items.map(({ id, checked }) => [id, checked]));
    checklistState.set(props, state);
    const progress = element('p', undefined, 'studio-reference');
    progress.setAttribute('aria-live', 'polite');
    function updateProgress() {
      const checked = [...state.values()].filter(Boolean).length;
      progress.textContent = `${checked} of ${props.items.length} complete`;
    }
    for (const item of props.items) {
      const li = element('li');
      const label = element('label');
      const input = element('input');
      input.type = 'checkbox';
      input.checked = state.get(item.id);
      input.addEventListener('change', () => {
        state.set(item.id, input.checked);
        updateProgress();
      });
      label.append(input, element('span', item.label));
      li.append(label);
      items.append(li);
    }
    updateProgress();
    const card = element('div');
    card.append(progress, items);
    return card;
  },

  FAQ(props) {
    const card = element('div', undefined, 'studio-faq');
    for (const { question, answer } of props.entries) {
      const details = element('details');
      details.append(element('summary', question), element('p', answer));
      card.append(details);
    }
    return card;
  },

  SupportTicket(props) {
    const card = element('div');
    const header = element('div', undefined, 'studio-ticket-meta');
    const status = { open: 'Open', in_progress: 'In progress', waiting: 'Waiting', resolved: 'Resolved' }[props.status];
    header.append(element('span', props.reference, 'studio-reference'), element('span', status, 'studio-state'));
    card.append(header, element('p', props.summary));
    if (props.nextStep) {
      const next = element('div', undefined, 'studio-next-step');
      next.append(element('strong', 'Next step'), element('p', props.nextStep));
      card.append(next);
    }
    return card;
  },

  AppointmentPicker(props, select) {
    const list = element('div', undefined, 'actions studio-slots');
    for (const slot of props.slots) {
      const button = select(slot.label, { type: 'appointment', id: slot.id });
      if (slot.detail) button.append(element('small', slot.detail));
      list.append(button);
    }
    list.append(element('small', 'Selecting a time shares your preference.', 'studio-reference'));
    return list;
  },
};

export function renderStudioComponent(component, props, select) {
  if (!Object.hasOwn(renderers, component)) return null;
  const card = element('article', undefined, 'bubble studio-card');
  card.append(element('h3', props.title), renderers[component](props, select));
  return card;
}
