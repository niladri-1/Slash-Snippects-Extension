const SVG_NS = 'http://www.w3.org/2000/svg';
const ICONS = Object.freeze({
  folder:
    'M10 4H4c-1.1 0-1.99.9-1.99 2L2 18c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V8c0-1.1-.9-2-2-2h-8l-2-2z',
  chevron: 'M7.41 8.59 12 13.17l4.59-4.58L18 10l-6 6-6-6z',
  chevronRight: 'M10 6 8.59 7.41 13.17 12l-4.58 4.59L10 18l6-6z',
  addCircle:
    'M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm5 11h-4v4h-2v-4H7v-2h4V7h2v4h4v2z',
  upload: 'M9 16h6v-6h4l-7-7-7 7h4zm-4 2h14v2H5z',
  folderAdd:
    'M20 6h-8l-2-2H4c-1.11 0-1.99.89-1.99 2L2 18c0 1.11.89 2 2 2h16c1.11 0 2-.89 2-2V8c0-1.11-.89-2-2-2zm-1 8h-3v3h-2v-3h-3v-2h3V9h2v3h3v2z',
  folderMinus:
    'M20 6h-8l-2-2H4c-1.11 0-1.99.89-1.99 2L2 18c0 1.11.89 2 2 2h16c1.11 0 2-.89 2-2V8c0-1.11-.89-2-2-2zm-1 8h-6v-2h6v2z',
  edit: 'M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04c.39-.39.39-1.02 0-1.41l-2.34-2.34c-.39-.39-1.02-.39-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z',
  sort: 'M3 18h6v-2H3v2zM3 6v2h18V6H3zm0 7h12v-2H3v2z',
  trash: 'M6 19c0 1.1.9 2 2 2h8c1.1 0 2-.9 2-2V7H6v12zM19 4h-3.5l-1-1h-5l-1 1H5v2h14V4z',
  copy: 'M16 1H4c-1.1 0-2 .9-2 2v14h2V3h12V1zm3 4H8c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h11c1.1 0 2-.9 2-2V7c0-1.1-.9-2-2-2zm0 16H8V7h11v14z',
  move: 'M20 6h-8l-2-2H4c-1.1 0-1.99.9-1.99 2L2 18c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V8c0-1.1-.9-2-2-2zm-6 12v-3h-4v-2h4V10l4 4-4 4z',
});

