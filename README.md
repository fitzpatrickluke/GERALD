# GERALD

## 1. What this project is

Writing Buddy is a **Chrome extension** that adds a small writing assistant to Gmail and Google Docs. It uses Google's Gemini API to rewrite or check text. It can also show a 3D mascot and play synthesized sound effects.

You do not need to understand every line to work with it. The most useful thing to understand is which file owns which responsibility.

## 2. How the pieces fit together

When you use Writing Buddy, the flow is roughly:

1. **`manifest.json`** tells Chrome this is an extension and which files to load.
2. **`content.js`** runs on Gmail and Google Docs. It creates the on-page buddy and buttons, reads selected text, and decides what action to take.
3. **`background.js`** receives requests from `content.js`, sends text to Gemini, and returns Gemini's response. This keeps the API request out of the page's JavaScript context.
4. **`options.html` + `options.js`** provide the settings page and save your API key and preferences.
5. **`mascot3d.js` + `buddy.glb`** provide the 3D mascot.
6. **`sounds.js`** creates the mascot's sound effects in the browser; it does not need separate audio files.

A simplified diagram:

```text
Gmail / Google Docs
        |
        v
   content.js  <---->  sounds.js
        |
        | sends CHAT / TEST messages
        v
  background.js  ------>  Gemini API
        |
        v
   response text

Options page: options.html + options.js
        |
        v
  chrome.storage.local <----> content.js / background.js

3D mascot: mascot3d.js + buddy.glb
```

## 3. What each file does

### `manifest.json` — the extension's instruction sheet

Chrome reads this file to learn how the extension is configured.

It specifies:
- The extension name, version, and description.
- Permissions for local storage and clipboard access.
- Permission to contact Google's Gemini API.
- `background.js` as the background service worker.
- Which scripts to load on Gmail and Google Docs, and in what order.
- `options.html` as the settings page.

**When to edit it:** when adding a new website, adding a script, changing permissions, or changing extension metadata.

**Be careful:** a feature can fail if its required permission or script is missing. Only request permissions the extension actually needs.

### `content.js` — most of the visible behavior

This is the main file for the buddy inside Gmail and Google Docs. It is the best starting point when you want to change how the extension behaves.

It:
- Adds the floating buddy and its speech bubble to the page.
- Creates the **Fix grammar**, **Formal**, **Shorten**, and Gmail **Draft reply** buttons.
- Detects selected text and tries to replace it with the result.
- Sends requests to `background.js`.
- Loads settings such as automatic replacement, auto-suggestions, sound, and volume.
- Shows success and error messages.
- Handles the mascot's states: idle, listening, thinking, happy, sad, and suggest.
- Tries to load the 3D mascot, with an emoji fallback if 3D fails.
- In Gmail, reads parts of the open email thread and inserts a generated reply.
- In supported text boxes, checks the current paragraph after a pause and can offer a correction.
- Lets you drag the buddy around the page; clicking it runs the grammar-fix action.

Important sections inside this file:

| Section/comment | Meaning |
|---|---|
| `MASCOT` | Connects the mascot's states to the UI and sounds. |
| `Settings` | Loads preferences from Chrome's local storage and reacts when they change. |
| `UI` | Builds the floating buddy, bubble, buttons, and styling. |
| `Talking to the LLM` | Sends text to the background service worker. |
| `Editing helpers` | Reads selected text and attempts to insert replacement text. |
| `Button bar` | Defines the writing actions and when their buttons appear. |
| `Google Docs helpers` | Uses clipboard and Google Docs page internals to try to read/replace text. |
| `Highlight -> action` | Runs an action, displays the result, and replaces or copies it. |
| `Gmail: draft a reply` | Reads the visible email thread and generates a reply. |
| `Auto-suggest` | Checks a paragraph after typing pauses. |
| `Click the buddy` | Implements clicking, dragging, and mouse-following behavior. |

**When to edit it:** when changing buttons, prompts, UI, text selection, automatic corrections, Gmail behavior, or when the buddy reacts.

**Important limitation:** Google Docs and Gmail have complex page internals. The code relies on selectors and editing/clipboard behavior that Google can change. Some Google Docs behavior may require clipboard permission and may not work consistently.

### `background.js` — talks to Gemini

This file handles requests from the content script. Its main jobs are:

- Defines the system instruction that tells Gemini how to respond.
- Handles three message types:
  - `CHAT`: asks Gemini to process the user's text.
  - `TEST`: sends a tiny test request to check the API connection.
  - `GET_MODEL`: attempts to send the 3D model file to the content script.
- Reads the API key and optional model name from `chrome.storage.local`.
- Tries the configured model first, then tries fallback model names.
- Stops an API request after a 12-second timeout.
- Converts API failures into error messages.

The system instruction currently says to be a friendly, concise writing assistant; when rewriting, return only the rewritten text; for questions or brainstorming, answer briefly.

**When to edit it:** when changing the assistant's overall behavior, Gemini API request, model fallback list, timeout, or error handling.

**API key note:** the key is stored in Chrome's local extension storage. Do not publish it, commit it to a repository, or share it in screenshots. This is a browser extension, not a private server: local storage is not the same thing as a server-side secrets vault.

