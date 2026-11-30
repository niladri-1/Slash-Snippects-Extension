const APP = Object.freeze({
  maxResults: 8,
  maxQueryLength: 60,
  maxSnippetCount: 10000,
  maxSnippetLength: 500000,
  maxSnippetHtmlLength: 1_000_000,
  maxVaultBytes: 6_500_000,
  kdfIterations: 600000,
  vaultVersion: 1,
  localVaultKey: 'encryptedVault',
  sessionKey: 'vaultKey',
  preferencesKey: 'preferences',
});

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

function toBase64(bytes) {
  let binary = '';
  for (let index = 0; index < bytes.length; index += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(index, index + 0x8000));
  }
  return btoa(binary);
}

function fromBase64(value) {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes;
}

function normalize(value) {
  return String(value ?? '')
    .normalize('NFKC')
    .toLocaleLowerCase('en-US')
    .trim();
}

function subsequenceScore(haystack, query) {
  let cursor = 0;
  let run = 0;
  let longestRun = 0;

  for (const character of query) {
    const foundAt = haystack.indexOf(character, cursor);
    if (foundAt < 0) return null;
    run = foundAt === cursor ? run + 1 : 1;
    longestRun = Math.max(longestRun, run);
    cursor = foundAt + 1;
  }

  return 10 - Math.min(longestRun, 8);
}

const searchCache = new WeakMap();

function getSearchFields(snippet) {
  let fields = searchCache.get(snippet);
  if (!fields) {
    const shortcut = normalize(snippet.shortcut);
    const label = normalize(snippet.label);
    const folder = normalize(snippet.folder);
    fields = {
      shortcut,
      label,
      folder,
      labelWords: `${label} ${folder}`.split(/[\s_-]+/).filter(Boolean),
      content: null,
    };
    searchCache.set(snippet, fields);
  }
  return fields;
}

function getSuggestionScore(snippet, query) {
  if (!query) return 0;

  const fields = getSearchFields(snippet);
  const { shortcut, label, folder, labelWords } = fields;

  if (shortcut === query) return 0;
  if (shortcut.startsWith(query)) return 1;
  if (label === query) return 2;
  if (label.startsWith(query)) return 3;
  if (labelWords.some((word) => word.startsWith(query))) return 4;
  if (shortcut.includes(query)) return 5;
  if (label.includes(query)) return 6;
  if (folder.includes(query)) return 7;
  if (query.length >= 2) {
    fields.content ??= normalize(snippet.content);
    if (fields.content.includes(query)) return 8;
  }

  if (query.length >= 2) {
    const fuzzyScores = [
      subsequenceScore(shortcut, query),
      subsequenceScore(label, query),
      subsequenceScore(folder, query),
    ].filter(Number.isFinite);
    if (fuzzyScores.length) return 9 + Math.min(...fuzzyScores);
  }

  return null;
}

class VaultService {
  constructor() {
    this.snippetCache = null;
    this.writeQueue = Promise.resolve();
    this.usageTimer = null;
    this.usageDirty = false;
    this.epoch = 0;
    this.ready = this.initialize();
  }

  enqueue(task) {
    const run = this.writeQueue.then(task, task);
    this.writeQueue = run.catch(() => {});
    return run;
  }

  async initialize() {
    if (!chrome.storage.local.setAccessLevel || !chrome.storage.session.setAccessLevel) {
      throw new Error(
        'Chrome storage access controls are required. Update Chrome to a supported version.',
      );
    }

    await Promise.all([
      chrome.storage.local.setAccessLevel({ accessLevel: 'TRUSTED_CONTEXTS' }),
      chrome.storage.session.setAccessLevel({ accessLevel: 'TRUSTED_CONTEXTS' }),
    ]);
  }

  async getStoredData() {
    return chrome.storage.local.get([APP.localVaultKey, 'snippets', APP.preferencesKey]);
  }

  async getSessionKey() {
    const session = await chrome.storage.session.get(APP.sessionKey);
    return session[APP.sessionKey] ? fromBase64(session[APP.sessionKey]) : null;
  }

