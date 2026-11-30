# Slash Snippets v2.0

A lightweight Manifest V3 Chrome extension for slash-triggered text expansion. It uses an
object-oriented service layer, local AES-GCM encryption, Text Blaze JSON import, and a
closed-Shadow-DOM autocomplete UI.

## Install

1. Extract `slash-snippets-chrome-extension.zip`.
2. Open `chrome://extensions`.
3. Turn on **Developer mode**.
4. Choose **Load unpacked** and select the extracted `slash-snippets` folder.
5. Chrome will request access to all HTTP and HTTPS websites. This is required for the requested
   all-sites-by-default behavior. Review and accept it to enable suggestions automatically on
   supported sites.
6. Open Slash Snippets and create a master passphrase with at least 12 characters.
7. Import the Text Blaze JSON export from **Manage snippets**.

For an existing v1.x unpacked installation, replace the files inside the same extension folder and
click **Reload** so Chrome keeps the same extension ID and can migrate its old `snippets` key.
During first-time setup, v2 encrypts those snippets and removes the old plaintext key only after
successful encryption. If you install v2 from a different folder (creating a different extension
ID), import the original Text Blaze JSON again. Keep that export as a backup until the new encrypted
vault is checked.

## Text Blaze import

The importer reads Text Blaze JSON exports shaped as `folders[].snippets[]`, including version 7. It
reads:

- `folder.name` as the folder label.
- `snippet.shortcut` as the shortcut, stripping the leading slash.
- `snippet.name` as the suggestion label.
- `snippet.text` as the inserted content for both `text` and `html` snippet types.

The `html` property is intentionally ignored. Imported content is inserted as plain text; no
imported HTML is executed. Generic JSON arrays, common `snippets` arrays, and CSV files are also
supported.

## Autocomplete

- Starts when you type `/` in supported text inputs, email/search/tel/url inputs, textareas, and
  contenteditable editors. Email inputs use caret tracking because Chromium does not expose the
  standard selection APIs for `type="email"`; insertion uses the native text-insertion command and
  places the caret at the end of that field.
- Suggestions display the shortcut as the primary result, followed by its label/folder and a text
  preview. Short snippets show their full text; longer ones show an excerpt.
- Ranking prioritizes exact shortcuts, shortcut prefixes, label matches, folder matches, substring
  matches, content matches, and fuzzy character matches.
- Use Arrow Up/Down to move, Enter or Tab to insert, and Escape to close.
- No-match and locked-vault states are shown inside the suggestion panel.
- Password fields are excluded deliberately.

## Encryption and privacy

- Snippet content is encrypted using AES-256-GCM. A 256-bit key is derived from the user's master
  passphrase with PBKDF2-HMAC-SHA-256 and a per-vault random salt (600,000 iterations).
- Only the encrypted vault is persisted in `chrome.storage.local`. The derived key is held in
  `chrome.storage.session`, which is memory-backed and cleared when Chrome restarts, the extension
  is disabled/reloaded, or the browser session ends.
- Both storage areas are restricted to trusted extension contexts. Content scripts cannot access the
  storage APIs directly.
- The service worker returns only shortcut metadata and a short preview for suggestions. Full
  snippet content is returned only after the user selects a suggestion using a trusted browser
  interaction.
- The suggestion UI is inside a closed Shadow DOM. No external scripts, remote fonts, remote images,
  analytics, telemetry, or network calls are used. The brand mark and extension icons are bundled
  local assets.
- Website access is granted at install for all HTTP/HTTPS sites, as requested. Chrome displays a
  broad site-access warning. The extension does not expose a page-to-extension bridge or declare
  web-accessible resources.
- A website can observe text after you choose to insert it into one of its fields. That is
  unavoidable: the website owns the field receiving the text.
- Encryption does not protect against malware, a compromised Chrome profile, a compromised operating
  system, or another extension with sufficient privileges. Keep your master passphrase private. If
  it is lost, the vault cannot be decrypted. Exported JSON files are plaintext and must be secured
  separately.

## Theme and performance

- Appearance choices: System (default), Dark, and Light.
- No runtime dependencies or remote assets.
- The content script only processes trusted user input events, performs lightweight matching through
  the service worker, and renders at most eight suggestions.
- The encrypted library has a 6.5 MB plaintext safety limit to stay within Chrome's standard local
  storage quota. It may need to be reduced if Chrome storage is already occupied.

## Browser limits

Chrome does not allow extensions to inject into protected pages such as `chrome://` pages, the
Chrome Web Store, and some browser-owned surfaces. Editors based on canvas, closed Shadow DOM,
remote desktop surfaces, or custom controls without ordinary input/contenteditable behavior may not
support insertion. Cross-origin iframes are included where Chrome permits content scripts under the
granted host permissions. Always test the target editor after installation.

## v2.0.1

Fixed the shortcut field HTML validation pattern for modern Chromium, which compiles `pattern`
attributes using Unicode Sets (`v`) regular-expression mode. Hyphen is now explicitly escaped.
