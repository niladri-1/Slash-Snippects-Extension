<div align="center">

<img src="assets/icons/icon128.png" width="104" height="104" alt="Slash Snippets icon">

# Slash Snippets

**Type `/` anywhere. Pick a snippet. Done.**

A private, encrypted text expander for Chrome that *shows* your snippets as you type,
so you never have to remember a single shortcut.

<br>

![Chrome](https://img.shields.io/badge/Chrome-Manifest_V3-4285F4?style=for-the-badge&logo=googlechrome&logoColor=white)
![Version](https://img.shields.io/badge/version-2.0.1-5144c6?style=for-the-badge)
![Encryption](https://img.shields.io/badge/AES--256--GCM-encrypted-13845b?style=for-the-badge)
![Local](https://img.shields.io/badge/100%25-local--first-0a97ab?style=for-the-badge)
![Dependencies](https://img.shields.io/badge/dependencies-zero-697086?style=for-the-badge)
![JavaScript](https://img.shields.io/badge/JavaScript-ES2022-F7DF1E?style=for-the-badge&logo=javascript&logoColor=black)

[**Why**](#-why-slash-snippets) ·
[**Features**](#-features) ·
[**How it works**](#-how-it-works) ·
[**Built with**](#-built-with) ·
[**Install**](#-install) ·
[**Privacy**](#-privacy--security)

<br>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/dashboard-dark.png">
  <img alt="Slash Snippets dashboard" src="docs/screenshots/dashboard-light.png" width="880">
</picture>

</div>

<br>

## ✨ Why Slash Snippets

Text expanders save hours, but most of them share the same problem: **you have to remember
every shortcut.** Forget one and the tool is useless.

Slash Snippets fixes that. Type `/` in any text field and a list of your snippets appears right
under the cursor. Keep typing to narrow it down, press **Enter**, and your text is inserted.

<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/suggestions-dark.png">
  <img alt="Suggestions appearing after typing a slash" src="docs/screenshots/suggestions-light.png" width="520">
</picture>

</div>

| | Typical text expanders | **Slash Snippets** |
| :-- | :-- | :-- |
| Finding a snippet | Memorise the shortcut | **Type `/` and see them all** |
| Where your data lives | Their servers, behind an account | **Only on your computer** |
| Protection | Often none | **AES-256 encryption with your passphrase** |
| Setup | Sign-up, sync, pricing tiers | **Load it, set a passphrase, done** |
| Switching over | Start from scratch | **One-click Text Blaze import** |

<br>

## 🚀 Features

<table>
<tr>
<td width="50%" valign="top">

### ⚡ Instant suggestions
Smart ranking puts exact and most-used snippets first. Works in text boxes, search boxes,
email fields, rich editors like Gmail, and even number fields.

</td>
<td width="50%" valign="top">

### 🔐 Locked by default
Everything is encrypted with your master passphrase. The vault locks itself when Chrome
closes, and can be locked any time.

</td>
</tr>
<tr>
<td valign="top">

### 🎨 Familiar manager
A clean two-pane layout with folders, a resizable sidebar, and **System, Light and Dark**
themes.

</td>
<td valign="top">

### ✍️ Rich text
Bold, italic, underline, links and lists. Rich editors get the formatting, plain boxes get
clean text.

</td>
</tr>
<tr>
<td valign="top">

### 🖱️ Drag, drop and right-click
Reorder snippets and folders by dragging. Right-click for rename, duplicate, move, sort,
enable, disable and export.

</td>
<td valign="top">

### 💾 Never lose an edit
Changes auto-save when you switch snippets or tabs. Two windows open? It warns before
overwriting someone else's change.

</td>
</tr>
</table>

<div align="center">

<picture>
  <img alt="Right-click folder menu" src="docs/screenshots/context-menu.png" width="400">
</picture>

</div>

<br>

## 🧠 How it works

```mermaid
flowchart LR
    A([You type /]) --> B[Content script<br/>watches the field]
    B -- query --> C[Background service worker]
    C <--> D[(Encrypted vault<br/>chrome.storage)]
    C -- top matches --> E[Suggestion list<br/>closed Shadow DOM]
    E -- you pick one --> C
    C -- full text --> F([Inserted into the field])
```

1. The **content script** notices a `/` at the start of a word and asks the background worker for matches.
2. The **service worker** decrypts the vault in memory, ranks the snippets and returns only a short preview.
3. The full text is released **only after you choose** a snippet, then inserted into the field.

Web addresses like `example.com/profile` never trigger it, because the `/` must start a word.

<br>

## 🛠️ Built with

| Layer | Technology |
| :-- | :-- |
| **Platform** | Chrome Extension, **Manifest V3** (service worker, content scripts, options page) |
| **Language** | Plain **JavaScript (ES2022)**. No framework, no build step, no dependencies |
| **Encryption** | **Web Crypto API**: AES-256-GCM, PBKDF2-HMAC-SHA-256 (600,000 rounds), random salt |
| **Storage** | `chrome.storage.local` for the encrypted vault, `chrome.storage.session` for the key (memory only) |
| **Suggestion UI** | Closed **Shadow DOM**, so website styles and scripts cannot touch it |
| **Dashboard UI** | Hand-written HTML and CSS with CSS variables for light and dark themes |
| **Rich text** | `contenteditable` with a small allow-list HTML sanitizer |
| **Safety** | Message sender checks, ports for safe locking, revision checks for multiple windows |

<br>

## 📦 Install

1. Download or clone this repository.
2. Open `chrome://extensions` and turn on **Developer mode**.
3. Click **Load unpacked** and choose the `slash-snippets` folder.
4. Click the extension icon and create a master passphrase (**12+ characters**).
5. Open **Manage snippets**, then add snippets or import your existing ones.

> **Updating?** Replace the files in the same folder and click **Reload**. Keeping the same
> folder keeps your saved vault.

**Requires** Chrome 119 or newer. Chrome will ask for access to websites, which is how the
suggestions can appear on any page.

<br>

## ⌨️ Using it

| Key | Action |
| :-- | :-- |
| `/` | Open suggestions |
| `↑` `↓` | Move through the list |
| `Enter` or `Tab` | Insert the selected snippet |
| `Esc` | Close the list |
| `Ctrl` + `S` | Save in the manager |

**Number fields:** Chrome blocks `/` and letters there, so the extension captures them for you.
Type `/mynumber`, press Enter, and a plain number like `123456789012` fills in.

**Import and export:** bring in Text Blaze JSON (v7), generic JSON or CSV. Export your whole
library or a single folder as JSON.

<br>

## 🔒 Privacy & security

- **No accounts, no servers, no analytics, no network calls.** Your snippets never leave your computer.
- Snippets are encrypted at rest. Your passphrase is **never stored**.
- Password fields are always ignored.
- Imported HTML is never run, and inserted formatting is filtered through a strict allow-list.

> [!WARNING]
> **If you forget the master passphrase, the vault cannot be recovered.** Keep a backup export
> somewhere safe. Exports are plain files and are **not encrypted**.

Encryption cannot protect against malware, a compromised computer, or another extension with
full access. A website can also read text after you insert it into its own field.

<br>

## 📁 Project structure

```text
slash-snippets/
├── manifest.json        Extension settings (Manifest V3)
├── background.js        Encrypted vault, search ranking, safe locking
├── content.js           Suggestion list and text insertion on websites
├── popup.html / .js     Toolbar popup: set up, unlock, lock
├── options.html / .js   Full snippet manager
├── ui.css               Shared styles (popup and sign-in)
├── dashboard.css        Manager layout and themes
├── assets/              Icons and logo
└── docs/screenshots/    Images used in this README
```

<br>

## ⚠️ Good to know

- Chrome does not allow extensions on `chrome://` pages or the Chrome Web Store.
- Editors that draw their own text (some online docs and remote desktops) may not accept insertion.
- The library holds up to about 6.5 MB of text.
- In email fields, insertion works best at the end of the text.

<br>

<div align="center">

**If Slash Snippets saves you time, a ⭐ helps others find it.**

</div>