  async deriveKey(passphrase, salt, iterations = APP.kdfIterations) {
    const material = await crypto.subtle.importKey(
      'raw',
      textEncoder.encode(passphrase),
      'PBKDF2',
      false,
      ['deriveBits'],
    );

    const bits = await crypto.subtle.deriveBits(
      {
        name: 'PBKDF2',
        salt,
        iterations,
        hash: 'SHA-256',
      },
      material,
      256,
    );

    return new Uint8Array(bits);
  }

  async encryptVault(snippets, keyBytes, salt, iterations = APP.kdfIterations, revision = 0) {
    const serialized = JSON.stringify({ schema: APP.vaultVersion, snippets });
    const plainBytes = textEncoder.encode(serialized);
    if (plainBytes.byteLength > APP.maxVaultBytes) {
      throw new Error(
        'The encrypted library is too large for Chrome local storage. Export fewer or smaller snippets.',
      );
    }

    const iv = crypto.getRandomValues(new Uint8Array(12));
    const key = await crypto.subtle.importKey('raw', keyBytes, { name: 'AES-GCM' }, false, [
      'encrypt',
    ]);
    const ciphertext = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, plainBytes);

    return {
      version: APP.vaultVersion,
      algorithm: 'AES-256-GCM',
      kdf: 'PBKDF2-SHA-256',
      iterations,
      salt: toBase64(salt),
      iv: toBase64(iv),
      ciphertext: toBase64(new Uint8Array(ciphertext)),
      revision,
    };
  }

  async decryptVault(vault, keyBytes) {
    if (!vault || vault.version !== APP.vaultVersion || vault.algorithm !== 'AES-256-GCM') {
      throw new Error('The encrypted vault format is not supported.');
    }

    const key = await crypto.subtle.importKey('raw', keyBytes, { name: 'AES-GCM' }, false, [
      'decrypt',
    ]);
    const plaintext = await crypto.subtle.decrypt(
      {
        name: 'AES-GCM',
        iv: fromBase64(vault.iv),
      },
      key,
      fromBase64(vault.ciphertext),
    );
    const decoded = JSON.parse(textDecoder.decode(plaintext));

    if (decoded?.schema !== APP.vaultVersion || !Array.isArray(decoded.snippets)) {
      throw new Error('The vault data is invalid or corrupted.');
    }

    return decoded.snippets;
  }

  normalizeSnippets(input) {
    if (!Array.isArray(input) || input.length > APP.maxSnippetCount) {
      throw new Error(`The library must contain no more than ${APP.maxSnippetCount} snippets.`);
    }

    const unique = new Map();
    for (const raw of input) {
      if (!raw || typeof raw !== 'object') continue;
      const shortcut = String(raw.shortcut ?? '')
        .trim()
        .replace(/^\/+/, '');
      const content = String(raw.content ?? '');
      if (!/^[a-zA-Z0-9_-]{1,60}$/.test(shortcut) || !content.trim()) continue;
      if (content.length > APP.maxSnippetLength) {
        throw new Error(`Snippet /${shortcut} is too large.`);
      }

      const key = shortcut.toLocaleLowerCase('en-US');
      const previous = unique.get(key);
      unique.set(key, {
        id: typeof raw.id === 'string' && raw.id.length <= 80 ? raw.id : crypto.randomUUID(),
        shortcut,
        label: String(raw.label ?? '').slice(0, 120),
        folder: String(raw.folder ?? '').slice(0, 120),
        content,
        html:
          typeof raw.html === 'string' && raw.html.length <= APP.maxSnippetHtmlLength
            ? raw.html
            : '',
        disabled: raw.disabled === true,
        useCount: Math.max(0, Math.min(Number(raw.useCount) || previous?.useCount || 0, 1_000_000)),
        lastUsed: Math.max(0, Number(raw.lastUsed) || previous?.lastUsed || 0),
      });
    }

    return [...unique.values()];
  }

  async getState() {
    await this.ready;
    const data = await this.getStoredData();
    const sessionKey = await this.getSessionKey();
    let count = null;
    const revision = Number(data[APP.localVaultKey]?.revision) || 0;

    if (sessionKey && data[APP.localVaultKey]) {
      try {
        count = (await this.getSnippets()).length;
      } catch {
        await this.lock();
      }
    }

    const preferences = data[APP.preferencesKey] || {};
    return {
      initialized: Boolean(data[APP.localVaultKey]),
      unlocked: Boolean(sessionKey && count !== null),
      snippetCount: count,
      revision,
      legacyCount: Array.isArray(data.snippets) ? data.snippets.length : 0,
      theme: ['system', 'dark', 'light'].includes(preferences.theme) ? preferences.theme : 'system',
    };
  }

  migrateLegacy(legacy) {
    const shortcuts = new Set();
    const ids = new Set();
    const prepared = [];
    const leftovers = [];

    legacy.forEach((raw, index) => {
      if (raw === null || raw === undefined) return;
      if (typeof raw !== 'object') {
        leftovers.push(raw);
        return;
      }
      const content = String(
        raw.content ?? raw.text ?? raw.snippet ?? raw.body ?? raw.expansion ?? '',
      );
      if (!content.trim()) {
        const informative = [
          raw.shortcut,
          raw.trigger,
          raw.abbreviation,
          raw.label,
          raw.name,
          raw.title,
        ].some((value) => String(value ?? '').trim());
        if (informative) leftovers.push(raw);
        return;
      }

      let base = String(raw.shortcut ?? raw.trigger ?? raw.abbreviation ?? '')
        .trim()
        .replace(/^\/+/, '')
        .replace(/[^a-zA-Z0-9_-]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 52);
      if (!base) base = `snippet-${index + 1}`;
      let shortcut = base;
      for (let count = 2; shortcuts.has(shortcut.toLowerCase()); count += 1)
        shortcut = `${base}-${count}`;
      shortcuts.add(shortcut.toLowerCase());

      const id = typeof raw.id === 'string' && !ids.has(raw.id) ? raw.id : undefined;
      if (id) ids.add(id);
      prepared.push({
        ...raw,
        id,
        shortcut,
        content,
        label: raw.label ?? raw.name ?? raw.title ?? '',
      });
    });

    const snippets = this.normalizeSnippets(prepared);
    if (snippets.length !== prepared.length) {
      throw new Error(
        'Setup was stopped because some existing snippets could not be preserved. Nothing was deleted.',
      );
    }
    return { snippets, leftovers };
  }

  setupVault(passphrase) {
    return this.enqueue(async () => {
      await this.ready;
      if (typeof passphrase !== 'string' || passphrase.length < 12) {
        throw new Error('Use a master passphrase with at least 12 characters.');
      }

      const data = await this.getStoredData();
      if (data[APP.localVaultKey])
        throw new Error('An encrypted vault already exists. Unlock it instead.');

      const legacy = Array.isArray(data.snippets) ? data.snippets : [];
      const { snippets, leftovers } = this.migrateLegacy(legacy);
      const salt = crypto.getRandomValues(new Uint8Array(16));
      const keyBytes = await this.deriveKey(passphrase, salt);
      const encryptedVault = await this.encryptVault(snippets, keyBytes, salt);

      await chrome.storage.local.set({ [APP.localVaultKey]: encryptedVault });
      if (leftovers.length) await chrome.storage.local.set({ snippets: leftovers });
      else if (Object.hasOwn(data, 'snippets')) await chrome.storage.local.remove('snippets');
      await chrome.storage.session.set({ [APP.sessionKey]: toBase64(keyBytes) });
      this.snippetCache = snippets;
      this.usageDirty = false;
      this.epoch += 1;
      return { snippetCount: snippets.length };
    });
  }

  unlock(passphrase) {
    return this.enqueue(async () => {
      await this.ready;
      const data = await this.getStoredData();
      const vault = data[APP.localVaultKey];
      if (!vault) throw new Error('Create your encrypted vault first.');
      if (typeof passphrase !== 'string' || !passphrase)
        throw new Error('Enter your master passphrase.');

      try {
        const keyBytes = await this.deriveKey(passphrase, fromBase64(vault.salt), vault.iterations);
        const snippets = this.normalizeSnippets(await this.decryptVault(vault, keyBytes));
        await chrome.storage.session.set({ [APP.sessionKey]: toBase64(keyBytes) });
        this.snippetCache = snippets;
        this.usageDirty = false;
        this.epoch += 1;
        return { snippetCount: snippets.length };
      } catch {
        throw new Error('The passphrase is incorrect, or the encrypted vault is damaged.');
      }
    });
  }

  lock() {
    this.epoch += 1;
    clearTimeout(this.usageTimer);
    this.usageTimer = null;
    return this.enqueue(async () => {
      try {
        await this.writeUsage();
      } catch {
        // Lock regardless; usage counters are not critical.
      }
      await chrome.storage.session.remove(APP.sessionKey);
      this.snippetCache = null;
      this.usageDirty = false;
      this.epoch += 1;
      return { locked: true };
    });
  }

  async getSnippets() {
    const keyBytes = await this.getSessionKey();
    if (!keyBytes) {
      this.snippetCache = null;
      throw new Error('Vault is locked. Unlock Slash Snippets from the extension menu.');
    }
    if (this.snippetCache) return this.snippetCache;

    const epoch = this.epoch;
    const data = await this.getStoredData();
    const vault = data[APP.localVaultKey];
    if (!vault) throw new Error('Encrypted vault not found.');
    const snippets = this.normalizeSnippets(await this.decryptVault(vault, keyBytes));
    if (epoch !== this.epoch)
      throw new Error('Vault is locked. Unlock Slash Snippets from the extension menu.');
    this.snippetCache = snippets;
    return snippets;
  }

  async getRevision() {
    const data = await chrome.storage.local.get(APP.localVaultKey);
    return Number(data[APP.localVaultKey]?.revision) || 0;
  }

  mergeUsage(snippets) {
    const known = new Map((this.snippetCache || []).map((item) => [item.id, item]));
    return snippets.map((item) => {
      const previous = known.get(item.id);
      if (!previous) return item;
      return {
        ...item,
        useCount: Math.max(item.useCount || 0, previous.useCount || 0),
        lastUsed: Math.max(item.lastUsed || 0, previous.lastUsed || 0),
      };
    });
  }

  saveSnippets(input, baseRevision) {
    return this.enqueue(async () => {
      const keyBytes = await this.getSessionKey();
      if (!keyBytes) throw new Error('Vault is locked. Unlock it before making changes.');

      const data = await this.getStoredData();
      const vault = data[APP.localVaultKey];
      if (!vault) throw new Error('Encrypted vault not found.');

      const current = Number(vault.revision) || 0;
      if (Number.isInteger(baseRevision) && baseRevision !== current) {
        const error = new Error(
          'Your library was changed in another window. It has been reloaded, so please repeat your last change.',
        );
        error.code = 'conflict';
        throw error;
      }

      const snippets = this.mergeUsage(this.normalizeSnippets(input));
      const revision = current + 1;
      const encryptedVault = await this.encryptVault(
        snippets,
        keyBytes,
        fromBase64(vault.salt),
        vault.iterations,
        revision,
      );
      await chrome.storage.local.set({ [APP.localVaultKey]: encryptedVault });
      this.snippetCache = snippets;
      this.usageDirty = false;
      return { snippetCount: snippets.length, revision };
    });
  }

  scheduleUsageSave() {
    this.usageDirty = true;
    if (this.usageTimer) return;
    this.usageTimer = setTimeout(() => {
      this.usageTimer = null;
      this.enqueue(() => this.writeUsage()).catch(() => {});
    }, 1000);
  }

  flushUsage() {
    clearTimeout(this.usageTimer);
    this.usageTimer = null;
    return this.usageDirty ? this.enqueue(() => this.writeUsage()) : Promise.resolve();
  }

  async writeUsage() {
    if (!this.usageDirty || !this.snippetCache) return;
    const keyBytes = await this.getSessionKey();
    if (!keyBytes) return;
    const data = await this.getStoredData();
    const vault = data[APP.localVaultKey];
    if (!vault) return;
    const encryptedVault = await this.encryptVault(
      this.snippetCache,
      keyBytes,
      fromBase64(vault.salt),
      vault.iterations,
      Number(vault.revision) || 0,
    );
    await chrome.storage.local.set({ [APP.localVaultKey]: encryptedVault });
    this.usageDirty = false;
  }

  async getPreferences() {
    const data = await chrome.storage.local.get(APP.preferencesKey);
    const theme = data[APP.preferencesKey]?.theme;
    return { theme: ['system', 'dark', 'light'].includes(theme) ? theme : 'system' };
  }

  async setTheme(theme) {
    if (!['system', 'dark', 'light'].includes(theme)) throw new Error('Invalid theme.');
    const preferences = await this.getPreferences();
    await chrome.storage.local.set({ [APP.preferencesKey]: { ...preferences, theme } });
    return { theme };
  }

  async search(rawQuery) {
    const preferences = await this.getPreferences();
    const keyBytes = await this.getSessionKey();
    if (!keyBytes) return { results: [], locked: true, theme: preferences.theme };

    const query = normalize(rawQuery).replace(/^\//, '').slice(0, APP.maxQueryLength);
    const snippets = await this.getSnippets();
    const results = snippets
      .filter((item) => !item.disabled)
      .map((item) => ({ item, score: getSuggestionScore(item, query) }))
      .filter((entry) => entry.score !== null)
      .sort((a, b) => {
        if (a.score !== b.score) return a.score - b.score;
        if ((b.item.useCount || 0) !== (a.item.useCount || 0))
          return (b.item.useCount || 0) - (a.item.useCount || 0);
        if ((b.item.lastUsed || 0) !== (a.item.lastUsed || 0))
          return (b.item.lastUsed || 0) - (a.item.lastUsed || 0);
        return a.item.shortcut.localeCompare(b.item.shortcut);
      })
      .slice(0, APP.maxResults)
      .map(({ item }) => {
        const preview = item.content.replace(/\s+/g, ' ').trim();
        return {
          id: item.id,
          shortcut: item.shortcut,
          label: item.label,
          folder: item.folder,
          preview: preview.length > 100 ? `${preview.slice(0, 100).trimEnd()}…` : preview,
        };
      });

    return { results, locked: false, theme: preferences.theme };
  }

  async getSnippetContent(id) {
    if (typeof id !== 'string' || id.length > 80) throw new Error('Invalid snippet identifier.');
    const snippets = await this.getSnippets();
    const snippet = snippets.find((item) => item.id === id);
    if (!snippet) throw new Error('That snippet no longer exists.');
    if (snippet.disabled) throw new Error('That snippet is disabled.');

    snippet.useCount = Math.min((Number(snippet.useCount) || 0) + 1, 1_000_000);
    snippet.lastUsed = Date.now();
    this.scheduleUsageSave();
    return { content: snippet.content, html: snippet.html || '' };
  }
}