### `options.html` — the settings page's layout

This is the HTML for the settings page. It defines the controls you see:
- Gemini API key field.
- Optional model name field.
- Automatic replacement checkbox.
- Auto-suggest checkbox.
- Sound checkbox and volume slider.
- Save and Save & test connection buttons.
- A status area for messages.

**When to edit it:** when adding/removing settings controls or changing their labels and layout.

The IDs in this file (such as `key`, `model`, `auto`, and `test`) need to match the IDs that `options.js` looks up. If you rename an ID in only one file, that control may stop working.

### `options.js` — makes the settings controls work

This file connects the HTML controls to Chrome's local storage.

It:
- Loads saved settings when the options page opens.
- Fills in the key and model fields.
- Saves the settings when you click **Save**.
- Saves the settings and sends a `TEST` message when you click **Save & test connection**.
- Displays whether the test worked, which model replied, and how long it took.

**When to edit it:** when adding a setting or changing how settings are saved or tested.

The settings are stored locally under names such as `apiKey`, `model`, `autoReplace`, `autoSuggest`, `sounds`, and `volume`.

### `sounds.js` — makes sounds without audio files

This file uses the browser's Web Audio API to synthesize tones. It does not load recorded sound files.

It provides short effects such as:
- `chirp`: a quick two-note squeak.
- `ding`: a bell-like completion sound.
- `think`: a short thinking sound.
- `sad`: a descending tone.
- `perk`: a short alert.
- `startBabble` / `stopBabble`: voice-like, musical syllables while the buddy is thinking.

`WritingBuddySound.configure(...)` changes whether sounds are enabled and the volume. `playForState(...)` chooses sounds based on the mascot's current state.

**When to edit it:** when changing sound effects, their pitches, durations, or the sound associated with a mascot state.

### `mascot3d.js` — the 3D rendering engine

This is a large, compressed JavaScript file containing the 3D rendering code and a bundled copy of the Three.js library. Its public interface is exposed as `WritingBuddy3D`.

The content script uses it to create the mascot inside a container, update its state, and make it look toward the mouse. You usually should **not** edit this file to change ordinary writing behavior.

**When to edit it:** only when working specifically on 3D rendering, mascot motion, camera, lighting, or model-loading behavior. Because it is minified/bundled, it is difficult to read by hand. Prefer changing the smaller, readable code that calls it unless you need to modify the renderer itself.

### `buddy.glb` — the 3D model asset

This is a binary 3D model file, not JavaScript. It contains the mascot model data used by the 3D renderer.

You normally edit or replace it using a 3D tool that supports the GLB/glTF format, rather than a text editor.

**Folder requirement:** `background.js` requests the file at `assets/buddy.glb`, but the uploaded file is named `buddy.glb` with no `assets` folder shown. For the custom model to load, the project should contain:

```text
your-extension-folder/
├── assets/
│   └── buddy.glb
├── background.js
├── content.js
├── manifest.json
├── mascot3d.js
├── options.html
├── options.js
└── sounds.js
```

Create an `assets` folder and put `buddy.glb` inside it, or change the path in `background.js` to match the file's actual location. If the model cannot be fetched, the code attempts to create the 3D buddy without that model; the renderer may then use its built-in placeholder.

## 4. How to install and test it locally
**Step 1: Install Chrome, VS Code, and Git**
1. Install Chrome and VS Code if you don’t already have them:
2. Download Google Chrome
3. Download Visual Studio Code
4. You’ll also need Git. Check whether it’s already installed by opening a terminal and entering:
```bash
git --version
```
5. If the command prints a version number, Git is installed. If it says the command isn’t found or recognized, install Git:
        - macOS: Install Apple’s Command Line Tools by opening Terminal and entering xcode-select --install. Follow the prompts. You can also install Git from git-scm.com.
        - Windows: Download and install Git for Windows. The installer’s default options are fine for this project. After installation, close and reopen Command Prompt or VS Code.

**Step 2: Open a terminal**
1. A terminal is a place where you type commands for your computer.
        -macOS: Open Terminal using Spotlight Search. Press Command + Space, type Terminal, and press Return.
        -Windows: Open Command Prompt from the Start menu. You can also use the terminal built into VS Code: choose Terminal → New Terminal.

**Step 3: Download this project**
1. In the terminal, enter this command and press Return or Enter:
```bash
git clone https://github.com/fitzpatrickluke/GERALD.git
```
This downloads the project into a new folder named GERALD.
2. Now move into that folder by entering:
```bash
cd GERALD
```
3. To check that you’re in the right place, list the folder contents:
        - macOS: Enter ls and press Return.
        - Windows Command Prompt: Enter dir and press Enter.

4. You should see another folder named GERALD. The extension files are inside that inner folder.

**Step 4: Open the extension folder in VS Code**

1. From the terminal where you ran cd GERALD, enter:
```bash
code GERALD
```
This opens the extension folder in VS Code. Open the VS Code Explorer on the left and check that you can see manifest.json, background.js, and content.js.

