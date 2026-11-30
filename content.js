(() => {
  const GLOBAL_KEY = '__slashSnippetsV2Installed';
  if (window[GLOBAL_KEY]) return;
  window[GLOBAL_KEY] = true;

  const INPUT_TYPES = new Set(['text', 'email', 'search', 'tel', 'url']);
  const QUERY_PATTERN = /(?:^|[\s([{"'“‘])\/([a-zA-Z0-9_-]{0,60})$/;
  const MAX_RESULTS = 8;
  const documentRef = document;
  const view = documentRef.defaultView;
  const emailPositions = new WeakMap();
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
      if (node.nodeType === 3) {
        target.appendChild(
          documentRef.createTextNode(node.nodeValue.replace(/[ \t\r\n\f]+/g, ' ')),
        );
        continue;
      }
      if (node.nodeType !== 1) continue;
      const tag = node.tagName.toUpperCase();
      if (DROPPED_TAGS.has(tag)) continue;
      if (depth > 40) {
        target.appendChild(documentRef.createTextNode(node.textContent || ''));
        continue;
      }
      if (!RICH_TAGS.has(tag)) {
        appendClean(node, target, depth + 1);
        continue;
      }
      const element = documentRef.createElement(tag.toLowerCase());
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

  function sanitizeHtml(html) {
    const holder = documentRef.createElement('div');
    try {
      appendClean(new DOMParser().parseFromString(String(html), 'text/html').body, holder, 0);
    } catch {
      holder.replaceChildren();
    }
    return holder;
  }

  class EditorAdapter {
    static isSupported(element) {
      if (!(element instanceof view.HTMLElement)) return false;
      if (element.matches(':disabled, [readonly], [aria-disabled="true"]')) return false;
      if (element instanceof view.HTMLTextAreaElement) return true;
      if (element instanceof view.HTMLInputElement) {
        return INPUT_TYPES.has(element.type.toLowerCase()) && !element.closest('[type="password"]');
      }
      return element.isContentEditable;
    }

    static isNumberField(element) {
      return (
        element instanceof view.HTMLInputElement &&
        element.type.toLowerCase() === 'number' &&
        !element.matches(':disabled, [readonly], [aria-disabled="true"]')
      );
    }

    static toNumberValue(content) {
      const text = String(content ?? '').trim();
      if (/^[+-]?(\d+(\.\d+)?|\.\d+)(e[+-]?\d+)?$/i.test(text)) return text.replace(/^\+/, '');
      if (/^\d+([ _-]\d+)+$/.test(text)) return text.replace(/[ _-]/g, '');
      return '';
    }

    static insertNumber(element, content) {
      if (!element.isConnected || !this.isNumberField(element)) return false;
      const value = this.toNumberValue(content);
      if (!value) return false;
      element.focus({ preventScroll: true });
      let inserted = false;
      try {
        element.select();
        inserted = documentRef.execCommand('insertText', false, value);
      } catch {
        inserted = false;
      }
      if (!inserted || element.value !== value) {
        const setter = Object.getOwnPropertyDescriptor(
          view.HTMLInputElement.prototype,
          'value',
        )?.set;
        if (setter) setter.call(element, value);
        else element.value = value;
        element.dispatchEvent(
          new view.InputEvent('input', {
            bubbles: true,
            composed: true,
            inputType: 'insertReplacementText',
            data: value,
          }),
        );
      }
      element.dispatchEvent(new view.Event('change', { bubbles: true }));
      return element.value === value;
    }

    static getEditingHost(element) {
      let current = element;
      while (current.parentElement && current.parentElement.isContentEditable) {
        current = current.parentElement;
      }
      return current;
    }

    static getState(element) {
      if (!this.isSupported(element)) return null;

      if (element instanceof view.HTMLInputElement && element.type.toLowerCase() === 'email') {
        const tracked = emailPositions.get(element);
        const caret =
          tracked?.value === element.value && Number.isInteger(tracked.caret)
            ? tracked.caret
            : element.value.length;
        const beforeCaret = element.value.slice(0, caret);
        const match = beforeCaret.match(QUERY_PATTERN);
        if (!match) return null;
        return {
          kind: 'email',
          element,
          start: caret - (match[1].length + 1),
          end: caret,
          query: match[1],
          token: `/${match[1]}`,
        };
      }

      if (element instanceof view.HTMLInputElement || element instanceof view.HTMLTextAreaElement) {
        if (typeof element.selectionStart !== 'number' || typeof element.selectionEnd !== 'number')
          return null;
        if (element.selectionStart !== element.selectionEnd) return null;
        const caret = element.selectionStart;
        const beforeCaret = element.value.slice(0, caret);
        const match = beforeCaret.match(QUERY_PATTERN);
        if (!match) return null;
        const start = caret - (match[1].length + 1);
        return {
          kind: 'input',
          element,
          start,
          end: caret,
          query: match[1],
          token: `/${match[1]}`,
        };
      }

      const host = this.getEditingHost(element);
      const selection = view.getSelection();
      if (!selection || !selection.rangeCount || !selection.isCollapsed) return null;
      const caretRange = selection.getRangeAt(0);
      if (!host.contains(caretRange.startContainer) && caretRange.startContainer !== host)
        return null;

      const beforeRange = documentRef.createRange();
      beforeRange.selectNodeContents(host);
      try {
        beforeRange.setEnd(caretRange.startContainer, caretRange.startOffset);
      } catch {
        return null;
      }

      const end = beforeRange.toString().length;
      const match = this.textWithBreaks(beforeRange.cloneContents()).match(QUERY_PATTERN);
      if (!match) return null;
      const start = end - (match[1].length + 1);
      return {
        kind: 'contenteditable',
        element: host,
        start,
        end,
        query: match[1],
        token: `/${match[1]}`,
      };
    }

    static textWithBreaks(root) {
      const blockTags =
        /^(ADDRESS|ARTICLE|ASIDE|BLOCKQUOTE|DD|DIV|DL|DT|FIELDSET|FIGCAPTION|FIGURE|FOOTER|FORM|H[1-6]|HEADER|HR|LI|MAIN|NAV|OL|P|PRE|SECTION|TABLE|TD|TH|TR|UL)$/;
      let out = '';
      const lineBreak = () => {
        if (out && !out.endsWith('\n')) out += '\n';
      };
      const walk = (node, onEdge) => {
        for (const child of node.childNodes) {
          if (child.nodeType === view.Node.TEXT_NODE) {
            out += child.nodeValue;
          } else if (child.nodeType === view.Node.ELEMENT_NODE) {
            if (child.tagName === 'BR') {
              out += '\n';
              continue;
            }
            const block = blockTags.test(child.tagName);
            const childOnEdge = onEdge && child === node.lastChild;
            if (block) lineBreak();
            walk(child, childOnEdge);
            if (block && !childOnEdge) lineBreak();
          }
        }
      };
      walk(root, true);
      return out;
    }

    static getTextPoint(root, offset, isStart = false) {
      const walker = documentRef.createTreeWalker(root, view.NodeFilter.SHOW_TEXT);
      let remaining = offset;
      let node = walker.nextNode();

      while (node) {
        const length = node.nodeValue?.length || 0;
        if (isStart ? remaining < length : remaining <= length) return { node, offset: remaining };
        remaining -= length;
        node = walker.nextNode();
      }

      if (!root.firstChild) {
        const textNode = documentRef.createTextNode('');
        root.appendChild(textNode);
        return { node: textNode, offset: 0 };
      }

      const last = root.lastChild;
      if (last.nodeType === view.Node.TEXT_NODE)
        return { node: last, offset: last.nodeValue.length };
      return { node: last, offset: last.childNodes?.length || 0, element: true };
    }

    static rememberEmail(element) {
      if (element instanceof view.HTMLInputElement && element.type.toLowerCase() === 'email') {
        const current = emailPositions.get(element);
        if (!current || current.value !== element.value)
          emailPositions.set(element, { value: element.value, caret: null });
      }
    }

    static trackEmailBeforeInput(element) {
      if (!(element instanceof view.HTMLInputElement) || element.type.toLowerCase() !== 'email')
        return;
      const previous = emailPositions.get(element);
      emailPositions.set(element, {
        value: element.value,
        caret: previous?.value === element.value ? previous.caret : null,
      });
    }

    static trackEmailInput(element, event) {
      if (!(element instanceof view.HTMLInputElement) || element.type.toLowerCase() !== 'email')
        return;
      const previous = emailPositions.get(element) || { value: element.value, caret: null };
      const current = element.value;
      const data = typeof event.data === 'string' ? event.data : '';
      let caret = null;

      if (event.inputType?.startsWith('insert') && data) {
        const candidates = [];
        for (let offset = 0; offset <= current.length - data.length; offset += 1) {
          if (current.slice(0, offset) + current.slice(offset + data.length) === previous.value) {
            candidates.push(offset + data.length);
          }
        }
        if (candidates.length) {
          const expected = Number.isInteger(previous.caret) ? previous.caret + data.length : null;
          caret =
            expected === null
              ? this.getDiffCaret(previous.value, current)
              : candidates.reduce((best, candidate) =>
                  Math.abs(candidate - expected) < Math.abs(best - expected) ? candidate : best,
                );
        }
      } else if (event.inputType?.startsWith('delete')) {
        const candidates = [];
        for (let offset = 0; offset < previous.value.length; offset += 1) {
          if (previous.value.slice(0, offset) + previous.value.slice(offset + 1) === current)
            candidates.push(offset);
        }
        if (candidates.length) {
          const expected = Number.isInteger(previous.caret)
            ? Math.max(0, previous.caret - (event.inputType === 'deleteContentBackward' ? 1 : 0))
            : null;
          caret =
            expected === null
              ? candidates[0]
              : candidates.reduce((best, candidate) =>
                  Math.abs(candidate - expected) < Math.abs(best - expected) ? candidate : best,
                );
        }
      }

      if (!Number.isInteger(caret)) caret = this.getDiffCaret(previous.value, current);
      emailPositions.set(element, {
        value: current,
        caret: Math.max(0, Math.min(caret, current.length)),
      });
    }

    static getDiffCaret(previousValue, currentValue) {
      let prefix = 0;
      while (
        prefix < previousValue.length &&
        prefix < currentValue.length &&
        previousValue[prefix] === currentValue[prefix]
      )
        prefix += 1;
      let suffix = 0;
      while (
        suffix < previousValue.length - prefix &&
        suffix < currentValue.length - prefix &&
        previousValue[previousValue.length - 1 - suffix] ===
          currentValue[currentValue.length - 1 - suffix]
      )
        suffix += 1;
      return currentValue.length - suffix;
    }

    static trackEmailPointer(element, event) {
      if (!(element instanceof view.HTMLInputElement) || element.type.toLowerCase() !== 'email')
        return;
      const style = view.getComputedStyle(element);
      const rect = element.getBoundingClientRect();
      const canvas = documentRef.createElement('canvas');
      const context = canvas.getContext('2d');
      if (!context) {
        emailPositions.set(element, { value: element.value, caret: null });
        return;
      }
      context.font = style.font;
      const padding = Number.parseFloat(style.paddingLeft) || 0;
      const available = Math.max(
        0,
        element.clientWidth - padding - (Number.parseFloat(style.paddingRight) || 0),
      );
      const textWidth = context.measureText(element.value).width;
      let x = event.clientX - rect.left - padding + element.scrollLeft;
      if (style.textAlign === 'center') x -= Math.max(0, (available - textWidth) / 2);
      if (style.textAlign === 'right' || style.textAlign === 'end')
        x -= Math.max(0, available - textWidth);
      let caret = 0;
      let distance = Infinity;
      for (let offset = 0; offset <= element.value.length; offset += 1) {
        const nextDistance = Math.abs(
          context.measureText(element.value.slice(0, offset)).width - x,
        );
        if (nextDistance < distance) {
          distance = nextDistance;
          caret = offset;
        }
      }
      emailPositions.set(element, { value: element.value, caret });
    }

    static trackEmailNavigation(element, event) {
      if (!(element instanceof view.HTMLInputElement) || element.type.toLowerCase() !== 'email')
        return;
      const previous = emailPositions.get(element);
      if (!previous || previous.value !== element.value || !Number.isInteger(previous.caret))
        return;
      let caret = previous.caret;
      if (event.key === 'ArrowLeft') caret = Math.max(0, caret - 1);
      else if (event.key === 'ArrowRight') caret = Math.min(element.value.length, caret + 1);
      else if (event.key === 'Home') caret = 0;
      else if (event.key === 'End') caret = element.value.length;
      else if (
        event.key.startsWith('Arrow') ||
        (event.ctrlKey && ['a', 'ArrowLeft', 'ArrowRight'].includes(event.key))
      )
        caret = null;
      else return;
      emailPositions.set(element, { value: element.value, caret });
    }

    static insert(state, content, html = '') {
      if (state.kind === 'email') {
        const element = state.element;
        if (!element.isConnected || element.type.toLowerCase() !== 'email') return false;
        if (element.value.slice(state.start, state.end) !== state.token) return false;
        const nextValue =
          element.value.slice(0, state.start) + content + element.value.slice(state.end);
        element.focus({ preventScroll: true });
        let inserted = false;
        try {
          inserted =
            documentRef.execCommand('selectAll') &&
            documentRef.execCommand('insertText', false, nextValue);
        } catch {
          inserted = false;
        }
        if (!inserted || element.value !== nextValue) {
          const setter = Object.getOwnPropertyDescriptor(
            view.HTMLInputElement.prototype,
            'value',
          )?.set;
          if (setter) setter.call(element, nextValue);
          else element.value = nextValue;
          element.dispatchEvent(
            new view.InputEvent('input', {
              bubbles: true,
              composed: true,
              inputType: 'insertReplacementText',
              data: nextValue,
            }),
          );
        }
        emailPositions.set(element, { value: element.value, caret: element.value.length });
        element.dispatchEvent(new view.Event('change', { bubbles: true }));
        return true;
      }

      if (state.kind === 'input') {
        const element = state.element;
        if (!element.isConnected || !this.isSupported(element)) return false;
        const current = element.value.slice(0, state.end).slice(-state.token.length);
        if (current !== state.token || !state.token.startsWith('/')) return false;

        const nextValue =
          element.value.slice(0, state.start) + content + element.value.slice(state.end);
        const caret = state.start + content.length;
        const prototype =
          element instanceof view.HTMLTextAreaElement
            ? view.HTMLTextAreaElement.prototype
            : view.HTMLInputElement.prototype;
        const setter = Object.getOwnPropertyDescriptor(prototype, 'value')?.set;
        if (setter) setter.call(element, nextValue);
        else element.value = nextValue;

        try {
          element.setSelectionRange(caret, caret);
        } catch {
          return false;
        }
        element.dispatchEvent(
          new view.InputEvent('input', {
            bubbles: true,
            composed: true,
            inputType: 'insertReplacementText',
            data: content,
          }),
        );
        element.dispatchEvent(new view.Event('change', { bubbles: true }));
        element.focus({ preventScroll: true });
        return true;
      }

      const root = state.element;
      if (!root.isConnected || !root.isContentEditable) return false;
      const currentText = root.textContent || '';
      if (currentText.slice(state.start, state.end) !== state.token) return false;

      const startPoint = this.getTextPoint(root, state.start, true);
      const endPoint = this.getTextPoint(root, state.end);
      if (!startPoint?.node || !endPoint?.node) return false;

      const range = documentRef.createRange();
      try {
        range.setStart(startPoint.node, startPoint.offset);
        range.setEnd(endPoint.node, endPoint.offset);
      } catch {
        return false;
      }

      if (html) {
        const holder = sanitizeHtml(html);
        const selection = view.getSelection();
        if (holder.firstChild && selection) {
          selection.removeAllRanges();
          selection.addRange(range);
          let inserted = false;
          try {
            inserted = documentRef.execCommand('insertHTML', false, holder.innerHTML);
          } catch {
            inserted = false;
          }
          if (inserted) return true;
        }
      }

      range.deleteContents();
      const insertedNode = documentRef.createTextNode(content);
      range.insertNode(insertedNode);
      range.setStartAfter(insertedNode);
      range.collapse(true);
      const selection = view.getSelection();
      selection.removeAllRanges();
      selection.addRange(range);

      root.dispatchEvent(
        new view.InputEvent('input', {
          bubbles: true,
          composed: true,
          inputType: 'insertReplacementText',
          data: content,
        }),
      );
      root.focus({ preventScroll: true });
      return true;
    }
  }

  class SuggestionView {
    constructor() {
      this.host = documentRef.createElement('div');
      this.host.setAttribute('aria-hidden', 'false');
      this.host.style.cssText =
        'all:initial!important;position:fixed!important;inset:0 auto auto 0!important;width:0!important;height:0!important;z-index:2147483647!important;pointer-events:none!important;';
      this.shadow = this.host.attachShadow({ mode: 'closed' });
      this.menu = documentRef.createElement('div');
      this.menu.className = 'menu';
      this.menu.setAttribute('role', 'listbox');
      this.shadow.append(this.createStyles(), this.menu);
      this.menu.addEventListener('pointerdown', (event) => {
        if (event.isTrusted) event.preventDefault();
      });
      this.menu.addEventListener('click', (event) => {
        if (!event.isTrusted) return;
        const button = event
          .composedPath()
          .find((node) => node instanceof view.HTMLElement && node.dataset?.index !== undefined);
        if (button) this.onChoose?.(Number(button.dataset.index));
      });
      (documentRef.documentElement || documentRef).appendChild(this.host);
    }

    createStyles() {
      const style = documentRef.createElement('style');
      style.textContent = `
        :host { all: initial; }
        .menu {
          all: initial; display: none; position: fixed; box-sizing: border-box;
          width: min(370px, calc(100vw - 16px)); max-height: min(340px, calc(100vh - 16px));
          overflow: auto; overscroll-behavior: contain; scrollbar-width: none; padding: 6px;
          border: 1px solid var(--border); border-radius: 13px;
          background: var(--surface); color: var(--text);
          box-shadow: 0 14px 38px rgba(0,0,0,.22);
          font: 13px/1.4 system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
          pointer-events: auto; backdrop-filter: blur(12px);
        }
        .menu::-webkit-scrollbar { display: none; }
        .menu[data-theme="light"] { --surface:#fff; --text:#111827; --muted:#667085; --border:#e4e7ec; --hover:#f2f4f7; --accent:#5145cd; --preview:#475467; }
        .menu[data-theme="dark"] { --surface:#171923; --text:#f3f4f6; --muted:#9ca3af; --border:#343746; --hover:#262a38; --accent:#a5a0ff; --preview:#c1c6d0; }
        @media(prefers-color-scheme: dark) {
          .menu[data-theme="system"] { --surface:#171923; --text:#f3f4f6; --muted:#9ca3af; --border:#343746; --hover:#262a38; --accent:#a5a0ff; --preview:#c1c6d0; }
        }
        .item { all:unset; box-sizing:border-box; display:block; width:100%; padding:9px 10px; border-radius:9px; cursor:pointer; color:var(--text); font:inherit; text-align:left; }
        .item:hover,.item[aria-selected="true"] { background:var(--hover); }
        .top { display:flex; align-items:center; gap:8px; min-width:0; }
        .shortcut { flex:0 0 auto; color:var(--accent); font-size:13px; font-weight:750; }
        .label { min-width:0; overflow:hidden; color:var(--text); text-overflow:ellipsis; white-space:nowrap; }
        .folder { margin-left:auto; color:var(--muted); font-size:10px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
        .preview { display:-webkit-box; overflow:hidden; margin-top:4px; color:var(--preview); font-size:11px; line-height:1.4; overflow-wrap:anywhere; -webkit-box-orient:vertical; -webkit-line-clamp:2; }
        .hint,.empty { padding:10px; color:var(--muted); font-size:11px; }
        .footer { display:flex; justify-content:space-between; gap:8px; padding:6px 10px 3px; color:var(--muted); font-size:10px; }
        mark { padding:0; background:transparent; color:var(--accent); font-weight:800; }
      `;
      return style;
    }

    show(results, state, theme, status = '') {
      this.menu.replaceChildren();
      this.menu.dataset.theme = theme || 'system';
      if (state.typing) {
        const typing = documentRef.createElement('div');
        typing.className = 'hint';
        typing.textContent = `Number field · typing /${state.query}`;
        this.menu.appendChild(typing);
      }
      if (status) {
        const message = documentRef.createElement('div');
        message.className = 'empty';
        message.textContent = status;
        this.menu.appendChild(message);
      } else if (!results.length) {
        const message = documentRef.createElement('div');
        message.className = 'empty';
        message.textContent = state.query
          ? 'No matching snippets.'
          : 'No snippets yet. Import or add snippets in Slash Snippets.';
        this.menu.appendChild(message);
      } else {
        results.slice(0, MAX_RESULTS).forEach((result, index) => {
          const button = documentRef.createElement('button');
          button.type = 'button';
          button.className = 'item';
          button.dataset.index = String(index);
          button.setAttribute('role', 'option');
          button.setAttribute('aria-selected', String(index === 0));

          const top = documentRef.createElement('div');
          top.className = 'top';
          const shortcut = documentRef.createElement('strong');
          shortcut.className = 'shortcut';
          shortcut.textContent = `/${result.shortcut}`;
          top.appendChild(shortcut);

          if (result.label) {
            const label = documentRef.createElement('span');
            label.className = 'label';
            label.textContent = result.label;
            top.appendChild(label);
          }
          if (result.folder) {
            const folder = documentRef.createElement('span');
            folder.className = 'folder';
            folder.textContent = result.folder;
            top.appendChild(folder);
          }

          const preview = documentRef.createElement('div');
          preview.className = 'preview';
          preview.textContent = result.preview || '';
          button.append(top, preview);
          this.menu.appendChild(button);
        });

        const footer = documentRef.createElement('div');
        footer.className = 'footer';
        const count = documentRef.createElement('span');
        count.textContent = `${results.length} match${results.length === 1 ? '' : 'es'}`;
        const keys = documentRef.createElement('span');
        keys.textContent = '↑ ↓ Navigate · ↵ Insert · Esc Close';
        footer.append(count, keys);
        this.menu.appendChild(footer);
      }

      this.menu.style.display = 'block';
      this.position(state);
    }

    position(state) {
      const rect =
        state.kind === 'contenteditable'
          ? this.getCaretRect(state.element)
          : state.element.getBoundingClientRect();
      const menuRect = this.menu.getBoundingClientRect();
      const width = Math.min(370, view.innerWidth - 16);
      const left = Math.max(8, Math.min(rect.left, view.innerWidth - width - 8));
      const availableBelow = view.innerHeight - rect.bottom;
      const top =
        availableBelow >= menuRect.height + 10
          ? rect.bottom + 6
          : Math.max(8, rect.top - menuRect.height - 6);
      this.menu.style.left = `${left}px`;
      this.menu.style.top = `${Math.min(top, view.innerHeight - menuRect.height - 8)}px`;
    }

    getCaretRect(root) {
      const selection = view.getSelection();
      if (selection?.rangeCount) {
        const rect = selection.getRangeAt(0).getBoundingClientRect();
        if (rect.width || rect.height) return rect;
      }
      return root.getBoundingClientRect();
    }

    select(index) {
      this.onChoose?.(index);
    }

    setSelection(index) {
      const items = [...this.menu.querySelectorAll('.item')];
      items.forEach((item, itemIndex) =>
        item.setAttribute('aria-selected', String(itemIndex === index)),
      );
      items[index]?.scrollIntoView({ block: 'nearest' });
    }

    hide() {
      this.menu.style.display = 'none';
    }
  }

  class SuggestionController {
    constructor() {
      this.view = new SuggestionView();
      this.active = null;
      this.results = [];
      this.selectedIndex = 0;
      this.requestSequence = 0;
      this.timer = null;
      this.composing = false;
      this.virtual = null;
      this.pending = false;
      this.view.onChoose = (index) => this.choose(index);
      this.bindEvents();
    }

    bindEvents() {
      documentRef.addEventListener(
        'focusin',
        (event) => {
          EditorAdapter.rememberEmail(this.getEditableEventTarget(event));
          if (!this.active) return;
          const target = this.getEditableEventTarget(event) || event.target;
          if (target !== this.active.state.element && !this.active.state.element.contains(target))
            this.close();
        },
        true,
      );
      documentRef.addEventListener(
        'beforeinput',
        (event) => {
          if (event.isTrusted)
            EditorAdapter.trackEmailBeforeInput(this.getEditableEventTarget(event));
        },
        true,
      );
      documentRef.addEventListener(
        'pointerup',
        (event) => {
          if (event.isTrusted)
            EditorAdapter.trackEmailPointer(this.getEditableEventTarget(event), event);
        },
        true,
      );
      documentRef.addEventListener(
        'compositionstart',
        () => {
          this.composing = true;
        },
        true,
      );
      documentRef.addEventListener(
        'compositionend',
        (event) => {
          this.composing = false;
          if (event.isTrusted) this.schedule(this.getEditableEventTarget(event), 0);
        },
        true,
      );
      documentRef.addEventListener(
        'input',
        (event) => {
          if (!event.isTrusted || this.composing) return;
          const target = this.getEditableEventTarget(event);
          EditorAdapter.trackEmailInput(target, event);
          this.schedule(target);
        },
        true,
      );
      documentRef.addEventListener('keydown', (event) => this.onKeyDown(event), true);
      documentRef.addEventListener(
        'focusout',
        (event) => {
          if (this.virtual && this.getEditableEventTarget(event) === this.virtual.element)
            this.close();
        },
        true,
      );
      view.addEventListener('scroll', () => this.reposition(), true);
      view.addEventListener('resize', () => this.reposition(), { passive: true });
    }

    getEditableEventTarget(event) {
      const path = typeof event.composedPath === 'function' ? event.composedPath() : [event.target];
      return (
        path.find((node) => EditorAdapter.isSupported(node) || EditorAdapter.isNumberField(node)) ||
        event.target
      );
    }

    schedule(element, delay = 18) {
      clearTimeout(this.timer);
      const sequence = ++this.requestSequence;
      this.active = null;
      this.results = [];
      this.view.hide();
      this.timer = setTimeout(() => this.search(element, sequence), delay);
    }

    async search(element, sequence) {
      const state = EditorAdapter.getState(element);
      if (!state) return this.close();
      this.active = { state, element };
      this.selectedIndex = 0;

      let response;
      try {
        response = await chrome.runtime.sendMessage({
          type: 'SEARCH_SNIPPETS',
          query: state.query,
        });
      } catch {
        if (sequence === this.requestSequence)
          this.showStatus(state, 'Slash Snippets could not connect. Reload the extension.');
        return;
      }
      if (sequence !== this.requestSequence) return;

      const currentState = EditorAdapter.getState(element);
      if (!currentState || currentState.start !== state.start || currentState.query !== state.query)
        return this.close();

      if (!response?.ok)
        return this.showStatus(state, 'Slash Snippets is unavailable on this page.');
      if (response.locked)
        return this.showStatus(
          state,
          'Unlock Slash Snippets from the extension icon to use your snippets.',
        );

      this.results = Array.isArray(response.results) ? response.results : [];
      this.active = { state, element, theme: response.theme || 'system' };
      this.view.show(this.results, state, this.active.theme);
    }

    showStatus(state, message) {
      this.results = [];
      this.active = { state, element: state.element, theme: 'system' };
      this.view.show([], state, 'system', message);
    }

    onKeyDown(event) {
      if (!event.isTrusted) return;
      const keyboardTarget = this.getEditableEventTarget(event);
      EditorAdapter.trackEmailNavigation(keyboardTarget, event);
      if (this.handleVirtualKey(event)) return;
      if (this.active && ['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) {
        this.close();
        return;
      }
      if (!this.active) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        this.close();
        return;
      }
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        if (!this.results.length) return;
        event.preventDefault();
        const direction = event.key === 'ArrowDown' ? 1 : -1;
        this.selectedIndex =
          (this.selectedIndex + direction + this.results.length) % this.results.length;
        this.view.setSelection(this.selectedIndex);
        return;
      }
      if ((event.key === 'Enter' || event.key === 'Tab') && this.results.length) {
        event.preventDefault();
        this.choose(this.selectedIndex);
      }
    }

    handleVirtualKey(event) {
      if (event.isComposing) return false;
      const element = this.getEditableEventTarget(event);
      const modified = event.ctrlKey || event.metaKey || event.altKey;

      if (event.key === '/' && !modified && EditorAdapter.isNumberField(element)) {
        event.preventDefault();
        this.virtual = { element, query: '' };
        this.refreshVirtual();
        return true;
      }
      if (!this.virtual) return false;
      if (element !== this.virtual.element || modified) {
        this.close();
        return false;
      }

      const { key } = event;
      if (['Shift', 'CapsLock', 'Control', 'Alt', 'Meta', 'AltGraph'].includes(key)) return true;
      if (key.length === 1 && /[a-zA-Z0-9_-]/.test(key)) {
        event.preventDefault();
        if (this.virtual.query.length < 60) {
          this.virtual.query += key;
          this.refreshVirtual();
        }
        return true;
      }
      if (key === 'Backspace') {
        event.preventDefault();
        if (!this.virtual.query) {
          this.close();
        } else {
          this.virtual.query = this.virtual.query.slice(0, -1);
          this.refreshVirtual();
        }
        return true;
      }
      if (key === 'Enter' || key === 'Tab') {
        if (this.pending) {
          event.preventDefault();
          return true;
        }
        if (!this.results.length) this.close();
        return false;
      }
      if (
        ['Escape', 'ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(key)
      )
        return false;
      this.close();
      return false;
    }

    async refreshVirtual() {
      const { element, query } = this.virtual;
      clearTimeout(this.timer);
      const sequence = ++this.requestSequence;
      const state = {
        kind: 'number',
        typing: true,
        element,
        start: 0,
        end: 0,
        query,
        token: `/${query}`,
      };
      const theme = this.active?.theme || 'system';
      this.results = [];
      this.selectedIndex = 0;
      this.pending = true;
      this.active = { state, element, theme };

      let response;
      try {
        response = await chrome.runtime.sendMessage({ type: 'SEARCH_SNIPPETS', query });
      } catch {
        if (sequence === this.requestSequence && this.virtual) {
          this.pending = false;
          this.showStatus(state, 'Slash Snippets could not connect. Reload the extension.');
        }
        return;
      }
      if (sequence !== this.requestSequence || !this.virtual) return;
      this.pending = false;

      if (!response?.ok)
        return this.showStatus(state, 'Slash Snippets is unavailable on this page.');
      if (response.locked)
        return this.showStatus(
          state,
          'Unlock Slash Snippets from the extension icon to use your snippets.',
        );

      this.results = Array.isArray(response.results) ? response.results : [];
      this.active = { state, element, theme: response.theme || 'system' };
      this.view.show(this.results, state, this.active.theme);
    }

    async chooseVirtual(index) {
      const entry = this.results[index];
      const { virtual, active } = this;
      if (!entry || !virtual || !active) return;
      const { element } = virtual;
      if (!this.isFocused(active.state)) {
        this.close();
        return;
      }

      this.close();
      let response;
      try {
        response = await chrome.runtime.sendMessage({ type: 'GET_SNIPPET_CONTENT', id: entry.id });
      } catch {
        return;
      }
      if (!response?.ok || typeof response.content !== 'string') return;
      if (!this.isFocused({ element })) return;
      if (!EditorAdapter.insertNumber(element, response.content)) {
        this.notice(
          element,
          'This snippet is not a plain number, so it cannot be inserted into a number field.',
        );
      }
    }

    notice(element, message) {
      const state = {
        kind: 'number',
        typing: false,
        element,
        start: 0,
        end: 0,
        query: '',
        token: '/',
      };
      this.showStatus(state, message);
      clearTimeout(this.timer);
      this.timer = setTimeout(() => this.close(), 3500);
    }

    async choose(index) {
      if (this.virtual) return this.chooseVirtual(index);
      const entry = this.results[index];
      const active = this.active;
      if (!entry || !active) return;

      if (!this.isFocused(active.state)) {
        this.close();
        return;
      }
      const currentState = EditorAdapter.getState(active.element);
      if (
        !currentState ||
        currentState.start !== active.state.start ||
        currentState.token !== active.state.token
      ) {
        this.close();
        return;
      }

      this.close();
      let response;
      try {
        response = await chrome.runtime.sendMessage({ type: 'GET_SNIPPET_CONTENT', id: entry.id });
      } catch {
        return;
      }
      if (!response?.ok || typeof response.content !== 'string') return;

      if (!this.isFocused(active.state)) return;
      const latestState = EditorAdapter.getState(active.element);
      if (
        !latestState ||
        latestState.start !== active.state.start ||
        latestState.token !== active.state.token
      )
        return;
      EditorAdapter.insert(
        latestState,
        response.content,
        typeof response.html === 'string' ? response.html : '',
      );
    }

    isFocused(state) {
      const root = state.element.getRootNode();
      const focused = root.activeElement || documentRef.activeElement;
      return focused === state.element || state.element.contains(focused);
    }

    reposition() {
      if (this.active && this.view.menu.style.display !== 'none')
        this.view.position(this.active.state);
    }

    close() {
      clearTimeout(this.timer);
      this.requestSequence += 1;
      this.active = null;
      this.virtual = null;
      this.pending = false;
      this.results = [];
      this.selectedIndex = 0;
      this.view.hide();
    }
  }

  new SuggestionController();
})();