const vaultService = new VaultService();
const extensionRoot = chrome.runtime.getURL('');

const optionsUrl = chrome.runtime.getURL('options.html');
const LOCK_PREPARE_TIMEOUT_MS = 15000;
const dashboardPorts = new Set();

chrome.runtime.onConnect.addListener((port) => {
  const sender = port.sender || {};
  if (
    port.name !== 'dashboard' ||
    sender.id !== chrome.runtime.id ||
    typeof sender.url !== 'string' ||
    !sender.url.startsWith(optionsUrl)
  ) {
    port.disconnect();
    return;
  }
  dashboardPorts.add(port);
  port.onDisconnect.addListener(() => dashboardPorts.delete(port));
});

function askDashboard(port) {
  return new Promise((resolve) => {
    const id = crypto.randomUUID();
    const finish = (result) => {
      clearTimeout(timer);
      port.onMessage.removeListener(onMessage);
      port.onDisconnect.removeListener(onDisconnect);
      resolve(result);
    };
    const onMessage = (message) => {
      if (message?.type === 'PREPARE_LOCK_RESULT' && message.id === id) finish(message);
    };
    const onDisconnect = () => finish({ ok: true });
    const timer = setTimeout(
      () =>
        finish({
          ok: false,
          message:
            'The dashboard did not respond, so the vault was not locked. Open the dashboard and try again.',
        }),
      LOCK_PREPARE_TIMEOUT_MS,
    );

    port.onMessage.addListener(onMessage);
    port.onDisconnect.addListener(onDisconnect);
    try {
      port.postMessage({ type: 'PREPARE_LOCK', id });
    } catch {
      finish({ ok: true });
    }
  });
}

