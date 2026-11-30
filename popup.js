class PopupController {
  constructor() {
    this.setupView = document.getElementById('setupView');
    this.unlockView = document.getElementById('unlockView');
    this.readyView = document.getElementById('readyView');
    this.status = document.getElementById('popupError');
  }

  async init() {
    document
      .getElementById('openSetup')
      .addEventListener('click', () => chrome.runtime.openOptionsPage());
    document
      .getElementById('manage')
      .addEventListener('click', () => chrome.runtime.openOptionsPage());
    document.getElementById('unlockForm').addEventListener('submit', (event) => this.unlock(event));
    document.getElementById('lock').addEventListener('click', () => this.lock());
    document
      .getElementById('theme')
      .addEventListener('change', (event) => this.setTheme(event.target.value));
    document.addEventListener('click', (event) => {
      const toggle = event.target.closest('.pw-toggle');
      if (toggle) this.togglePassword(toggle);
    });
    await this.refresh();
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

  async send(message) {
    const response = await chrome.runtime.sendMessage(message);
    if (!response?.ok) throw new Error(response?.error || 'The request could not be completed.');
    return response;
  }

  async refresh() {
    try {
      const { state } = await this.send({ type: 'GET_STATE' });
      document.documentElement.dataset.theme = state.theme;
      document.body.dataset.theme = state.theme;
      this.setupView.hidden = state.initialized;
      this.unlockView.hidden = !state.initialized || state.unlocked;
      this.readyView.hidden = !state.unlocked;
      document.getElementById('snippetCount').textContent = String(state.snippetCount ?? 0);
      document.getElementById('theme').value = state.theme;
      document.getElementById('lockIndicator').classList.toggle('locked', !state.unlocked);
    } catch (error) {
      this.showError(error.message);
    }
  }

  async unlock(event) {
    event.preventDefault();
    const input = document.getElementById('unlockPassphrase');
    const button = event.currentTarget.querySelector('button[type="submit"]');
    button.disabled = true;
    try {
      await this.send({ type: 'UNLOCK_VAULT', passphrase: input.value });
      input.value = '';
      this.hidePasswords();
      await this.refresh();
      this.status.textContent = '';
    } catch (error) {
      this.showError(error.message);
    } finally {
      button.disabled = false;
    }
  }

  async setTheme(theme) {
    try {
      await this.send({ type: 'SET_THEME', theme });
      document.documentElement.dataset.theme = theme;
      document.body.dataset.theme = theme;
    } catch (error) {
      this.showError(error.message);
    }
  }

  async lock() {
    try {
      await this.send({ type: 'LOCK_VAULT' });
      this.hidePasswords();
      await this.refresh();
    } catch (error) {
      this.showError(error.message);
    }
  }

  showError(message) {
    this.status.textContent = message;
    this.status.className = 'status error';
  }
}

new PopupController().init();
