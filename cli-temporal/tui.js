const readline = require('node:readline');
const { stdin: defaultStdin, stdout: defaultStdout } = require('node:process');

const ANSI = {
  reset: '\x1b[0m',
  bold: '\x1b[1m',
  dim: '\x1b[2m',
  reverse: '\x1b[7m',
  cyan: '\x1b[36m',
  green: '\x1b[32m',
  red: '\x1b[31m',
  yellow: '\x1b[33m',
  gray: '\x1b[90m',
};

const ANSI_REGEX = /\x1b\[[0-9;]*m/g;

function stripAnsi(text) {
  return String(text ?? '').replace(ANSI_REGEX, '');
}

function visibleLength(text) {
  return [...stripAnsi(text)].length;
}

function sanitizeSingleLine(text) {
  return String(text ?? '').replace(/[\r\n\t]+/g, ' ');
}

function truncateVisible(text, maxWidth) {
  const clean = sanitizeSingleLine(text);
  if (maxWidth <= 0) return '';
  if (visibleLength(clean) <= maxWidth) return clean;
  if (maxWidth === 1) return '…';

  let out = '';
  let vis = 0;
  let hasAnsi = false;
  let idx = 0;

  while (idx < clean.length && vis < maxWidth - 1) {
    if (clean[idx] === '\x1b' && clean[idx + 1] === '[') {
      const match = clean.slice(idx).match(/^\x1b\[[0-9;]*m/);
      if (match) {
        out += match[0];
        idx += match[0].length;
        hasAnsi = true;
        continue;
      }
    }
    const cp = clean.codePointAt(idx);
    const ch = String.fromCodePoint(cp);
    out += ch;
    idx += ch.length;
    vis += 1;
  }

  return `${out}…${hasAnsi ? ANSI.reset : ''}`;
}

function padVisible(text, width, align = 'left') {
  if (width <= 0) return '';
  const fitted = truncateVisible(text, width);
  const diff = Math.max(0, width - visibleLength(fitted));
  if (diff === 0) return fitted;
  if (align === 'right') return `${' '.repeat(diff)}${fitted}`;
  if (align === 'center') {
    const left = Math.floor(diff / 2);
    return `${' '.repeat(left)}${fitted}${' '.repeat(diff - left)}`;
  }
  return `${fitted}${' '.repeat(diff)}`;
}

function wrapText(text, maxWidth) {
  const safeWidth = Math.max(8, maxWidth);
  const paragraphs = String(text ?? '').split('\n');
  const result = [];

  for (const para of paragraphs) {
    const clean = stripAnsi(para).replace(/\t/g, '  ').trimEnd();
    if (!clean) {
      result.push('');
      continue;
    }
    const words = clean.split(/\s+/);
    let current = '';
    for (const word of words) {
      if (!current) {
        if (visibleLength(word) <= safeWidth) {
          current = word;
        } else {
          let rest = word;
          while (visibleLength(rest) > safeWidth) {
            const chars = [...rest];
            result.push(chars.slice(0, safeWidth).join(''));
            rest = chars.slice(safeWidth).join('');
          }
          current = rest;
        }
      } else if (visibleLength(current) + 1 + visibleLength(word) <= safeWidth) {
        current += ` ${word}`;
      } else {
        result.push(current);
        current = '';
        if (visibleLength(word) <= safeWidth) {
          current = word;
        } else {
          let rest = word;
          while (visibleLength(rest) > safeWidth) {
            const chars = [...rest];
            result.push(chars.slice(0, safeWidth).join(''));
            rest = chars.slice(safeWidth).join('');
          }
          current = rest;
        }
      }
    }
    if (current) result.push(current);
  }

  return result;
}

function formatKeyValues(entries, maxWidth) {
  const safeWidth = Math.max(16, maxWidth);
  const valid = entries.filter((e) => e && e.label !== undefined);
  const labelWidth = Math.min(
    Math.floor(safeWidth * 0.42),
    Math.max(8, ...valid.map((e) => visibleLength(e.label)))
  );
  const valueWidth = Math.max(8, safeWidth - labelWidth - 3);
  const lines = [];

  for (const item of valid) {
    const rawValue = item.value === null || item.value === undefined || item.value === '' ? '-' : String(item.value);
    const wrapped = wrapText(rawValue, valueWidth);
    const color = item.color || '';
    const reset = color ? ANSI.reset : '';

    wrapped.forEach((part, idx) => {
      const leftPart =
        idx === 0
          ? `${ANSI.gray}${padVisible(`${item.label}:`, labelWidth + 1)}${ANSI.reset}`
          : ' '.repeat(labelWidth + 1);
      lines.push(`${leftPart} ${color}${truncateVisible(part, valueWidth)}${reset}`);
    });
  }
  return lines;
}

function formatTable(colDefs, rows, maxWidth) {
  const safeWidth = Math.max(18, maxWidth);
  if (!rows || rows.length === 0) {
    return [`${ANSI.gray}  (Sin registros para mostrar)${ANSI.reset}`];
  }

  // En ventanas muy angostas colapsa automáticamente a tarjetas legibles.
  if (safeWidth < colDefs.length * 10) {
    const cards = [];
    rows.forEach((row, idx) => {
      if (idx > 0) {
        cards.push(`${ANSI.gray}${'─'.repeat(Math.min(safeWidth, 36))}${ANSI.reset}`);
      }
      const entries = colDefs.map((col) => ({
        label: col.header,
        value: row[col.key] ?? '-',
        color: typeof col.color === 'function' ? col.color(row[col.key], row) : '',
      }));
      cards.push(...formatKeyValues(entries, safeWidth));
    });
    return cards;
  }

  const sepWidth = (colDefs.length - 1) * 3;
  const available = Math.max(colDefs.length * 4, safeWidth - sepWidth);

  const widths = colDefs.map((col) => {
    const contentMax = Math.max(
      visibleLength(col.header),
      ...rows.map((r) => visibleLength(String(r[col.key] ?? '-')))
    );
    return Math.max(col.minWidth || 4, contentMax);
  });

  let total = widths.reduce((a, b) => a + b, 0);
  if (total > available) {
    // Encoge proporcionalmente respetando mínimos
    while (total > available) {
      let reduced = false;
      for (let i = 0; i < widths.length && total > available; i += 1) {
        const floor = colDefs[i].minWidth || 4;
        if (widths[i] > floor) {
          widths[i] -= 1;
          total -= 1;
          reduced = true;
        }
      }
      if (!reduced) {
        for (let i = 0; i < widths.length && total > available; i += 1) {
          if (widths[i] > 3) {
            widths[i] -= 1;
            total -= 1;
            reduced = true;
          }
        }
      }
      if (!reduced) break;
    }
  }

  const lines = [];
  const headerLine = colDefs
    .map((col, idx) => `${ANSI.bold}${ANSI.cyan}${padVisible(col.header, widths[idx], col.align || 'left')}${ANSI.reset}`)
    .join(`${ANSI.gray} │ ${ANSI.reset}`);
  lines.push(truncateVisible(headerLine, safeWidth));

  const divider = colDefs.map((_, idx) => '─'.repeat(widths[idx])).join('─┼─');
  lines.push(`${ANSI.gray}${truncateVisible(divider, safeWidth)}${ANSI.reset}`);

  for (const row of rows) {
    const rowLine = colDefs
      .map((col, idx) => {
        const raw = row[col.key] ?? '-';
        const padded = padVisible(String(raw), widths[idx], col.align || 'left');
        const colColor = typeof col.color === 'function' ? col.color(raw, row) : '';
        return colColor ? `${colColor}${padded}${ANSI.reset}` : padded;
      })
      .join(`${ANSI.gray} │ ${ANSI.reset}`);
    lines.push(truncateVisible(rowLine, safeWidth));
  }

  return lines;
}

function variantColor(variant) {
  if (variant === 'primary') return ANSI.green;
  if (variant === 'danger') return ANSI.red;
  if (variant === 'accent') return ANSI.yellow;
  return ANSI.cyan;
}

function renderMenuButton(label, { focused = false, width = 30, variant = 'default', prefix = null }) {
  const safeWidth = Math.max(12, width);
  const inner = Math.max(4, safeWidth - 6);
  const tag = prefix ? `${prefix} ` : '';
  const text = padVisible(`${tag}${label}`, inner);
  if (focused) {
    const color = variantColor(variant);
    return truncateVisible(`${ANSI.bold}${color}${ANSI.reverse} ▶ [${text}] ${ANSI.reset}`, safeWidth);
  }
  const labelColor = variant === 'danger' ? ANSI.red : variant === 'primary' ? ANSI.green : '';
  const reset = labelColor ? ANSI.reset : '';
  return truncateVisible(`   ${ANSI.gray}[${ANSI.reset}${labelColor}${text}${reset}${ANSI.gray}]${ANSI.reset}`, safeWidth);
}

function renderInlineChip(label, { selected = false, focused = false, variant = 'default' }) {
  if (focused) {
    const color = variantColor(variant);
    return `${ANSI.bold}${color}${ANSI.reverse}[▶ ${label}]${ANSI.reset}`;
  }
  if (selected) {
    return `${ANSI.bold}${ANSI.green}[● ${label}]${ANSI.reset}`;
  }
  return `${ANSI.gray}[○ ${label}]${ANSI.reset}`;
}

function wrapChips(chips, maxWidth) {
  const lines = [];
  let current = '';
  for (const chip of chips) {
    const chipLen = visibleLength(chip);
    if (!current) {
      current = truncateVisible(chip, maxWidth);
    } else if (visibleLength(current) + 1 + chipLen <= maxWidth) {
      current += ` ${chip}`;
    } else {
      lines.push(current);
      current = truncateVisible(chip, maxWidth);
    }
  }
  if (current) lines.push(current);
  return lines;
}

function renderBox(title, bodyLines, width, height, { borderColor = ANSI.gray, titleColor = ANSI.cyan, footerNote = '' } = {}) {
  const w = Math.max(12, width);
  const h = Math.max(3, height);
  const innerWidth = w - 4;
  const innerHeight = h - 2;

  const cleanTitle = truncateVisible(title ? ` ${title} ` : '', Math.max(0, w - 4));
  const titleVis = visibleLength(cleanTitle);
  const leftFill = titleVis > 0 ? 1 : 0;
  const rightFill = Math.max(0, w - 2 - leftFill - titleVis);
  const topLine =
    `${borderColor}╭${'─'.repeat(leftFill)}${ANSI.reset}` +
    `${titleColor}${ANSI.bold}${cleanTitle}${ANSI.reset}` +
    `${borderColor}${'─'.repeat(rightFill)}╮${ANSI.reset}`;

  const out = [truncateVisible(topLine, w)];
  for (let i = 0; i < innerHeight; i += 1) {
    const content = i < bodyLines.length ? bodyLines[i] : '';
    const padded = padVisible(content, innerWidth);
    out.push(`${borderColor}│${ANSI.reset} ${padded} ${borderColor}│${ANSI.reset}`);
  }

  const cleanNote = truncateVisible(footerNote ? ` ${footerNote} ` : '', Math.max(0, w - 4));
  const noteVis = visibleLength(cleanNote);
  const bottomLeft = Math.max(0, w - 2 - noteVis - (noteVis > 0 ? 1 : 0));
  const bottomRight = noteVis > 0 ? 1 : 0;
  const bottomLine =
    `${borderColor}╰${'─'.repeat(bottomLeft)}${ANSI.reset}` +
    `${ANSI.gray}${cleanNote}${ANSI.reset}` +
    `${borderColor}${'─'.repeat(bottomRight)}╯${ANSI.reset}`;
  out.push(truncateVisible(bottomLine, w));

  return out;
}

/**
 * Motor TUI persistente sin dependencias externas para cli-temporal.
 */
class TuiApp {
  constructor({
    getHeaderInfo,
    onExit = null,
    stdin = defaultStdin,
    stdout = defaultStdout,
    forceTTY = false,
  }) {
    this.getHeaderInfo = getHeaderInfo;
    this.onExit = onExit;
    this.stdin = stdin;
    this.stdout = stdout;
    this.forceTTY = forceTTY;

    this.menuStack = [];
    this.modo = 'menu'; // 'menu' | 'picker' | 'form' | 'cargando'
    this.focoPanel = 'izquierdo';
    this.mostrandoResultadoCompacto = false;
    this.vistaResultado = null;
    this.banner = { tipo: 'info', texto: 'Usa ↑/↓ para navegar botones y Enter para seleccionar.' };

    this.pickerState = null;
    this.formState = null;
    this.loadingTitle = '';
    this.loadingText = '';

    this.running = false;
    this.stopped = false;
    this._keypressHandler = null;
    this._resizeHandler = null;
    this._sigintHandler = null;
    this._sigtermHandler = null;
  }

  getSize() {
    const rawCols = this.stdout?.columns || 100;
    const rawRows = this.stdout?.rows || 28;
    const cols = Math.max(44, rawCols - 1);
    const rows = Math.max(14, rawRows);
    return { cols, rows, isWide: cols >= 96 };
  }

  start(rootMenu) {
    if (this.running) return;
    this.running = true;
    this.stopped = false;
    this.menuStack = [this._normalizeMenu(rootMenu)];

    const useTTY = this.forceTTY || Boolean(this.stdout?.isTTY);
    if (useTTY) {
      this.stdout.write('\x1b[?1049h\x1b[?25l\x1b[2J\x1b[H');
    }

    readline.emitKeypressEvents(this.stdin);
    if (this.stdin?.isTTY && typeof this.stdin.setRawMode === 'function') {
      this.stdin.setRawMode(true);
    }
    if (typeof this.stdin?.resume === 'function') {
      this.stdin.resume();
    }

    this._keypressHandler = (str, key) => {
      this._handleKeypress(str, key).catch((err) => {
        this.setBanner('error', err.message || 'Error inesperado');
        this.render();
      });
    };
    this._resizeHandler = () => {
      this.render();
    };
    this._sigintHandler = () => {
      this.stop();
      if (this.onExit) {
        this.onExit();
      } else {
        process.exit(0);
      }
    };
    this._sigtermHandler = () => {
      this.stop();
      process.exit(0);
    };

    this.stdin.on('keypress', this._keypressHandler);
    this.stdout.on('resize', this._resizeHandler);
    process.on('SIGINT', this._sigintHandler);
    process.on('SIGTERM', this._sigtermHandler);

    this.render();
  }

  stop() {
    if (this.stopped) return;
    this.stopped = true;
    this.running = false;

    if (this.pickerState) {
      const resolve = this.pickerState.resolve;
      this.pickerState = null;
      resolve(null);
    }
    if (this.formState) {
      const resolve = this.formState.resolve;
      this.formState = null;
      resolve(null);
    }

    if (this._keypressHandler) this.stdin.off('keypress', this._keypressHandler);
    if (this._resizeHandler) this.stdout.off('resize', this._resizeHandler);
    if (this._sigintHandler) process.off('SIGINT', this._sigintHandler);
    if (this._sigtermHandler) process.off('SIGTERM', this._sigtermHandler);

    if (this.stdin?.isTTY && typeof this.stdin.setRawMode === 'function') {
      try {
        this.stdin.setRawMode(false);
      } catch {
        // Ignorar si stdin ya cerró
      }
    }
    if (typeof this.stdin?.pause === 'function') {
      this.stdin.pause();
    }

    const useTTY = this.forceTTY || Boolean(this.stdout?.isTTY);
    if (useTTY) {
      this.stdout.write(`${ANSI.reset}\x1b[?25h\x1b[?1049l`);
    }
  }

  _normalizeMenu(menu) {
    return {
      titulo: menu.titulo || 'Menú',
      botones: menu.botones || [],
      selectedIndex: 0,
      scrollOffset: 0,
    };
  }

  get menuActual() {
    return this.menuStack[this.menuStack.length - 1] || { titulo: 'Travelz', botones: [], selectedIndex: 0, scrollOffset: 0 };
  }

  pushMenu(menu) {
    this.menuStack.push(this._normalizeMenu(menu));
    this.focoPanel = 'izquierdo';
    this.mostrandoResultadoCompacto = false;
    this.render();
  }

  popMenu() {
    if (this.menuStack.length > 1) {
      this.menuStack.pop();
      this.focoPanel = 'izquierdo';
      this.mostrandoResultadoCompacto = false;
      this.render();
      return true;
    }
    return false;
  }

  setBanner(tipo, texto) {
    this.banner = { tipo, texto: sanitizeSingleLine(texto) };
  }

  mostrarCargando(titulo, texto = 'Procesando petición HTTP...') {
    this.modo = 'cargando';
    this.loadingTitle = titulo;
    this.loadingText = texto;
    this.render();
  }

  setVistaResultado({ titulo, renderLines, abrirEnCompacto = true }) {
    this.vistaResultado = {
      titulo,
      renderLines,
      scrollY: 0,
    };
    this.modo = 'menu';
    const { isWide } = this.getSize();
    if (!isWide && abrirEnCompacto) {
      this.mostrandoResultadoCompacto = true;
    }
    this.render();
  }

  limpiarModoMenu() {
    this.modo = 'menu';
    this.render();
  }

  async elegirBoton({ titulo, subtitulo = '', opciones = [], permitirCancelar = true }) {
    const items = opciones.map((op) => ({
      label: op.label,
      hint: op.hint || '',
      variant: op.variant || 'default',
      value: op.value,
      isCancel: false,
    }));
    if (permitirCancelar) {
      items.push({
        label: '← Cancelar',
        hint: 'Volver sin cambios (Esc)',
        variant: 'accent',
        value: null,
        isCancel: true,
      });
    }

    return new Promise((resolve) => {
      this.pickerState = {
        titulo,
        subtitulo,
        items,
        selectedIndex: 0,
        scrollOffset: 0,
        resolve,
      };
      this.modo = 'picker';
      this.render();
    });
  }

  async mostrarFormulario({ titulo, subtitulo = '', campos = [], textoConfirmar = 'Confirmar' }) {
    const valores = {};
    for (const campo of campos) {
      if (campo.type === 'select') {
        const opciones = campo.opciones || [];
        const existe = opciones.find((o) => o.value === campo.defaultValue);
        valores[campo.name] = existe ? existe.value : opciones[0]?.value ?? '';
      } else if (campo.defaultValue !== undefined && campo.defaultValue !== null) {
        valores[campo.name] = String(campo.defaultValue);
      } else {
        valores[campo.name] = '';
      }
    }

    return new Promise((resolve) => {
      this.formState = {
        titulo,
        subtitulo,
        campos,
        valores,
        textoConfirmar,
        focusRow: 0,
        actionButtonIndex: 0, // 0 = Confirmar, 1 = Cancelar
        scrollOffset: 0,
        resolve,
      };
      this.modo = 'form';
      this.render();
    });
  }

  _visibleFormFields() {
    if (!this.formState) return [];
    const { campos, valores } = this.formState;
    return campos.filter((c) => (typeof c.visibleWhen === 'function' ? c.visibleWhen(valores) : true));
  }

  async _handleKeypress(str, key = {}) {
    if (!this.running) return;

    if (key.ctrl && key.name === 'c') {
      this.stop();
      if (this.onExit) {
        this.onExit();
      } else {
        process.exit(0);
      }
      return;
    }

    if (this.modo === 'cargando') {
      return;
    }

    if (this.modo === 'picker') {
      this._handlePickerKey(key);
      return;
    }

    if (this.modo === 'form') {
      this._handleFormKey(str, key);
      return;
    }

    await this._handleMenuKey(str, key);
  }

  _handlePickerKey(key) {
    const state = this.pickerState;
    if (!state) return;
    const len = state.items.length;

    if (key.name === 'escape' || key.name === 'left') {
      this.pickerState = null;
      this.modo = 'menu';
      this.render();
      state.resolve(null);
      return;
    }

    if (key.name === 'up' || key.name === 'k') {
      state.selectedIndex = (state.selectedIndex - 1 + len) % len;
      this.render();
      return;
    }

    if (key.name === 'down' || key.name === 'j') {
      state.selectedIndex = (state.selectedIndex + 1) % len;
      this.render();
      return;
    }

    if (key.name === 'return' || key.name === 'enter' || key.name === 'space') {
      const elegida = state.items[state.selectedIndex];
      this.pickerState = null;
      this.modo = 'menu';
      this.render();
      state.resolve(elegida && !elegida.isCancel ? elegida.value : null);
    }
  }

  _handleFormKey(str, key) {
    const state = this.formState;
    if (!state) return;

    let visibleFields = this._visibleFormFields();
    const totalRows = visibleFields.length + 1; // campos + fila de botones Confirmar/Cancelar
    if (state.focusRow >= totalRows) {
      state.focusRow = Math.max(0, totalRows - 1);
    }

    if (key.name === 'escape') {
      this.formState = null;
      this.modo = 'menu';
      this.render();
      state.resolve(null);
      return;
    }

    if (key.name === 'up') {
      state.focusRow = (state.focusRow - 1 + totalRows) % totalRows;
      this.render();
      return;
    }

    if (key.name === 'down' || key.name === 'tab') {
      state.focusRow = (state.focusRow + 1) % totalRows;
      this.render();
      return;
    }

    const onActionRow = state.focusRow === visibleFields.length;
    if (onActionRow) {
      if (key.name === 'left' || key.name === 'right') {
        state.actionButtonIndex = state.actionButtonIndex === 0 ? 1 : 0;
        this.render();
        return;
      }
      if (key.name === 'return' || key.name === 'enter' || key.name === 'space') {
        if (state.actionButtonIndex === 1) {
          this.formState = null;
          this.modo = 'menu';
          this.render();
          state.resolve(null);
          return;
        }
        const resultado = this._validarYConstruirFormulario(visibleFields, state.valores);
        if (!resultado.ok) {
          this.setBanner('error', resultado.error);
          if (typeof resultado.fieldIndex === 'number') {
            state.focusRow = resultado.fieldIndex;
          }
          this.render();
          return;
        }
        this.formState = null;
        this.modo = 'cargando';
        this.loadingTitle = state.titulo;
        this.loadingText = 'Enviando datos al servidor...';
        this.render();
        state.resolve(resultado.datos);
      }
      return;
    }

    const field = visibleFields[state.focusRow];
    if (!field) return;

    if (field.type === 'select') {
      const opciones = field.opciones || [];
      if (opciones.length > 0 && (key.name === 'left' || key.name === 'right' || key.name === 'space')) {
        const idx = Math.max(0, opciones.findIndex((o) => o.value === state.valores[field.name]));
        const delta = key.name === 'left' ? -1 : 1;
        const nextIdx = (idx + delta + opciones.length) % opciones.length;
        state.valores[field.name] = opciones[nextIdx].value;
        visibleFields = this._visibleFormFields();
        if (state.focusRow > visibleFields.length) {
          state.focusRow = visibleFields.length;
        }
        this.render();
        return;
      }
      if (key.name === 'return' || key.name === 'enter') {
        state.focusRow = Math.min(visibleFields.length, state.focusRow + 1);
        state.actionButtonIndex = 0;
        this.render();
      }
      return;
    }

    // Campos de texto / número / password
    if (key.name === 'backspace') {
      const current = String(state.valores[field.name] ?? '');
      state.valores[field.name] = current.slice(0, -1);
      this.render();
      return;
    }

    if (key.ctrl && key.name === 'u') {
      state.valores[field.name] = '';
      this.render();
      return;
    }

    if (key.name === 'return' || key.name === 'enter') {
      state.focusRow = Math.min(visibleFields.length, state.focusRow + 1);
      state.actionButtonIndex = 0;
      this.render();
      return;
    }

    const ignoredKeys = new Set([
      'up', 'down', 'left', 'right', 'return', 'enter', 'escape', 'tab',
      'backspace', 'delete', 'pageup', 'pagedown', 'home', 'end', 'insert',
    ]);
    if (str && !key.ctrl && !key.meta && !ignoredKeys.has(key.name)) {
      const printable = [...str].filter((ch) => ch.codePointAt(0) >= 32 && ch.codePointAt(0) !== 127).join('');
      if (printable) {
        state.valores[field.name] = `${state.valores[field.name] ?? ''}${printable}`;
        this.render();
      }
    }
  }

  _validarYConstruirFormulario(visibleFields, valores) {
    const datos = {};
    for (let i = 0; i < visibleFields.length; i += 1) {
      const field = visibleFields[i];
      if (field.type === 'select') {
        datos[field.name] = valores[field.name];
        continue;
      }

      const raw = String(valores[field.name] ?? '');
      const clean = field.type === 'password' ? raw : raw.trim();

      if (field.required && clean === '') {
        return {
          ok: false,
          error: `El campo "${field.label}" es obligatorio`,
          fieldIndex: i,
        };
      }

      if (field.type === 'number') {
        if (clean === '') {
          datos[field.name] = null;
        } else {
          const num = Number(clean);
          if (!Number.isFinite(num)) {
            return {
              ok: false,
              error: `"${field.label}" debe ser un número válido`,
              fieldIndex: i,
            };
          }
          datos[field.name] = num;
        }
      } else {
        datos[field.name] = clean;
      }
    }
    return { ok: true, datos };
  }

  async _handleMenuKey(str, key) {
    const { isWide, rows } = this.getSize();
    const bodyInnerHeight = Math.max(4, rows - 8);

    // En modo compacto mostrando resultados, las flechas desplazan el resultado y Enter/Esc regresan al menú
    if (!isWide && this.mostrandoResultadoCompacto && this.vistaResultado) {
      if (key.name === 'up' || key.name === 'k') {
        this._scrollVista(-1, bodyInnerHeight - 2);
        return;
      }
      if (key.name === 'down' || key.name === 'j') {
        this._scrollVista(1, bodyInnerHeight - 2);
        return;
      }
      if (key.name === 'pageup') {
        this._scrollVista(-Math.max(3, bodyInnerHeight - 4), bodyInnerHeight - 2);
        return;
      }
      if (key.name === 'pagedown') {
        this._scrollVista(Math.max(3, bodyInnerHeight - 4), bodyInnerHeight - 2);
        return;
      }
      if (key.name === 'escape' || key.name === 'left' || key.name === 'return' || key.name === 'enter' || key.name === 'backspace') {
        this.mostrandoResultadoCompacto = false;
        this.render();
      }
      return;
    }

    // En pantalla ancha, panel derecho enfocado para scroll
    if (isWide && this.focoPanel === 'derecho' && this.vistaResultado) {
      if (key.name === 'up' || key.name === 'k') {
        this._scrollVista(-1, bodyInnerHeight);
        return;
      }
      if (key.name === 'down' || key.name === 'j') {
        this._scrollVista(1, bodyInnerHeight);
        return;
      }
      if (key.name === 'pageup') {
        this._scrollVista(-Math.max(3, bodyInnerHeight - 2), bodyInnerHeight);
        return;
      }
      if (key.name === 'pagedown') {
        this._scrollVista(Math.max(3, bodyInnerHeight - 2), bodyInnerHeight);
        return;
      }
      if (key.name === 'left' || key.name === 'escape' || key.name === 'tab') {
        this.focoPanel = 'izquierdo';
        this.render();
      }
      return;
    }

    const menu = this.menuActual;
    const len = menu.botones.length;
    if (len === 0) return;

    if (key.name === 'up' || key.name === 'k') {
      menu.selectedIndex = (menu.selectedIndex - 1 + len) % len;
      this.render();
      return;
    }

    if (key.name === 'down' || key.name === 'j') {
      menu.selectedIndex = (menu.selectedIndex + 1) % len;
      this.render();
      return;
    }

    if ((key.name === 'right' || key.name === 'tab') && this.vistaResultado) {
      if (isWide) {
        this.focoPanel = 'derecho';
      } else {
        this.mostrandoResultadoCompacto = true;
      }
      this.render();
      return;
    }

    if (key.name === 'pageup' && this.vistaResultado) {
      this._scrollVista(-Math.max(3, bodyInnerHeight - 2), bodyInnerHeight);
      return;
    }

    if (key.name === 'pagedown' && this.vistaResultado) {
      this._scrollVista(Math.max(3, bodyInnerHeight - 2), bodyInnerHeight);
      return;
    }

    if (key.name === 'escape' || key.name === 'left' || key.name === 'backspace') {
      this.popMenu();
      return;
    }

    if (key.name === 'return' || key.name === 'enter' || key.name === 'space') {
      const btn = menu.botones[menu.selectedIndex];
      if (btn && typeof btn.onSelect === 'function') {
        await btn.onSelect();
      }
    }
  }

  _scrollVista(delta, viewportHeight) {
    if (!this.vistaResultado) return;
    const next = Math.max(0, (this.vistaResultado.scrollY || 0) + delta);
    this.vistaResultado.scrollY = next;
    this.vistaResultado._lastViewport = viewportHeight;
    this.render();
  }

  _renderMenuPaneLines(innerWidth, innerHeight, isWide = true) {
    const menu = this.menuActual;
    const lines = [];
    const headerHint = `${ANSI.gray}Navega ↑/↓ y pulsa Enter${ANSI.reset}`;
    const btnAreaHeight = Math.max(1, innerHeight - 3);

    // Cada botón ocupa 1 línea más 1 línea de hint opcional debajo del botón enfocado
    if (menu.selectedIndex < menu.scrollOffset) {
      menu.scrollOffset = menu.selectedIndex;
    } else if (menu.selectedIndex >= menu.scrollOffset + btnAreaHeight) {
      menu.scrollOffset = menu.selectedIndex - btnAreaHeight + 1;
    }

    const visibleBtns = menu.botones.slice(menu.scrollOffset, menu.scrollOffset + btnAreaHeight);
    visibleBtns.forEach((btn, i) => {
      const realIdx = menu.scrollOffset + i;
      const focused = realIdx === menu.selectedIndex && this.focoPanel === 'izquierdo' && this.modo === 'menu';
      lines.push(
        renderMenuButton(btn.label, {
          focused,
          width: innerWidth,
          variant: btn.variant || 'default',
        })
      );
    });

    while (lines.length < btnAreaHeight) {
      lines.push('');
    }

    const seleccionado = menu.botones[menu.selectedIndex];
    const desc = seleccionado?.hint || headerHint;
    lines.push(`${ANSI.gray}${'─'.repeat(Math.max(4, innerWidth))}${ANSI.reset}`);
    lines.push(`${ANSI.cyan}${truncateVisible(desc, innerWidth)}${ANSI.reset}`);
    if (this.vistaResultado && !isWide) {
      lines.push(`${ANSI.gray}→ Ver último resultado${ANSI.reset}`);
    } else {
      lines.push(headerHint);
    }

    return {
      lines: lines.slice(0, innerHeight),
      footerNote:
        menu.botones.length > btnAreaHeight
          ? `${menu.selectedIndex + 1}/${menu.botones.length}`
          : '',
    };
  }

  _renderPickerPaneLines(innerWidth, innerHeight) {
    const state = this.pickerState;
    const lines = [];
    if (state.subtitulo) {
      lines.push(...wrapText(state.subtitulo, innerWidth).map((l) => `${ANSI.gray}${l}${ANSI.reset}`));
      lines.push('');
    }

    const overhead = lines.length + 2;
    const listHeight = Math.max(1, innerHeight - overhead);

    if (state.selectedIndex < state.scrollOffset) {
      state.scrollOffset = state.selectedIndex;
    } else if (state.selectedIndex >= state.scrollOffset + listHeight) {
      state.scrollOffset = state.selectedIndex - listHeight + 1;
    }

    const slice = state.items.slice(state.scrollOffset, state.scrollOffset + listHeight);
    slice.forEach((item, i) => {
      const realIdx = state.scrollOffset + i;
      const focused = realIdx === state.selectedIndex;
      lines.push(
        renderMenuButton(item.label, {
          focused,
          width: innerWidth,
          variant: item.variant || 'default',
        })
      );
    });

    while (lines.length < innerHeight - 2) {
      lines.push('');
    }
    const current = state.items[state.selectedIndex];
    lines.push(`${ANSI.gray}${'─'.repeat(Math.max(4, innerWidth))}${ANSI.reset}`);
    lines.push(`${ANSI.cyan}${truncateVisible(current?.hint || '↑/↓ Elegir · Enter Confirmar · Esc Cancelar', innerWidth)}${ANSI.reset}`);

    return {
      title: state.titulo,
      lines: lines.slice(0, innerHeight),
      footerNote: state.items.length > listHeight ? `${state.selectedIndex + 1}/${state.items.length}` : 'Enter Elegir',
    };
  }

  _renderFormPaneLines(innerWidth, innerHeight) {
    const state = this.formState;
    const visibleFields = this._visibleFormFields();
    const lines = [];
    const fieldStartLines = [];

    if (state.subtitulo) {
      lines.push(...wrapText(state.subtitulo, innerWidth).map((l) => `${ANSI.gray}${l}${ANSI.reset}`));
      lines.push('');
    }

    visibleFields.forEach((field, idx) => {
      fieldStartLines.push(lines.length);
      const isFocused = state.focusRow === idx;
      const reqTag = field.required ? `${ANSI.red}*${ANSI.reset}` : `${ANSI.gray}(opcional)${ANSI.reset}`;
      const pointer = isFocused ? `${ANSI.cyan}${ANSI.bold}▶ ${ANSI.reset}` : '  ';
      lines.push(`${pointer}${isFocused ? ANSI.bold : ''}${field.label}${ANSI.reset} ${reqTag}`);

      if (field.type === 'select') {
        const selectedVal = state.valores[field.name];
        const chips = (field.opciones || []).map((opt) =>
          renderInlineChip(opt.label, {
            selected: opt.value === selectedVal,
            focused: isFocused && opt.value === selectedVal,
            variant: opt.variant || 'default',
          })
        );
        const wrappedChips = wrapChips(chips, Math.max(12, innerWidth - 4));
        wrappedChips.forEach((cLine) => lines.push(`    ${cLine}`));
        if (isFocused) {
          lines.push(`    ${ANSI.gray}←/→ Cambiar opción · Enter Siguiente campo${ANSI.reset}`);
        }
      } else {
        const raw = String(state.valores[field.name] ?? '');
        const shown = field.type === 'password' ? '•'.repeat(raw.length) : raw;
        const placeholder = !shown && field.placeholder ? field.placeholder : '';
        const boxWidth = Math.max(12, innerWidth - 6);
        const display = isFocused
          ? `${shown}${ANSI.reverse} ${ANSI.reset}`
          : shown || `${ANSI.gray}${placeholder}${ANSI.reset}`;
        const border = isFocused ? ANSI.cyan : ANSI.gray;
        lines.push(`    ${border}[${ANSI.reset}${padVisible(display, boxWidth)}${border}]${ANSI.reset}`);
      }
      lines.push('');
    });

    // Botones finales de acción
    fieldStartLines.push(lines.length);
    const onActions = state.focusRow === visibleFields.length;
    const confirmChip = onActions && state.actionButtonIndex === 0
      ? `${ANSI.bold}${ANSI.green}${ANSI.reverse} [ ✓ ${state.textoConfirmar} ] ${ANSI.reset}`
      : `${ANSI.green}[ ✓ ${state.textoConfirmar} ]${ANSI.reset}`;
    const cancelChip = onActions && state.actionButtonIndex === 1
      ? `${ANSI.bold}${ANSI.red}${ANSI.reverse} [ ✗ Cancelar ] ${ANSI.reset}`
      : `${ANSI.gray}[ ✗ Cancelar ]${ANSI.reset}`;
    lines.push(`  ${confirmChip}   ${cancelChip}`);

    // Ajuste de scroll para mantener el campo enfocado visible
    const activeStart = fieldStartLines[state.focusRow] ?? 0;
    if (activeStart < state.scrollOffset) {
      state.scrollOffset = activeStart;
    } else if (activeStart >= state.scrollOffset + innerHeight - 3) {
      state.scrollOffset = Math.max(0, activeStart - innerHeight + 4);
    }

    const maxScroll = Math.max(0, lines.length - innerHeight);
    state.scrollOffset = Math.min(state.scrollOffset, maxScroll);
    const visible = lines.slice(state.scrollOffset, state.scrollOffset + innerHeight);

    return {
      title: state.titulo,
      lines: visible,
      footerNote: lines.length > innerHeight ? `Esc Cancelar · ${state.scrollOffset + 1}-${Math.min(lines.length, state.scrollOffset + innerHeight)}/${lines.length}` : 'Enter Siguiente/Enviar · Esc Cancelar',
    };
  }

  _renderResultPaneLines(innerWidth, innerHeight, { compactButton = false } = {}) {
    if (!this.vistaResultado) {
      const welcome = [
        `${ANSI.bold}${ANSI.cyan}Travelz · Panel de Trabajo${ANSI.reset}`,
        '',
        ...wrapText(
          'Selecciona una opción del menú con las flechas ↑/↓ y pulsa Enter. Esta área conservará los resultados y tablas adaptadas al tamaño de tu ventana.',
          innerWidth
        ),
        '',
        `${ANSI.bold}Atajos rápidos:${ANSI.reset}`,
        `  ${ANSI.cyan}↑ / ↓${ANSI.reset}       Moverse por botones o campos`,
        `  ${ANSI.cyan}← / →${ANSI.reset}       Cambiar opción / enfocar panel`,
        `  ${ANSI.cyan}Enter${ANSI.reset}       Confirmar selección`,
        `  ${ANSI.cyan}RePág/AvPág${ANSI.reset} Desplazar resultados largos`,
        `  ${ANSI.cyan}Esc${ANSI.reset}         Volver / cancelar`,
      ];
      return {
        title: 'Vista General',
        lines: welcome.slice(0, innerHeight),
        footerNote: '',
      };
    }

    const usableHeight = compactButton ? Math.max(2, innerHeight - 2) : innerHeight;
    const allLines = this.vistaResultado.renderLines(innerWidth);
    const maxScroll = Math.max(0, allLines.length - usableHeight);
    this.vistaResultado.scrollY = Math.min(this.vistaResultado.scrollY || 0, maxScroll);
    const start = this.vistaResultado.scrollY;
    const slice = allLines.slice(start, start + usableHeight);

    if (compactButton) {
      while (slice.length < usableHeight) {
        slice.push('');
      }
      slice.push(`${ANSI.gray}${'─'.repeat(Math.max(4, innerWidth))}${ANSI.reset}`);
      slice.push(renderMenuButton('← Volver al menú', { focused: true, width: innerWidth, variant: 'accent' }));
    }

    const total = allLines.length;
    const end = Math.min(total, start + usableHeight);
    const footerNote = total > usableHeight ? `Líneas ${start + 1}-${end}/${total} (↑/↓ scroll)` : '';

    return {
      title: this.vistaResultado.titulo,
      lines: slice,
      footerNote,
    };
  }

  _renderRightContent(innerWidth, innerHeight, { compactButton = false } = {}) {
    if (this.modo === 'cargando') {
      const lines = [
        '',
        `${ANSI.yellow}${ANSI.bold}◷ ${this.loadingTitle || 'Conectando con la API...'}${ANSI.reset}`,
        '',
        ...wrapText(this.loadingText || 'Esperando respuesta del servidor REST...', innerWidth),
      ];
      return {
        title: 'Cargando',
        lines: lines.slice(0, innerHeight),
        footerNote: 'Por favor espera',
      };
    }
    if (this.modo === 'picker' && this.pickerState) {
      return this._renderPickerPaneLines(innerWidth, innerHeight);
    }
    if (this.modo === 'form' && this.formState) {
      return this._renderFormPaneLines(innerWidth, innerHeight);
    }
    return this._renderResultPaneLines(innerWidth, innerHeight, { compactButton });
  }

  buildFrame(customCols = null, customRows = null) {
    const size = this.getSize();
    const cols = Math.max(44, customCols ?? size.cols);
    const rows = Math.max(14, customRows ?? size.rows);
    const isWide = cols >= 96;

    const info = this.getHeaderInfo();
    const headerInnerWidth = cols - 4;
    const line1Left = `${ANSI.bold}${ANSI.cyan}TRAVELZ${ANSI.reset} ${ANSI.gray}· ${info.subtitulo || 'Cliente Terminal REST'}${ANSI.reset}`;
    const line1Right = `${ANSI.gray}API: ${info.apiUrl || '-'}${ANSI.reset}`;
    const gap1 = Math.max(1, headerInnerWidth - visibleLength(line1Left) - visibleLength(line1Right));
    const headerRow1 =
      visibleLength(line1Left) + 1 + visibleLength(line1Right) <= headerInnerWidth
        ? `${line1Left}${' '.repeat(gap1)}${line1Right}`
        : truncateVisible(`${line1Left} ${line1Right}`, headerInnerWidth);

    const headerRow2 = truncateVisible(
      `${ANSI.gray}Sesión:${ANSI.reset} ${info.sesionTexto || 'Ninguna'}   ${ANSI.gray}|   Viaje:${ANSI.reset} ${info.viajeTexto || 'Ninguno'}`,
      headerInnerWidth
    );

    const headerBox = renderBox('Travelz MVP', [headerRow1, headerRow2], cols, 4, {
      borderColor: ANSI.cyan,
      titleColor: ANSI.cyan,
    });

    // Barra de estado / banner
    let bannerLine = '';
    if (this.banner?.texto) {
      const bColor =
        this.banner.tipo === 'error'
          ? ANSI.red
          : this.banner.tipo === 'ok'
            ? ANSI.green
            : ANSI.cyan;
      const bIcon = this.banner.tipo === 'error' ? '✗' : this.banner.tipo === 'ok' ? '✓' : 'ℹ';
      bannerLine = truncateVisible(` ${bColor}${ANSI.bold}${bIcon} ${this.banner.texto}${ANSI.reset}`, cols);
    }

    const bodyHeight = Math.max(6, rows - 6);
    const bodyInnerHeight = bodyHeight - 2;
    const bodyLines = [];

    if (isWide) {
      const leftWidth = Math.min(44, Math.max(34, Math.floor(cols * 0.38)));
      const rightWidth = cols - leftWidth - 1;
      const leftInnerWidth = leftWidth - 4;
      const rightInnerWidth = rightWidth - 4;

      const leftData = this._renderMenuPaneLines(leftInnerWidth, bodyInnerHeight, isWide);
      const rightData = this._renderRightContent(rightInnerWidth, bodyInnerHeight);

      const leftFocused = this.modo === 'menu' && this.focoPanel === 'izquierdo';
      const rightFocused = this.modo !== 'menu' || this.focoPanel === 'derecho';

      const leftBox = renderBox(this.menuActual.titulo, leftData.lines, leftWidth, bodyHeight, {
        borderColor: leftFocused ? ANSI.cyan : ANSI.gray,
        titleColor: leftFocused ? ANSI.cyan : ANSI.gray,
        footerNote: leftData.footerNote,
      });

      const rightBox = renderBox(rightData.title, rightData.lines, rightWidth, bodyHeight, {
        borderColor: rightFocused ? ANSI.cyan : ANSI.gray,
        titleColor: rightFocused ? ANSI.cyan : ANSI.gray,
        footerNote: rightData.footerNote,
      });

      for (let i = 0; i < bodyHeight; i += 1) {
        bodyLines.push(`${leftBox[i]} ${rightBox[i]}`);
      }
    } else {
      const compactInnerWidth = cols - 4;
      const showCompactWorkspace =
        this.modo !== 'menu' || (this.mostrandoResultadoCompacto && Boolean(this.vistaResultado));

      if (showCompactWorkspace) {
        const content = this._renderRightContent(compactInnerWidth, bodyInnerHeight, {
          compactButton: this.modo === 'menu' && this.mostrandoResultadoCompacto,
        });
        bodyLines.push(
          ...renderBox(content.title, content.lines, cols, bodyHeight, {
            borderColor: ANSI.cyan,
            titleColor: ANSI.cyan,
            footerNote: content.footerNote,
          })
        );
      } else {
        const menuData = this._renderMenuPaneLines(compactInnerWidth, bodyInnerHeight, isWide);
        bodyLines.push(
          ...renderBox(this.menuActual.titulo, menuData.lines, cols, bodyHeight, {
            borderColor: ANSI.cyan,
            titleColor: ANSI.cyan,
            footerNote: menuData.footerNote,
          })
        );
      }
    }

    let helpText = ' ↑/↓ Botones · Enter Elegir · →/RePág/AvPág Desplazar · Esc Volver · Ctrl+C Salir';
    if (this.modo === 'form') {
      helpText = ' ↑/↓ Campos · ←/→ Opciones/Botón · Enter Avanzar/Confirmar · Esc Cancelar';
    } else if (this.modo === 'picker') {
      helpText = ' ↑/↓ Elegir botón · Enter Confirmar · Esc/← Cancelar';
    } else if (!isWide && this.mostrandoResultadoCompacto) {
      helpText = ' ↑/↓/RePág/AvPág Desplazar resultado · Enter o Esc Volver al menú';
    }
    const footerLine = `${ANSI.gray}${truncateVisible(helpText, cols)}${ANSI.reset}`;

    const allLines = [
      ...headerBox,
      padVisible(bannerLine, cols),
      ...bodyLines,
      padVisible(footerLine, cols),
    ].slice(0, rows);

    return {
      lines: allLines,
      frameString: `\x1b[H${allLines.map((l) => `${l}${ANSI.reset}\x1b[K`).join('\n')}\x1b[J`,
    };
  }

  render() {
    if (!this.running || this.stopped) return;
    const { frameString } = this.buildFrame();
    this.stdout.write(frameString);
  }
}

module.exports = {
  ANSI,
  TuiApp,
  stripAnsi,
  visibleLength,
  truncateVisible,
  padVisible,
  wrapText,
  formatKeyValues,
  formatTable,
  renderMenuButton,
};