async function preparePendingChanges() {
  const results = await Promise.all([...dashboardPorts].map(askDashboard));
  return results.find((result) => !result?.ok) || { ok: true };
}

function isExtensionPage(sender) {
  return (
    sender.id === chrome.runtime.id &&
    typeof sender.url === 'string' &&
    sender.url.startsWith(extensionRoot)
  );
}

function isHttpContentScript(sender) {
  if (sender.id !== chrome.runtime.id) return false;
  for (const candidate of [sender.url, sender.origin]) {
    if (typeof candidate !== 'string') continue;
    try {
      const url = new URL(candidate);
      if (url.protocol === 'http:' || url.protocol === 'https:') return true;
    } catch {
      // Try the sender's other origin field.
    }
  }
  return false;
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  (async () => {
    await vaultService.ready;

    if (message?.type === 'GET_STATE') {
      if (!isExtensionPage(sender)) throw new Error('Unauthorized extension request.');
      return { ok: true, state: await vaultService.getState() };
    }

    if (message?.type === 'GET_SNIPPETS') {
      if (!isExtensionPage(sender)) throw new Error('Unauthorized extension request.');
      const snippets = await vaultService.getSnippets();
      return { ok: true, snippets, revision: await vaultService.getRevision() };
    }

    if (message?.type === 'SETUP_VAULT') {
      if (!isExtensionPage(sender)) throw new Error('Unauthorized extension request.');
      return { ok: true, result: await vaultService.setupVault(message.passphrase) };
    }

    if (message?.type === 'UNLOCK_VAULT') {
      if (!isExtensionPage(sender)) throw new Error('Unauthorized extension request.');
      return { ok: true, result: await vaultService.unlock(message.passphrase) };
    }

    if (message?.type === 'LOCK_VAULT') {
      if (!isExtensionPage(sender)) throw new Error('Unauthorized extension request.');
      const prepared = await preparePendingChanges();
      if (!prepared.ok)
        throw new Error(prepared.message || 'Unsaved changes in the dashboard prevented locking.');
      return { ok: true, result: await vaultService.lock() };
    }

    if (message?.type === 'SAVE_SNIPPETS') {
      if (!isExtensionPage(sender)) throw new Error('Unauthorized extension request.');
      return {
        ok: true,
        result: await vaultService.saveSnippets(message.snippets, message.baseRevision),
      };
    }

    if (message?.type === 'SET_THEME') {
      if (!isExtensionPage(sender)) throw new Error('Unauthorized extension request.');
      return { ok: true, preferences: await vaultService.setTheme(message.theme) };
    }

    if (message?.type === 'SEARCH_SNIPPETS') {
      if (!isHttpContentScript(sender)) throw new Error('Unauthorized content script.');
      return { ok: true, ...(await vaultService.search(message.query)) };
    }

    if (message?.type === 'GET_SNIPPET_CONTENT') {
      if (!isHttpContentScript(sender)) throw new Error('Unauthorized content script.');
      return { ok: true, ...(await vaultService.getSnippetContent(message.id)) };
    }

    throw new Error('Unknown request.');
  })()
    .then(sendResponse)
    .catch((error) => {
      sendResponse({
        ok: false,
        error: error?.message || 'The request could not be completed.',
        code: error?.code,
      });
    });

  return true;
});