function make(tag, className = '', text = '') {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

function makeIcon(path, className = '') {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('class', `ico ${className}`.trim());
  const shape = document.createElementNS(SVG_NS, 'path');
  shape.setAttribute('d', path);
  svg.appendChild(shape);
  return svg;
}

const lower = (value) => String(value ?? '').toLocaleLowerCase('en-US');

const SIDEBAR = Object.freeze({
  min: 240,
  max: 560,
  fallback: 340,
  step: 16,
  storageKey: 'sidebarWidth',
});
const MAX_HTML_LENGTH = 1_000_000;
const RICH_TAGS = new Set([
  'B',
  'STRONG',
  'I',
  'EM',
  'U',
  'S',
  'STRIKE',
  'DEL',
  'BR',
  'P',
  'DIV',
  'UL',
  'OL',
  'LI',
  'A',
  'SUB',
  'SUP',
]);
const DROPPED_TAGS = new Set([
  'SCRIPT',
  'STYLE',
  'TEMPLATE',
  'IFRAME',
  'OBJECT',
  'EMBED',
  'NOSCRIPT',
  'SVG',
  'MATH',
  'HEAD',
  'TITLE',
  'META',
  'LINK',
]);
const FORMAT_SELECTOR = 'b,strong,i,em,u,s,strike,del,a,ul,ol,sub,sup';
const STATE_COMMANDS = [
  'bold',
  'italic',
  'underline',
  'strikeThrough',
  'insertOrderedList',
  'insertUnorderedList',
  'subscript',
  'superscript',
];

function safeHref(value) {
  try {
    const url = new URL(String(value ?? '').trim());
    return ['http:', 'https:', 'mailto:'].includes(url.protocol) ? url.href : '';
  } catch {
    return '';
  }
}

function appendClean(source, target, depth) {
  for (const node of source.childNodes) {
    if (node.nodeType === Node.TEXT_NODE) {
      target.appendChild(document.createTextNode(node.nodeValue.replace(/[ \t\r\n\f]+/g, ' ')));
      continue;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) continue;
    const tag = node.tagName.toUpperCase();
    if (DROPPED_TAGS.has(tag)) continue;
    if (depth > 40) {
      target.appendChild(document.createTextNode(node.textContent || ''));
      continue;
    }
    if (!RICH_TAGS.has(tag)) {
      appendClean(node, target, depth + 1);
      continue;
    }
    const element = document.createElement(tag.toLowerCase());
    if (tag === 'A') {
      const href = safeHref(node.getAttribute('href'));
      if (!href) {
        appendClean(node, target, depth + 1);
        continue;
      }
      element.setAttribute('href', href);
      element.setAttribute('rel', 'noopener noreferrer');
    }
    appendClean(node, element, depth + 1);
    target.appendChild(element);
  }
}

function sanitizeToElement(html) {
  const holder = document.createElement('div');
  try {
    appendClean(new DOMParser().parseFromString(String(html), 'text/html').body, holder, 0);
  } catch {
    holder.replaceChildren();
  }
  return holder;
}

function nodeToText(root) {
  let out = '';
  const breakLine = () => {
    out = out.replace(/ +$/, '');
    if (out && !out.endsWith('\n')) out += '\n';
  };
  const walk = (node) => {
    for (const child of node.childNodes) {
      if (child.nodeType === Node.TEXT_NODE) {
        out +=
          out === '' || out.endsWith('\n') ? child.nodeValue.replace(/^ +/, '') : child.nodeValue;
        continue;
      }
      if (child.nodeType !== Node.ELEMENT_NODE) continue;
      const tag = child.tagName;
      if (tag === 'BR') {
        out += '\n';
      } else if (tag === 'LI') {
        breakLine();
        const parent = child.parentElement;
        out += parent?.tagName === 'OL' ? `${[...parent.children].indexOf(child) + 1}. ` : '• ';
        walk(child);
        breakLine();
      } else {
        const block = ['DIV', 'P', 'UL', 'OL'].includes(tag);
        if (block) breakLine();
        walk(child);
        if (block) breakLine();
      }
    }
  };
  walk(root);
  return out.replace(/\u00a0/g, ' ').replace(/\n+$/, '');
}

function richValue(html) {
  const holder = sanitizeToElement(html);
  return {
    content: nodeToText(holder),
    html: holder.querySelector(FORMAT_SELECTOR) ? holder.innerHTML : '',
  };
}

function textToFragment(text) {
  const fragment = document.createDocumentFragment();
  String(text ?? '')
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .forEach((line, index) => {
      if (index) fragment.appendChild(document.createElement('br'));
      if (line)
        fragment.appendChild(
          document.createTextNode(line.replace(/^ +| {2,}/g, (run) => run.replace(/ /g, '\u00a0'))),
        );
    });
  return fragment;
}

const snippetSignature = (item) =>
  JSON.stringify([item.shortcut, item.label, item.folder, item.content, item.html || '']);
const displayLabel = (item) => item.label || item.content.replace(/\s+/g, ' ').trim().slice(0, 60);
const orderKey = (list) => list.map((item) => `${item.id}\u0001${item.folder}`).join('\u0002');

function groupSnippets(list) {
  const groups = new Map();
  for (const item of list) {
    if (!groups.has(item.folder)) groups.set(item.folder, []);
    groups.get(item.folder).push(item);
  }
  return groups;
}

function flattenGroups(groups) {
  const names = [...groups.keys()].filter(Boolean);
  if (groups.has('')) names.push('');
  return names.flatMap((name) => groups.get(name));
}

const normalizeOrder = (list) => flattenGroups(groupSnippets(list));

function relocateSnippet(list, id, folder, { anchorId = '', after = false, atStart = false } = {}) {
  const moving = list.find((item) => item.id === id);
  if (!moving) return list;
  const groups = groupSnippets(list.filter((item) => item.id !== id));
  const target = groups.get(folder) ?? [];
  const anchorIndex = anchorId ? target.findIndex((item) => item.id === anchorId) : -1;
  let index = target.length;
  if (anchorIndex >= 0) index = anchorIndex + (after ? 1 : 0);
  else if (atStart) index = 0;
  target.splice(index, 0, { ...moving, folder });
  groups.set(folder, target);
  return flattenGroups(groups);
}

function relocateFolder(list, name, targetName, after) {
  const groups = groupSnippets(list);
  const moving = groups.get(name);
  if (!moving) return list;
  const names = [...groups.keys()].filter((entry) => entry && entry !== name);
  const targetIndex = targetName ? names.indexOf(targetName) : -1;
  names.splice(targetIndex >= 0 ? targetIndex + (after ? 1 : 0) : names.length, 0, name);
  const ordered = names.flatMap((entry) => (entry === name ? moving : groups.get(entry)));
  return groups.has('') ? ordered.concat(groups.get('')) : ordered;
}

class ContextMenu {
  constructor() {
    this.panels = [];
    this.opener = null;
    this.onClose = null;
    this.removers = [];
  }

  open(x, y, items, opener, onClose) {
    this.close();
    this.opener = opener;
    this.onClose = onClose;
    this.openPanel(items, 0, { x, y });
    this.panels[0].el.focus({ preventScroll: true });
    this.listen(
      document,
      'pointerdown',
      (event) => {
        if (!this.panels.some((panel) => panel.el.contains(event.target))) this.close();
      },
      true,
    );
    this.listen(document, 'keydown', (event) => this.handleKey(event), true);
    this.listen(window, 'blur', () => this.close());
    this.listen(window, 'resize', () => this.close());
    this.listen(
      window,
      'scroll',
      (event) => {
        if (!this.panels.some((panel) => panel.el.contains(event.target))) this.close();
      },
      true,
    );
  }

  listen(target, type, handler, options) {
    target.addEventListener(type, handler, options);
    this.removers.push(() => target.removeEventListener(type, handler, options));
  }

  openPanel(items, depth, anchor) {
    this.closeFrom(depth);
    const el = make('div', 'tb-menu');
    el.setAttribute('role', 'menu');
    el.tabIndex = -1;

    for (const item of items) {
      if (item.separator) {
        const separator = make('div', 'tb-menu-sep');
        separator.setAttribute('role', 'separator');
        el.appendChild(separator);
        continue;
      }
      const button = make('button', 'tb-menu-item');
      button.type = 'button';
      button.disabled = Boolean(item.disabled);
      button.setAttribute('role', 'menuitem');
      if (item.icon) button.appendChild(makeIcon(item.icon));
      button.appendChild(make('span', 'tb-menu-label', item.label));
      if (item.children) {
        button.setAttribute('aria-haspopup', 'menu');
        button.appendChild(makeIcon(ICONS.chevronRight, 'tb-menu-chevron'));
      }
      const activate = () => {
        if (item.children) {
          this.openPanel(item.children, depth + 1, { rect: button.getBoundingClientRect() });
          el.querySelectorAll('.is-open').forEach((node) => node.classList.remove('is-open'));
          button.classList.add('is-open');
        } else {
          this.closeFrom(depth + 1);
        }
      };
      button.addEventListener('mouseenter', () => {
        if (!button.disabled) activate();
      });
      button.addEventListener('click', () => {
        if (button.disabled) return;
        if (item.children) {
          activate();
          return;
        }
        this.close();
        item.onSelect?.();
      });
      el.appendChild(button);
    }

    document.body.appendChild(el);
    this.place(el, anchor);
    this.panels[depth] = { el };
  }

  place(el, { x = 0, y = 0, rect = null }) {
    const margin = 8;
    const width = el.offsetWidth;
    const height = el.offsetHeight;
    let left = rect ? rect.right - 4 : x;
    let top = rect ? rect.top - 6 : y;
    if (left + width > window.innerWidth - margin)
      left = rect ? rect.left - width + 4 : window.innerWidth - margin - width;
    if (top + height > window.innerHeight - margin) top = window.innerHeight - margin - height;
    el.style.left = `${Math.max(margin, left)}px`;
    el.style.top = `${Math.max(margin, top)}px`;
  }

  closeFrom(depth) {
    while (this.panels.length > depth) this.panels.pop().el.remove();
    this.panels[depth - 1]?.el
      .querySelectorAll('.is-open')
      .forEach((node) => node.classList.remove('is-open'));
  }

  close() {
    if (!this.panels.length) return;
    this.closeFrom(0);
    this.removers.splice(0).forEach((remove) => remove());
    const { opener, onClose } = this;
    this.opener = null;
    this.onClose = null;
    onClose?.();
    if (opener?.isConnected) opener.focus({ preventScroll: true });
  }

  handleKey(event) {
    const panel = this.panels[this.panels.length - 1];
    if (!panel) return;
    const buttons = [...panel.el.querySelectorAll('.tb-menu-item:not(:disabled)')];
    const index = buttons.indexOf(document.activeElement);
    const focus = (button) => button?.focus({ preventScroll: true });
    const closeSubmenu = () => {
      const parent = this.panels[this.panels.length - 2]?.el.querySelector('.is-open');
      this.closeFrom(this.panels.length - 1);
      focus(parent);
    };

    switch (event.key) {
      case 'ArrowDown':
        event.preventDefault();
        focus(buttons[(index + 1) % buttons.length]);
        break;
      case 'ArrowUp':
        event.preventDefault();
        focus(
          buttons[index < 0 ? buttons.length - 1 : (index - 1 + buttons.length) % buttons.length],
        );
        break;
      case 'Home':
        event.preventDefault();
        focus(buttons[0]);
        break;
      case 'End':
        event.preventDefault();
        focus(buttons[buttons.length - 1]);
        break;
      case 'ArrowRight':
        if (document.activeElement?.getAttribute('aria-haspopup')) {
          event.preventDefault();
          document.activeElement.click();
          focus(
            this.panels[this.panels.length - 1].el.querySelector('.tb-menu-item:not(:disabled)'),
          );
        }
        break;
      case 'ArrowLeft':
        if (this.panels.length > 1) {
          event.preventDefault();
          closeSubmenu();
        }
        break;
      case 'Escape':
        event.preventDefault();
        if (this.panels.length > 1) closeSubmenu();
        else this.close();
        break;
      case 'Tab':
        event.preventDefault();
        this.close();
        break;
      default:
        break;
    }
  }
}

class OptionsApp {
  constructor() {
    this.snippets = [];
    this.state = null;
    this.selectedId = null;
    this.activeFolder = '';
    this.collapsed = new Set();
    this.draftFolders = new Set();
    this.maxImportBytes = 25 * 1024 * 1024;
    this.sidebarWidth = SIDEBAR.fallback;
    this.queue = Promise.resolve();
    this.menu = new ContextMenu();
    this.drag = null;
    this.dropTarget = null;
    this.baseline = '';
    this.notice = '';
    this.revision = 0;
    this.refreshTimer = null;
    this.editBase = '';
    this.port = null;
    this.locking = false;
    this.elements = Object.fromEntries(
      [
        'setupView',
        'unlockView',
        'libraryView',
        'setupForm',
        'unlockForm',
        'snippetForm',
        'setupStatus',
        'unlockStatus',
        'editorStatus',
        'importStatus',
        'snippetList',
        'snippetCount',
        'filter',
        'searchWrap',
        'theme',
        'lock',
        'importFile',
        'replace',
        'newSnippet',
        'newFolder',
        'export',
        'deleteSnippet',
        'editId',
        'shortcut',
        'label',
        'folder',
        'content',
        'folderList',
        'modeLabel',
        'charCount',
        'migrationNotice',
        'newPassphrase',
        'confirmPassphrase',
        'unlockPassphrase',
        'resizer',
        'formatBar',
      ].map((id) => [id, document.getElementById(id)]),
    );
  }

  async init() {
    this.bindEvents();
    try {
      const response = await this.send({ type: 'GET_STATE' });
      this.state = response.state;
      this.applyTheme(this.state.theme);
      this.elements.theme.value = this.state.theme;
      this.renderState();
    } catch (error) {
      this.showGlobalError(error.message);
    }
  }

  async send(message) {
    const response = await chrome.runtime.sendMessage(message);
    if (!response?.ok) {
      const error = new Error(response?.error || 'The request could not be completed.');
      error.code = response?.code;
      throw error;
    }
    return response;
  }

  bindEvents() {
    const e = this.elements;
    e.setupForm.addEventListener('submit', (event) => this.createVault(event));
    e.unlockForm.addEventListener('submit', (event) => this.unlockVault(event));
    e.snippetForm.addEventListener('submit', (event) => {
      event.preventDefault();
      this.run(() => this.persist(false));
    });
    e.lock.addEventListener('click', () => this.run(() => this.lockVault()));
    e.newSnippet.addEventListener('click', () =>
      this.run(async () => {
        if (await this.commitPending()) this.newSnippet();
      }),
    );
    e.newFolder.addEventListener('click', () => this.run(() => this.createFolder()));
    e.deleteSnippet.addEventListener('click', () => this.run(() => this.deleteSelected()));
    e.filter.addEventListener('input', () => this.renderTree());
    e.importFile.addEventListener('change', (event) => this.importFile(event));
    e.export.addEventListener('click', () => this.run(() => this.exportLibrary()));
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') this.run(() => this.saveIfPossible());
    });
    window.addEventListener('pagehide', () => this.run(() => this.saveIfPossible()));
    e.theme.addEventListener('change', (event) => this.changeTheme(event.target.value));
    document.addEventListener('click', (event) => {
      const toggle = event.target.closest('.pw-toggle');
      if (toggle) this.togglePassword(toggle);
    });
    e.snippetList.addEventListener('click', (event) => this.handleTreeClick(event));
    e.snippetList.addEventListener('contextmenu', (event) => this.handleContextMenu(event));
    e.snippetList.addEventListener('dragstart', (event) => this.handleDragStart(event));
    e.snippetList.addEventListener('dragover', (event) => this.handleDragOver(event));
    e.snippetList.addEventListener('dragleave', (event) => {
      if (!e.snippetList.contains(event.relatedTarget)) this.clearDrop();
    });
    e.snippetList.addEventListener('drop', (event) => this.handleDrop(event));
    e.snippetList.addEventListener('dragend', () => this.endDrag());
    e.content.addEventListener('input', () => this.updateCharCount());
    e.content.addEventListener('paste', (event) => this.handlePaste(event));
    e.formatBar.addEventListener('mousedown', (event) => {
      if (event.target.closest('[data-cmd]')) event.preventDefault();
    });
    e.formatBar.addEventListener('click', (event) => {
      const button = event.target.closest('[data-cmd]');
      if (button) this.applyCommand(button.dataset.cmd);
    });
    document.addEventListener('selectionchange', () => this.updateFormatState());
    try {
      document.execCommand('styleWithCSS', false, false);
      document.execCommand('defaultParagraphSeparator', false, 'div');
    } catch {
      // Formatting commands still work with the browser defaults.
    }
    this.initResizer();
    e.shortcut.addEventListener('input', () => {
      const cleaned = e.shortcut.value.replace(/[^a-zA-Z0-9_-]/g, '');
      if (cleaned !== e.shortcut.value) e.shortcut.value = cleaned;
    });
    document.addEventListener('keydown', (event) => {
      if (
        (event.ctrlKey || event.metaKey) &&
        event.key.toLowerCase() === 's' &&
        !e.libraryView.hidden
      ) {
        event.preventDefault();
        e.snippetForm.requestSubmit();
      }
    });
    chrome.storage.onChanged.addListener((changes, areaName) => {
      if (areaName === 'session' && changes.vaultKey && !changes.vaultKey.newValue)
        this.clearUnlockedState();
      if (areaName === 'local' && changes.encryptedVault) this.scheduleRefresh();
    });
    window.addEventListener('focus', () => this.scheduleRefresh());
  }

  togglePassword(toggle, show) {
    const input = toggle.parentElement.querySelector('input');
    if (!input) return;
    const reveal = show ?? input.type === 'password';
    input.type = reveal ? 'text' : 'password';
    const label = reveal ? 'Hide passphrase' : 'Show passphrase';
    toggle.setAttribute('aria-pressed', String(reveal));
    toggle.setAttribute('aria-label', label);
    toggle.title = label;
    if (show === undefined) input.focus();
  }

  hidePasswords() {
    document.querySelectorAll('.pw-toggle').forEach((toggle) => this.togglePassword(toggle, false));
  }

  applyTheme(theme) {
    const selectedTheme = ['system', 'dark', 'light'].includes(theme) ? theme : 'system';
    document.documentElement.dataset.theme = selectedTheme;
    document.body.dataset.theme = selectedTheme;
  }

  async changeTheme(theme) {
    try {
      const response = await this.send({ type: 'SET_THEME', theme });
      this.applyTheme(response.preferences.theme);
    } catch (error) {
      this.setStatus(this.elements.editorStatus, error.message, 'error');
    }
  }

  renderState() {
    const { setupView, unlockView, libraryView, searchWrap, lock, migrationNotice } = this.elements;
    setupView.hidden = Boolean(this.state.initialized);
    unlockView.hidden = !this.state.initialized || Boolean(this.state.unlocked);
    libraryView.hidden = !this.state.unlocked;
    searchWrap.hidden = !this.state.unlocked;
    lock.hidden = !this.state.unlocked;

    if (this.state.legacyCount > 0) {
      migrationNotice.hidden = false;
      migrationNotice.textContent = `${this.state.legacyCount} existing snippet(s) from the previous version will be encrypted and moved into the new vault.`;
    } else {
      migrationNotice.hidden = true;
    }

    if (this.state.unlocked) {
      this.loadLibrary();
      this.connectToBackground();
    } else {
      this.disconnectFromBackground();
    }
  }

  async createVault(event) {
    event.preventDefault();
    const { newPassphrase, confirmPassphrase, setupForm, setupStatus } = this.elements;
    if (newPassphrase.value.length < 12)
      return this.setStatus(setupStatus, 'Use at least 12 characters.', 'error');
    if (newPassphrase.value !== confirmPassphrase.value)
      return this.setStatus(setupStatus, 'The passphrases do not match.', 'error');

    const button = setupForm.querySelector('button[type="submit"]');
    button.disabled = true;
    try {
      await this.send({ type: 'SETUP_VAULT', passphrase: newPassphrase.value });
      newPassphrase.value = '';
      confirmPassphrase.value = '';
      this.hidePasswords();
      this.state = (await this.send({ type: 'GET_STATE' })).state;
      this.renderState();
    } catch (error) {
      this.setStatus(setupStatus, error.message, 'error');
    } finally {
      button.disabled = false;
    }
  }

  async unlockVault(event) {
    event.preventDefault();
    const { unlockPassphrase, unlockForm, unlockStatus, theme } = this.elements;
    const button = unlockForm.querySelector('button[type="submit"]');
    button.disabled = true;
    try {
      await this.send({ type: 'UNLOCK_VAULT', passphrase: unlockPassphrase.value });
      unlockPassphrase.value = '';
      this.hidePasswords();
      this.state = (await this.send({ type: 'GET_STATE' })).state;
      this.applyTheme(this.state.theme);
      theme.value = this.state.theme;
      this.renderState();
    } catch (error) {
      this.setStatus(unlockStatus, error.message, 'error');
    } finally {
      button.disabled = false;
    }
  }

  async loadLibrary() {
    try {
      const response = await this.send({ type: 'GET_SNIPPETS' });
      this.snippets = response.snippets;
      this.revision = response.revision ?? 0;
      const selected = this.snippets.find((item) => item.id === this.selectedId);
      if (selected) this.selectSnippet(selected.id);
      else if (this.snippets.length) this.selectSnippet(this.snippets[0].id);
      else this.newSnippet();
    } catch (error) {
      this.setStatus(this.elements.editorStatus, error.message, 'error');
    }
  }

  async saveLibrary() {
    const response = await this.send({
      type: 'SAVE_SNIPPETS',
      snippets: this.snippets,
      baseRevision: this.revision,
    });
    this.revision = response.result.revision ?? this.revision;
    this.state.snippetCount = response.result.snippetCount;
    this.renderTree();
  }

  async recoverFromFailure(previous, error) {
    if (error?.code === 'conflict') {
      try {
        const response = await this.send({ type: 'GET_SNIPPETS' });
        this.snippets = response.snippets;
        this.revision = response.revision ?? this.revision;
      } catch {
        this.snippets = previous;
      }
    } else {
      this.snippets = previous;
    }
    this.renderTree();
    this.setStatus(
      this.elements.editorStatus,
      error?.message || 'The change could not be saved.',
      'error',
    );
  }

  scheduleRefresh() {
    clearTimeout(this.refreshTimer);
    this.refreshTimer = setTimeout(() => this.run(() => this.refreshFromVault()), 400);
  }

  async refreshFromVault() {
    if (!this.state?.unlocked || this.elements.libraryView.hidden) return;
    try {
      const { state } = await this.send({ type: 'GET_STATE' });
      if (!state.unlocked || state.revision === this.revision) return;
      const response = await this.send({ type: 'GET_SNIPPETS' });
      this.snippets = response.snippets;
      this.revision = response.revision ?? 0;
      const selected = this.snippets.find((item) => item.id === this.selectedId);
      if (this.isDirty()) this.renderTree();
      else if (selected) this.selectSnippet(selected.id);
      else if (this.selectedId) this.newSnippet(this.activeFolder);
      else this.renderTree();
    } catch {
      // A failed background refresh is harmless; the next save re-checks the revision.
    }
  }

  discardEdits() {
    const item = this.snippets.find((entry) => entry.id === this.selectedId);
    if (!item) this.selectedId = null;
    this.fillForm(item || null, this.activeFolder);
  }

  fillForm(item, folder = '') {
    const e = this.elements;
    e.editId.value = item?.id || '';
    e.label.value = item?.label || '';
    e.shortcut.value = item?.shortcut || '';
    e.folder.value = item ? item.folder : folder;
    e.content.replaceChildren(
      ...(item?.html ? sanitizeToElement(item.html).childNodes : [textToFragment(item?.content)]),
    );
    e.modeLabel.textContent = item ? 'Editing snippet' : 'New snippet';
    e.deleteSnippet.hidden = !item;
    this.updateCharCount();
    this.setStatus(e.editorStatus, this.notice, this.notice ? 'success' : '');
    this.notice = '';
    this.baseline = this.formSignature();
    this.editBase = item ? snippetSignature(item) : '';
  }

  collectForm() {
    const e = this.elements;
    return {
      shortcut: e.shortcut.value.trim().replace(/^\/+/, ''),
      label: e.label.value.trim(),
      folder: e.folder.value.trim(),
      ...richValue(e.content.innerHTML),
    };
  }

  formSignature() {
    return JSON.stringify(this.collectForm());
  }

  isDirty() {
    return this.formSignature() !== this.baseline;
  }

  validateForm(form) {
    if (!/^[a-zA-Z0-9_-]{1,60}$/.test(form.shortcut))
      return 'Use English letters, numbers, hyphens, or underscores in a shortcut.';
    if (!form.content.trim()) return 'Expansion text cannot be empty.';
    if (form.html.length > MAX_HTML_LENGTH) return 'The formatted text is too large.';
    return '';
  }

  duplicatesOf(form) {
    const id = this.elements.editId.value;
    const key = lower(form.shortcut);
    return this.snippets.filter((entry) => entry.id !== id && lower(entry.shortcut) === key);
  }

  conflictProblem() {
    const id = this.elements.editId.value;
    if (!id) return '';
    const stored = this.snippets.find((entry) => entry.id === id);
    if (!stored) return 'This snippet was deleted in another window.';
    return snippetSignature(stored) !== this.editBase
      ? 'This snippet was changed in another window.'
      : '';
  }

  problemWith(form) {
    return (
      this.validateForm(form) ||
      (this.duplicatesOf(form).length
        ? `/${form.shortcut} is already used by another snippet.`
        : '') ||
      this.conflictProblem()
    );
  }

  isBlankDraft(form) {
    return (
      !this.elements.editId.value &&
      !form.shortcut &&
      !form.content.trim() &&
      !form.label &&
      !form.folder
    );
  }

  run(task) {
    const next = this.queue.then(task, task);
    this.queue = next.catch(() => {});
    return next;
  }

  async commitPending() {
    if (!this.isDirty()) return true;
    const form = this.collectForm();
    if (this.isBlankDraft(form)) return true;
    const problem = this.problemWith(form);
    const discard = (message) => {
      if (!window.confirm(`${message}\n\nDiscard these changes and continue?`)) return false;
      this.discardEdits();
      return true;
    };
    if (problem) return discard(problem);
    const saved = await this.persist(true);
    return saved || discard('This snippet could not be saved.');
  }

  connectToBackground() {
    if (this.port || !this.state?.unlocked) return;
    const port = chrome.runtime.connect({ name: 'dashboard' });
    this.port = port;
    port.onMessage.addListener((message) => {
      if (message?.type === 'PREPARE_LOCK') this.answerPrepareLock(port, message.id);
    });
    port.onDisconnect.addListener(() => {
      if (this.port === port) this.port = null;
      if (this.state?.unlocked) setTimeout(() => this.connectToBackground(), 1000);
    });
  }

  disconnectFromBackground() {
    const { port } = this;
    this.port = null;
    port?.disconnect();
  }

  async answerPrepareLock(port, id) {
    const reply = (result) => {
      try {
        port.postMessage({ type: 'PREPARE_LOCK_RESULT', id, ...result });
      } catch {
        // The background page is gone; it will not lock without an answer.
      }
    };
    if (this.locking) return reply({ ok: true });
    try {
      reply(await this.run(() => this.prepareForLock()));
    } catch (error) {
      reply({
        ok: false,
        message: error?.message || 'The dashboard could not save its pending changes.',
      });
    }
  }

  async prepareForLock() {
    if (!this.state?.unlocked || this.elements.libraryView.hidden || !this.isDirty())
      return { ok: true };
    const form = this.collectForm();
    if (this.isBlankDraft(form)) return { ok: true };
    const problem = this.problemWith(form);
    if (problem) {
      this.setStatus(this.elements.editorStatus, `Not saved: ${problem}`, 'error');
      return {
        ok: false,
        message: `The vault was not locked. The dashboard has unsaved changes that cannot be saved yet (${problem.replace(/\.$/, '')}). Fix or discard them there, then lock again.`,
      };
    }
    if (await this.persist(true)) {
      this.setStatus(this.elements.editorStatus, this.notice, 'success');
      this.notice = '';
      return { ok: true };
    }
    return {
      ok: false,
      message: 'The vault was not locked because the dashboard could not save your latest changes.',
    };
  }

  async saveIfPossible() {
    if (!this.state?.unlocked || this.elements.libraryView.hidden || !this.isDirty()) return;
    if (this.problemWith(this.collectForm())) return;
    if (await this.persist(true)) {
      this.setStatus(this.elements.editorStatus, this.notice, 'success');
      this.notice = '';
    }
  }

  updateCharCount() {
    const editor = this.elements.content;
    const count = editor.textContent.length;
    editor.classList.toggle('is-empty', count === 0 && !editor.querySelector('li'));
    this.elements.charCount.textContent = `${count.toLocaleString()} character${count === 1 ? '' : 's'}`;
  }

  applyCommand(command) {
    const editor = this.elements.content;
    editor.focus();
    if (command === 'createLink') {
      const collapsed = document.getSelection()?.isCollapsed ?? true;
      const href = safeHref(window.prompt('Link URL', 'https://'));
      if (!href) return;
      editor.focus();
      if (collapsed) {
        const anchor = document.createElement('a');
        anchor.href = href;
        anchor.textContent = href;
        document.execCommand('insertHTML', false, anchor.outerHTML);
      } else {
        document.execCommand('createLink', false, href);
      }
    } else if (command === 'removeFormat') {
      document.execCommand('removeFormat');
      document.execCommand('unlink');
    } else {
      document.execCommand(command);
    }
    this.updateCharCount();
    this.updateFormatState();
  }

  updateFormatState() {
    const selection = document.getSelection();
    if (!selection?.anchorNode || !this.elements.content.contains(selection.anchorNode)) return;
    for (const command of STATE_COMMANDS) {
      const button = this.elements.formatBar.querySelector(`[data-cmd="${command}"]`);
      let active = false;
      try {
        active = document.queryCommandState(command);
      } catch {
        active = false;
      }
      button?.setAttribute('aria-pressed', String(active));
    }
  }

  handlePaste(event) {
    event.preventDefault();
    const html = event.clipboardData?.getData('text/html');
    if (html) document.execCommand('insertHTML', false, sanitizeToElement(html).innerHTML);
    else
      document.execCommand('insertText', false, event.clipboardData?.getData('text/plain') || '');
  }

  initResizer() {
    const { resizer, libraryView } = this.elements;
    const apply = (width, persist = false) => {
      const limit = Math.min(SIDEBAR.max, window.innerWidth * 0.6);
      this.sidebarWidth = Math.round(Math.max(SIDEBAR.min, Math.min(width, limit)));
      libraryView.style.setProperty('--sidebar-w', `${this.sidebarWidth}px`);
      resizer.setAttribute('aria-valuenow', String(this.sidebarWidth));
      if (persist) {
        try {
          localStorage.setItem(SIDEBAR.storageKey, String(this.sidebarWidth));
        } catch {
          // Width simply is not remembered.
        }
      }
    };

    let saved = SIDEBAR.fallback;
    try {
      saved = Number(localStorage.getItem(SIDEBAR.storageKey)) || SIDEBAR.fallback;
    } catch {
      saved = SIDEBAR.fallback;
    }
    apply(saved);

    resizer.addEventListener('pointerdown', (event) => {
      if (event.button !== 0) return;
      event.preventDefault();
      resizer.setPointerCapture(event.pointerId);
      document.body.classList.add('is-resizing');
    });
    resizer.addEventListener('pointermove', (event) => {
      if (resizer.hasPointerCapture(event.pointerId))
        apply(event.clientX - libraryView.getBoundingClientRect().left);
    });
    const finish = (event) => {
      if (!resizer.hasPointerCapture(event.pointerId)) return;
      resizer.releasePointerCapture(event.pointerId);
      document.body.classList.remove('is-resizing');
      apply(this.sidebarWidth, true);
    };
    resizer.addEventListener('pointerup', finish);
    resizer.addEventListener('pointercancel', finish);
    resizer.addEventListener('dblclick', () => apply(SIDEBAR.fallback, true));
    resizer.addEventListener('keydown', (event) => {
      const step = event.shiftKey ? SIDEBAR.step * 3 : SIDEBAR.step;
      const targets = {
        ArrowLeft: this.sidebarWidth - step,
        ArrowRight: this.sidebarWidth + step,
        Home: SIDEBAR.min,
        End: SIDEBAR.max,
      };
      if (!(event.key in targets)) return;
      event.preventDefault();
      apply(targets[event.key], true);
    });
    window.addEventListener('resize', () => apply(this.sidebarWidth), { passive: true });
  }

  selectSnippet(id) {
    const item = this.snippets.find((entry) => entry.id === id);
    if (!item) return;
    this.selectedId = item.id;
    this.activeFolder = item.folder;
    this.fillForm(item);
    this.renderTree();
  }

  newSnippet(folder = this.activeFolder) {
    this.selectedId = null;
    this.activeFolder = folder;
    this.collapsed.delete(folder);
    this.fillForm(null, folder);
    this.renderTree();
    this.elements.label.focus();
  }

  async createFolder() {
    if (!(await this.commitPending())) return;
    const name = (window.prompt('New folder name') ?? '').trim().slice(0, 120);
    if (!name) return;
    if (!this.snippets.some((item) => item.folder === name)) this.draftFolders.add(name);
    this.newSnippet(name);
  }

  async persist(auto) {
    const e = this.elements;
    const form = this.collectForm();
    const problem = this.validateForm(form);
    if (problem) {
      this.setStatus(e.editorStatus, problem, 'error');
      return false;
    }

    const existing = this.snippets.find((entry) => entry.id === e.editId.value);
    const item = {
      id: existing?.id || crypto.randomUUID(),
      shortcut: form.shortcut,
      label: form.label,
      folder: form.folder,
      content: form.content,
      html: form.html,
      disabled: existing?.disabled === true,
      useCount: existing?.useCount || 0,
      lastUsed: existing?.lastUsed || 0,
    };

    const conflict = this.conflictProblem();
    if (
      conflict &&
      (auto ||
        !window.confirm(
          `${conflict}\n\nSave your version anyway? This replaces the other window's version.`,
        ))
    ) {
      if (!auto)
        this.setStatus(
          e.editorStatus,
          'Not saved. Switch snippets to discard your changes, or save again to overwrite.',
          'error',
        );
      return false;
    }

    const duplicates = this.duplicatesOf(form);
    if (
      duplicates.length &&
      (auto || !window.confirm(`/${form.shortcut} already exists. Replace it?`))
    )
      return false;

    const duplicateIds = new Set(duplicates.map((entry) => entry.id));
    const next = this.snippets.filter((entry) => !duplicateIds.has(entry.id));
    const index = next.findIndex((entry) => entry.id === item.id);
    if (index >= 0) next[index] = item;
    else next.push(item);

    const previous = this.snippets;
    this.snippets = next;
    try {
      await this.saveLibrary();
    } catch (error) {
      await this.recoverFromFailure(previous, error);
      return false;
    }

    this.draftFolders.delete(item.folder);
    this.collapsed.delete(item.folder);
    this.selectedId = item.id;
    this.activeFolder = item.folder;
    e.editId.value = item.id;
    e.modeLabel.textContent = 'Editing snippet';
    e.deleteSnippet.hidden = false;
    this.baseline = this.formSignature();
    this.editBase = snippetSignature(item);
    this.renderTree();
    if (auto) this.notice = `Auto-saved /${item.shortcut}.`;
    else this.setStatus(e.editorStatus, 'Saved.', 'success');
    return true;
  }

  async deleteSelected() {
    const item = this.snippets.find((entry) => entry.id === this.selectedId);
    if (!item || !window.confirm(`Permanently delete /${item.shortcut} from the encrypted vault?`))
      return;

    const previous = this.snippets;
    this.snippets = previous.filter((entry) => entry.id !== item.id);
    try {
      await this.saveLibrary();
      this.keepFolderIfEmpty(item.folder);
      this.newSnippet(item.folder);
      this.setStatus(this.elements.editorStatus, 'Snippet deleted.', 'success');
    } catch (error) {
      await this.recoverFromFailure(previous, error);
    }
  }

  handleTreeClick(event) {
    const folderButton = event.target.closest('[data-folder]');
    if (folderButton) {
      const name = folderButton.dataset.folder;
      if (this.collapsed.has(name)) this.collapsed.delete(name);
      else this.collapsed.add(name);
      this.renderTree();
      return;
    }
    const itemButton = event.target.closest('[data-id]');
    if (!itemButton || itemButton.dataset.id === this.selectedId) return;
    this.run(async () => {
      if (await this.commitPending()) this.selectSnippet(itemButton.dataset.id);
    });
  }

  renderTree() {
    const query = lower(this.elements.filter.value).trim();
    const visible = query
      ? this.snippets.filter((item) =>
          lower(`${item.shortcut} ${item.label} ${item.folder} ${item.content}`).includes(query),
        )
      : this.snippets;

    const groups = new Map();
    for (const item of visible) {
      if (!groups.has(item.folder)) groups.set(item.folder, []);
      groups.get(item.folder).push(item);
    }
    if (!query) {
      for (const name of this.draftFolders) if (!groups.has(name)) groups.set(name, []);
    }
    const names = [...groups.keys()].filter(Boolean);
    if (groups.has('')) names.push('');

    const fragment = document.createDocumentFragment();
    for (const name of names) {
      const items = groups.get(name);
      const draft = items.length === 0;
      const expanded = Boolean(query) || !this.collapsed.has(name);
      const allDisabled = !draft && items.every((item) => item.disabled);

      const group = make('div', 'tb-group');
      group.dataset.group = name;
      if (draft) group.dataset.draft = 'true';

      const header = make('button', 'tb-folder');
      header.type = 'button';
      header.dataset.folder = name;
      header.setAttribute('aria-expanded', String(expanded));
      if (allDisabled) header.classList.add('is-disabled');
      if (!query && name && !draft) header.draggable = true;
      header.append(makeIcon(ICONS.folder), make('span', 'tb-folder-name', name || 'Unfiled'));
      if (allDisabled) header.appendChild(make('span', 'tb-folder-tag', 'Disabled'));
      header.appendChild(makeIcon(ICONS.chevron, 'chev'));
      group.appendChild(header);

      if (expanded) {
        for (const item of items) {
          const row = make('button', 'tb-item');
          row.type = 'button';
          row.dataset.id = item.id;
          if (!query) row.draggable = true;
          if (item.disabled) row.classList.add('is-disabled');
          if (item.id === this.selectedId) row.setAttribute('aria-current', 'true');
          row.append(
            make('span', 'tb-item-label', displayLabel(item)),
            make('span', 'tb-pill', `/${item.shortcut}`),
          );
          group.appendChild(row);
        }
        if (draft) group.appendChild(make('div', 'tb-empty-folder', '0 snippets in the folder'));
      }
      fragment.appendChild(group);
    }

    if (!names.length) {
      fragment.appendChild(
        make(
          'p',
          'empty-state',
          this.snippets.length
            ? 'No snippets match your search.'
            : 'Your library is empty. Add a snippet or import a Text Blaze export.',
        ),
      );
    }

    const list = this.elements.snippetList;
    list.replaceChildren(fragment);
    list.querySelector('[aria-current="true"]')?.scrollIntoView({ block: 'nearest' });

    const options = [
      ...new Set(
        this.snippets
          .map((item) => item.folder)
          .filter(Boolean)
          .concat([...this.draftFolders]),
      ),
    ];
    this.elements.folderList.replaceChildren(
      ...options.map((name) => {
        const option = document.createElement('option');
        option.value = name;
        return option;
      }),
    );
    this.elements.snippetCount.textContent = String(this.snippets.length);
  }

  keepFolderIfEmpty(folder) {
    if (folder && !this.snippets.some((item) => item.folder === folder))
      this.draftFolders.add(folder);
  }

  async mutate(transform, { select, notice = '', skipIfUnchanged = false, beforeResync } = {}) {
    if (!(await this.commitPending())) return false;
    const previous = this.snippets;
    const next = transform(previous.map((item) => ({ ...item })));
    if (!next) return false;
    const ordered = normalizeOrder(next);
    if (skipIfUnchanged && orderKey(ordered) === orderKey(previous)) return false;

    this.snippets = ordered;
    try {
      await this.saveLibrary();
    } catch (error) {
      await this.recoverFromFailure(previous, error);
      return false;
    }

    const selectId = typeof select === 'function' ? select() : select;
    beforeResync?.();
    this.notice = notice;
    const target = this.snippets.find((item) => item.id === (selectId || this.selectedId));
    if (target) this.selectSnippet(target.id);
    else if (this.selectedId) this.newSnippet(this.activeFolder);
    else this.renderTree();
    if (this.notice) {
      this.setStatus(this.elements.editorStatus, this.notice, 'success');
      this.notice = '';
    }
    return true;
  }

  handleContextMenu(event) {
    const row = event.target.closest('[data-id]');
    const header = row ? null : event.target.closest('[data-folder]');
    const target = row || header;
    if (!target) return;
    event.preventDefault();
    const items = row
      ? this.buildSnippetMenu(row.dataset.id)
      : this.buildFolderMenu(header.dataset.folder);
    target.classList.add('is-context');
    this.menu.open(event.clientX, event.clientY, items, target, () =>
      target.classList.remove('is-context'),
    );
  }

  folderTargets() {
    const names = [
      ...new Set(
        this.snippets
          .map((item) => item.folder)
          .filter(Boolean)
          .concat([...this.draftFolders]),
      ),
    ];
    return names;
  }

  buildFolderMenu(name) {
    const items = this.snippets.filter((item) => item.folder === name);
    const unfiled = name === '';
    const act = (task) => () => this.run(task);
    const sortItem = (label, key, direction) => ({
      label,
      onSelect: act(() => this.sortFolder(name, key, direction)),
    });
    return [
      {
        label: 'New snippet',
        icon: ICONS.addCircle,
        onSelect: act(async () => {
          if (await this.commitPending()) this.newSnippet(name);
        }),
      },
      {
        label: 'Export folder…',
        icon: ICONS.upload,
        disabled: !items.length,
        onSelect: act(() => this.exportFolder(name)),
      },
      { separator: true },
      {
        label: 'Enable folder',
        icon: ICONS.folderAdd,
        disabled: !items.some((item) => item.disabled),
        onSelect: act(() => this.setFolderDisabled(name, false)),
      },
      {
        label: 'Disable folder',
        icon: ICONS.folderMinus,
        disabled: !items.some((item) => !item.disabled),
        onSelect: act(() => this.setFolderDisabled(name, true)),
      },
      { separator: true },
      {
        label: 'Rename…',
        icon: ICONS.edit,
        disabled: unfiled,
        onSelect: act(() => this.renameFolder(name)),
      },
      {
        label: 'Sort by',
        icon: ICONS.sort,
        disabled: items.length < 2,
        children: [
          sortItem('Label (A–Z)', 'label', 1),
          sortItem('Label (Z–A)', 'label', -1),
          sortItem('Shortcut (A–Z)', 'shortcut', 1),
          sortItem('Shortcut (Z–A)', 'shortcut', -1),
        ],
      },
      { separator: true },
      {
        label: 'Delete folder…',
        icon: ICONS.trash,
        disabled: unfiled,
        onSelect: act(() => this.deleteFolder(name)),
      },
    ];
  }

  buildSnippetMenu(id) {
    const snippet = this.snippets.find((item) => item.id === id);
    if (!snippet) return [];
    const act = (task) => () => this.run(task);
    const destinations = this.folderTargets().concat('');
    return [
      {
        label: 'Duplicate snippet',
        icon: ICONS.copy,
        onSelect: act(() => this.duplicateSnippet(id)),
      },
      {
        label: 'Move to folder',
        icon: ICONS.move,
        children: [
          ...destinations.map((folder) => ({
            label: folder || 'Unfiled',
            disabled: folder === snippet.folder,
            onSelect: act(() => this.moveSnippetToFolder(id, folder)),
          })),
          { separator: true },
          { label: 'New folder…', onSelect: act(() => this.moveSnippetToNewFolder(id)) },
        ],
      },
      { separator: true },
      { label: 'Rename…', icon: ICONS.edit, onSelect: act(() => this.renameSnippet(id)) },
      { separator: true },
      {
        label: 'Delete snippet…',
        icon: ICONS.trash,
        onSelect: act(() => this.deleteSnippetById(id)),
      },
    ];
  }

  async duplicateSnippet(id) {
    let copyId = '';
    await this.mutate(
      (list) => {
        const index = list.findIndex((item) => item.id === id);
        if (index < 0) return null;
        const original = list[index];
        const used = new Set(list.map((item) => lower(item.shortcut)));
        const base = `${original.shortcut.slice(0, 52)}-copy`;
        let candidate = base;
        for (let count = 2; used.has(lower(candidate)); count += 1) candidate = `${base}${count}`;
        copyId = crypto.randomUUID();
        list.splice(index + 1, 0, {
          ...original,
          id: copyId,
          shortcut: candidate,
          label: original.label ? `${original.label} (copy)`.slice(0, 120) : '',
          useCount: 0,
          lastUsed: 0,
        });
        return list;
      },
      { select: () => copyId, notice: 'Snippet duplicated.' },
    );
  }

  async moveSnippetToFolder(id, folder, options = {}) {
    let source = '';
    await this.mutate(
      (list) => {
        const found = list.find((item) => item.id === id);
        if (!found || (found.folder === folder && !options.anchorId && !options.atStart))
          return null;
        source = found.folder;
        return relocateSnippet(list, id, folder, options);
      },
      {
        skipIfUnchanged: true,
        notice: `Moved to ${folder || 'Unfiled'}.`,
        beforeResync: () => {
          if (source !== folder) this.keepFolderIfEmpty(source);
          this.draftFolders.delete(folder);
          this.collapsed.delete(folder);
        },
      },
    );
  }

  async moveSnippetToNewFolder(id) {
    const name = (window.prompt('New folder name') ?? '').trim().slice(0, 120);
    if (name) await this.moveSnippetToFolder(id, name);
  }

  async renameSnippet(id) {
    const snippet = this.snippets.find((item) => item.id === id);
    if (!snippet) return;
    const value = window.prompt('Rename snippet', displayLabel(snippet));
    const label = (value ?? '').trim().slice(0, 120);
    if (!label || label === snippet.label) return;
    await this.mutate(
      (list) => {
        const found = list.find((item) => item.id === id);
        if (!found) return null;
        found.label = label;
        return list;
      },
      { notice: 'Snippet renamed.' },
    );
  }

  async deleteSnippetById(id) {
    const snippet = this.snippets.find((item) => item.id === id);
    if (
      !snippet ||
      !window.confirm(`Permanently delete /${snippet.shortcut} from the encrypted vault?`)
    )
      return;
    await this.mutate((list) => list.filter((item) => item.id !== id), {
      notice: 'Snippet deleted.',
      beforeResync: () => this.keepFolderIfEmpty(snippet.folder),
    });
  }

  async setFolderDisabled(name, disabled) {
    await this.mutate(
      (list) => {
        list.forEach((item) => {
          if (item.folder === name) item.disabled = disabled;
        });
        return list;
      },
      {
        notice: disabled
          ? `Folder "${name || 'Unfiled'}" disabled. Its snippets will not be suggested.`
          : `Folder "${name || 'Unfiled'}" enabled.`,
      },
    );
  }

  async renameFolder(name) {
    const value = window.prompt('Rename folder', name);
    const next = (value ?? '').trim().slice(0, 120);
    if (!next || next === name) return;
    if (
      (this.snippets.some((item) => item.folder === next) || this.draftFolders.has(next)) &&
      !window.confirm(`A folder named "${next}" already exists. Merge into it?`)
    )
      return;

    const rename = () => {
      if (this.draftFolders.delete(name)) this.draftFolders.add(next);
      if (this.collapsed.delete(name)) this.collapsed.add(next);
      if (this.activeFolder === name) this.activeFolder = next;
    };
    if (!this.snippets.some((item) => item.folder === name)) {
      rename();
      this.renderTree();
      return;
    }
    await this.mutate(
      (list) => {
        list.forEach((item) => {
          if (item.folder === name) item.folder = next;
        });
        return list;
      },
      { notice: `Folder renamed to "${next}".`, beforeResync: rename },
    );
  }

  async deleteFolder(name) {
    const count = this.snippets.filter((item) => item.folder === name).length;
    const message = count
      ? `Delete folder "${name}" and its ${count} snippet${count === 1 ? '' : 's'}? This cannot be undone.`
      : `Delete the empty folder "${name}"?`;
    if (!window.confirm(message)) return;
    const cleanup = () => {
      this.draftFolders.delete(name);
      this.collapsed.delete(name);
      if (this.activeFolder === name) this.activeFolder = '';
    };
    if (!count) {
      cleanup();
      this.renderTree();
      return;
    }
    await this.mutate((list) => list.filter((item) => item.folder !== name), {
      notice: `Folder "${name}" deleted.`,
      beforeResync: cleanup,
    });
  }

  async sortFolder(name, key, direction) {
    const sortKey = (item) => (key === 'shortcut' ? item.shortcut : displayLabel(item));
    await this.mutate(
      (list) => {
        const groups = groupSnippets(list);
        groups
          .get(name)
          ?.sort(
            (a, b) =>
              direction *
              sortKey(a).localeCompare(sortKey(b), undefined, {
                numeric: true,
                sensitivity: 'base',
              }),
          );
        return flattenGroups(groups);
      },
      { notice: `Folder "${name || 'Unfiled'}" sorted.` },
    );
  }

  handleDragStart(event) {
    if (this.elements.filter.value.trim()) {
      event.preventDefault();
      return;
    }
    const row = event.target.closest?.('.tb-item');
    const header = row ? null : event.target.closest?.('.tb-folder');
    if (!row && !header) return;
    this.drag = row
      ? { kind: 'snippet', id: row.dataset.id }
      : { kind: 'folder', name: header.dataset.folder };
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('text/plain', 'slash-snippets');
    const marked = row || header.closest('.tb-group');
    requestAnimationFrame(() => marked.classList.add('is-dragging'));
  }

  resolveDrop(event) {
    const group = event.target.closest?.('.tb-group');
    if (!group || !this.drag) return null;
    const folder = group.dataset.group;

    if (this.drag.kind === 'snippet') {
      const row = event.target.closest('.tb-item');
      if (row) {
        if (row.dataset.id === this.drag.id) return null;
        const rect = row.getBoundingClientRect();
        const after = event.clientY > rect.top + rect.height / 2;
        return {
          folder,
          anchorId: row.dataset.id,
          after,
          indicator: row,
          cue: after ? 'drop-after' : 'drop-before',
        };
      }
      const header = group.querySelector('.tb-folder');
      return { folder, atStart: true, indicator: header, cue: 'drop-into' };
    }

    if (folder === this.drag.name) return null;
    if (folder === '' || group.dataset.draft)
      return { folder, targetName: '', after: true, indicator: group, cue: 'drop-after' };
    const rect = group.getBoundingClientRect();
    const after = event.clientY > rect.top + rect.height / 2;
    return {
      folder,
      targetName: folder,
      after,
      indicator: group,
      cue: after ? 'drop-after' : 'drop-before',
    };
  }

  clearDrop() {
    this.elements.snippetList
      .querySelectorAll('.drop-before, .drop-after, .drop-into')
      .forEach((node) => {
        node.classList.remove('drop-before', 'drop-after', 'drop-into');
      });
    this.dropTarget = null;
  }

  handleDragOver(event) {
    if (!this.drag) return;
    const drop = this.resolveDrop(event);
    this.clearDrop();
    if (!drop) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
    drop.indicator.classList.add(drop.cue);
    this.dropTarget = drop;
  }

  handleDrop(event) {
    if (!this.drag) return;
    event.preventDefault();
    const drag = this.drag;
    const drop = this.dropTarget;
    this.endDrag();
    if (!drop) return;

    if (drag.kind === 'snippet') {
      this.run(() =>
        this.moveSnippetToFolder(drag.id, drop.folder, {
          anchorId: drop.anchorId,
          after: drop.after,
          atStart: drop.atStart,
        }),
      );
    } else {
      this.run(() =>
        this.mutate((list) => relocateFolder(list, drag.name, drop.targetName, drop.after), {
          skipIfUnchanged: true,
          notice: `Folder "${drag.name}" moved.`,
        }),
      );
    }
  }

  endDrag() {
    this.clearDrop();
    this.elements.snippetList
      .querySelectorAll('.is-dragging')
      .forEach((node) => node.classList.remove('is-dragging'));
    this.drag = null;
  }

  normalizeImportItem(item, folderName = '', allowHtml = false) {
    if (!item || typeof item !== 'object') return null;
    const shortcut = String(item.shortcut ?? item.trigger ?? item.abbreviation ?? '')
      .trim()
      .replace(/^\/+/, '');
    const content = String(
      item.text ?? item.content ?? item.snippet ?? item.body ?? item.expansion ?? '',
    );
    if (!/^[a-zA-Z0-9_-]{1,60}$/.test(shortcut) || !content.trim()) return null;
    return {
      id: crypto.randomUUID(),
      shortcut,
      label: String(item.name ?? item.label ?? item.title ?? item.description ?? '').trim(),
      folder: String(folderName || item.folder || '').trim(),
      content,
      html: allowHtml && typeof item.html === 'string' ? richValue(item.html).html : '',
      useCount: 0,
      lastUsed: 0,
    };
  }

  extractTextBlaze(data) {
    if (!data || typeof data !== 'object' || !Array.isArray(data.folders)) return null;
    const records = [];
    let skipped = 0;

    for (const folder of data.folders) {
      if (!folder || !Array.isArray(folder.snippets)) continue;
      for (const snippet of folder.snippets) {
        const item = this.normalizeImportItem(snippet, folder.name || '');
        if (item) records.push(item);
        else skipped += 1;
      }
    }

    return { records, skipped };
  }

  extractGenericRecords(data) {
    if (Array.isArray(data)) return { records: data, skipped: 0 };
    if (data && typeof data === 'object') {
      for (const key of ['snippets', 'items', 'data', 'abbreviations']) {
        if (Array.isArray(data[key])) return { records: data[key], skipped: 0 };
      }
    }
    throw new Error(
      'Unsupported JSON format. Expected Text Blaze folders[].snippets[] or a snippets array.',
    );
  }

  parseCsv(input) {
    const rows = [];
    let row = [];
    let field = '';
    let quoted = false;

    for (let index = 0; index < input.length; index += 1) {
      const character = input[index];
      const next = input[index + 1];
      if (character === '"' && quoted && next === '"') {
        field += '"';
        index += 1;
      } else if (character === '"') {
        quoted = !quoted;
      } else if (character === ',' && !quoted) {
        row.push(field);
        field = '';
      } else if ((character === '\n' || character === '\r') && !quoted) {
        if (character === '\r' && next === '\n') index += 1;
        row.push(field);
        rows.push(row);
        row = [];
        field = '';
      } else {
        field += character;
      }
    }

    if (quoted) throw new Error('CSV file contains an unclosed quoted field.');
    if (field.length || row.length) {
      row.push(field);
      rows.push(row);
    }
    if (!rows.length) return [];

    const headers = rows.shift().map((value) => value.trim().toLocaleLowerCase('en-US'));
    return rows
      .filter((values) => values.some(Boolean))
      .map((values) =>
        Object.fromEntries(headers.map((header, index) => [header, values[index] ?? ''])),
      );
  }

  deduplicate(items) {
    const unique = new Map();
    for (const item of items) unique.set(lower(item.shortcut), item);
    return [...unique.values()];
  }

  async importFile(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    const status = this.elements.importStatus;
    if (!(await this.run(() => this.commitPending()))) {
      event.target.value = '';
      return;
    }

    try {
      if (file.size > this.maxImportBytes) throw new Error('The import file exceeds 25 MB.');
      const text = await file.text();
      let parsed;
      let skipped = 0;
      let allowHtml = false;

      if (file.name.toLowerCase().endsWith('.csv')) {
        parsed = this.parseCsv(text);
      } else {
        let data;
        try {
          data = JSON.parse(text);
        } catch {
          throw new Error('The selected file is not valid JSON.');
        }
        allowHtml = data?.format === 'slash-snippets';
        const extracted = this.extractTextBlaze(data) || this.extractGenericRecords(data);
        parsed = extracted.records;
        skipped = extracted.skipped;
      }

      const imported = this.deduplicate(
        parsed
          .map((item) => this.normalizeImportItem(item, item?.folder || '', allowHtml))
          .filter(Boolean),
      );
      if (!imported.length)
        throw new Error(
          'No usable snippets found. Each item needs a shortcut and non-empty text/content.',
        );

      const merged = this.elements.replace.checked
        ? []
        : this.snippets.map((item) => ({ ...item }));
      const byShortcut = new Map(merged.map((item) => [lower(item.shortcut), item]));
      let updated = 0;
      let added = 0;

      for (const item of imported) {
        const existing = byShortcut.get(lower(item.shortcut));
        if (existing) {
          Object.assign(existing, {
            label: item.label,
            folder: item.folder,
            content: item.content,
            html: item.html,
          });
          updated += 1;
        } else {
          merged.push(item);
          byShortcut.set(lower(item.shortcut), item);
          added += 1;
        }
      }

      const previous = this.snippets;
      this.snippets = merged;
      try {
        await this.saveLibrary();
      } catch (error) {
        await this.recoverFromFailure(previous, error);
        throw error;
      }

      if (this.snippets.some((item) => item.id === this.selectedId)) {
        this.selectSnippet(this.selectedId);
      } else if (this.selectedId) {
        if (this.snippets.length) this.selectSnippet(this.snippets[0].id);
        else this.newSnippet('');
      }
      this.setStatus(
        status,
        `Imported ${imported.length} unique snippet(s): ${added} added, ${updated} updated${skipped ? `, ${skipped} skipped` : ''}.`,
        'success',
      );
    } catch (error) {
      this.setStatus(status, error.message || 'Import failed.', 'error');
    } finally {
      event.target.value = '';
    }
  }

  downloadJson(filename, snippets) {
    const blob = new Blob(
      [JSON.stringify({ format: 'slash-snippets', version: 1, snippets }, null, 2)],
      { type: 'application/json' },
    );
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = filename;
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async exportLibrary() {
    if (!(await this.commitPending())) return;
    const status = this.elements.importStatus;
    if (!this.snippets.length)
      return this.setStatus(status, 'There are no snippets to export.', 'error');
    this.downloadJson('slash-snippets-export.json', this.snippets);
    this.setStatus(status, 'Export downloaded. This file is not encrypted.', 'success');
  }

  async exportFolder(name) {
    if (!(await this.commitPending())) return;
    const items = this.snippets.filter((item) => item.folder === name);
    const status = this.elements.importStatus;
    if (!items.length)
      return this.setStatus(status, 'This folder has no snippets to export.', 'error');
    const slug =
      (name || 'unfiled').replace(/[^a-z0-9_-]+/gi, '-').replace(/^-+|-+$/g, '') || 'folder';
    this.downloadJson(`slash-snippets-${slug}.json`, items);
    this.setStatus(
      status,
      `Folder "${name || 'Unfiled'}" exported. This file is not encrypted.`,
      'success',
    );
  }

  async lockVault() {
    if (!(await this.commitPending())) return;
    this.locking = true;
    try {
      await this.send({ type: 'LOCK_VAULT' });
      this.clearUnlockedState();
    } catch (error) {
      this.setStatus(this.elements.editorStatus, error.message, 'error');
    } finally {
      this.locking = false;
    }
  }

  clearUnlockedState() {
    this.snippets = [];
    this.selectedId = null;
    this.activeFolder = '';
    this.draftFolders.clear();
    this.collapsed.clear();
    this.elements.snippetList.replaceChildren();
    this.elements.filter.value = '';
    this.fillForm(null);
    this.elements.unlockForm.reset();
    this.hidePasswords();
    this.state = { ...this.state, unlocked: false, snippetCount: null };
    this.renderState();
  }

  setStatus(element, message, type = '') {
    element.textContent = message;
    element.className = `status ${type}`.trim();
  }

  showGlobalError(message) {
    this.elements.setupView.hidden = false;
    this.elements.unlockView.hidden = true;
    this.elements.libraryView.hidden = true;
    this.setStatus(this.elements.setupStatus, message, 'error');
  }
}

new OptionsApp().init();