If code is not recognized: Open VS Code from your Applications folder or Start menu. In VS Code, choose File → Open Folder…, find the folder where you downloaded the project, open the outer GERALD folder, then open the inner GERALD folder that contains manifest.json.

The folder you load into Chrome must contain manifest.json directly. 

**Step 5: ADDING GERALD TO CHROME !!!!!!!**
1. Click the green "code" button on github and download the file. 
2. Go to: `chrome://extensions`.
3. Turn on **Developer mode**. (located in the top right).
4. Click **Load unpacked** and select the folder named "GERALD", note note the folder "GERALD - main"
5. Next add the api key, click "Details", located under the extension.
6. Click "Expand Options"
7. Enter a Gemini API key
        ```
        AQ.Ab8RN6JbMsXZjAmVYO8OGXVEObItdhu2-HTLgk5IsUIwFp14mg
        ```
   Leave the model field blank initially.
8. Click **Save & test connection**. The page should report whether the test worked.
9. Open Gmail or Google Docs and refresh the tab so Chrome loads the content scripts.
10. Highlight text and try **Fix grammar**, **Formal**, or **Shorten**. In Gmail, open an email thread and try **Draft reply**.

If you edit extension files, return to `chrome://extensions`, click the extension's **Reload** button, then refresh Gmail or Docs. Changes to the background worker alone may need the extension reload; content-script changes require refreshing the page too.

## 5. Settings in plain English
- **API key:** credentials that allow the extension to call Gemini.
- **Model name:** optional Gemini model identifier. If blank, the code tries its built-in default list.
- **Replace my text automatically:** if enabled, the extension attempts to insert the generated result directly when it believes it can safely replace the selected text. If disabled, it shows a result with a Replace/Copy option.
- **Auto-suggest fixes:** if enabled, it checks supported text boxes after you stop typing for about three seconds. The current code explicitly skips Google Docs for this feature.
- **Cute sounds:** enables/disables synthesized sounds.
- **Volume:** sets the sound level from 0 to 100 percent.

## 6. Common problems

### “No API key set. Open the extension options.”
Open the settings page, enter the key, and click Save. Make sure you are configuring the same installed extension.

### The connection test fails
Check that the API key is valid, the selected model name is supported by your Gemini API access, and your network can reach Google's API. The fallback model names are hard-coded in `background.js` and may become outdated. Read the full error shown by the test.

### The buddy appears, but the 3D model does not
Check that `mascot3d.js` is loaded and that `buddy.glb` is at `assets/buddy.glb`. Reload the extension and refresh the Gmail/Docs tab. If WebGL is unavailable or rendering fails, the code is intended to fall back to an emoji.

### A writing action does nothing
Make sure text is selected first. The extension is configured for Gmail and Google Docs only. Check the extension's errors in `chrome://extensions` and the browser DevTools console.

### Google Docs text is not replaced
The Docs implementation uses clipboard access and internal Docs DOM behavior. Allow clipboard access if Chrome asks. If direct insertion fails, the extension may copy the result to the clipboard so you can paste it manually.

### Auto-suggest does not appear in Google Docs
That is expected with the current code: the input handler explicitly skips Docs for auto-suggest.

### My changes do not show up
Reload the extension at `chrome://extensions`, then refresh Gmail or Google Docs. An already-open page may still be running the old content script.

## 7. Important behavior and privacy considerations

- Selected text, email-thread content, and writing prompts are sent to Google's Gemini API when you invoke a writing action. Auto-suggest can also send a paragraph after you pause typing.
- Gmail reply drafting reads the subject and up to the three most recent visible email bodies, with each body truncated to 2,500 characters. It tries to omit quoted content and signatures, but the page selectors may not perfectly identify them.
- The extension's current manifest restricts its content scripts to Gmail and Google Docs. It does not automatically run on every website.
- The API key is kept in Chrome extension local storage. Do not share the key or include it in source control.
- Automatic replacement can change text without showing a separate confirmation first. Turn off **Replace my text automatically** if you want to review results before replacing text.

## 8. What to edit for common changes

| If you want to… | Start with… |
|---|---|
| Change what Gemini is told to do | `background.js` (`SYSTEM`) |
| Change the wording of Fix grammar / Formal / Shorten | `content.js` (`ACTIONS`) |
| Change the floating UI or CSS | `content.js` (`UI`) |
| Change how Gmail replies are drafted | `content.js` (`draftReply`) |
| Change when auto-suggest runs | `content.js` (`PAUSE_MS`, `checkBlock`, and the input listener) |
| Add or change settings | `options.html` and `options.js`, plus the setting consumers |
| Change sound effects | `sounds.js` |
| Change the mascot model | Replace `assets/buddy.glb` |
| Change 3D behavior | `mascot3d.js` only if necessary |
| Change which sites the extension runs on | `manifest.json` |

## 9. Bottom line

If you are trying to understand or change Writing Buddy, start with **`content.js`** for what the user sees, **`background.js`** for Gemini, and **`options.html` / `options.js`** for settings. Treat `mascot3d.js` as a rendering library, and `buddy.glb` as the model asset. Before testing, make sure the model is in the `assets` folder expected by `background.js`.
