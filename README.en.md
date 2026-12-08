# Sound Sticker Studio

[Bahasa Indonesia](README.md) · **English**

A local app for Windows and macOS. Turn a video or image into a sound sticker and send it as one native WhatsApp sticker to your own **Message Yourself** chat.

## Download and open

Click **[Download Sound-Sticker-Studio.zip](https://github.com/TerangStefanus/whatsapp-sound-sticker-studio/releases/latest/download/Sound-Sticker-Studio.zip)**. If GitHub displays a 404 page, sign in with an account that has access to this private repository. On the [releases page](https://github.com/TerangStefanus/whatsapp-sound-sticker-studio/releases/latest), the file under **Assets** is called **Sound-Sticker-Studio.zip**.

### Windows (x64)

1. Open **File Explorer**, then choose **Downloads**.
2. Right-click **Sound-Sticker-Studio.zip**. Choose **Extract All…**, then click **Extract**. [Microsoft ZIP guide](https://support.microsoft.com/en-us/windows/experience/storage-filemanagement/zip-and-unzip-files)
3. Open the extracted folder. If you see another folder named **Sound-Sticker-Studio** inside, open it too.
4. Double-click **Start Studio.cmd**. If Windows hides file extensions, look for **Start Studio** with the type **Windows Command Script**. A black window opens and sets up the app.
5. Wait for Studio to open in your browser. To open the tab yourself, click [Open Studio](http://127.0.0.1:48761/).

### Mac (Apple Silicon and Intel)

1. Open **Finder**, then choose **Downloads**.
2. Double-click **Sound-Sticker-Studio.zip**. Finder creates a folder named **Sound-Sticker-Studio**. If that folder already appeared after the download, open it directly.
3. Inside the folder, double-click **Start Studio.command**. Terminal opens to set up the app. You can leave it to finish.
4. Studio opens in your browser when setup is done. To open the tab yourself, click [Open Studio](http://127.0.0.1:48761/).

<details>
<summary>If your Mac won't open the launcher</summary>

- **Your Mac can't verify the developer.** The launcher is unsigned. If you're sure you downloaded the file directly from this private repository, go to **System Settings → Privacy & Security → Open Anyway**, then select **Open**. The option appears after you try opening the file. [Apple guide](https://support.apple.com/en-us/102445)
- **Your Mac says you don't have permission to run the file.** Open **Terminal** via Spotlight. Type `chmod +x` followed by a space. Drag **Start Studio.command** from Finder into Terminal to fill in the file name. Press **Return**, go back to Finder, and double-click the launcher.

</details>

### After Studio opens

The first launch may take a few minutes and needs internet to download missing components. The launcher handles setup for you. Keep the black window on Windows or Terminal on Mac open while using Studio. To stop it, press **Ctrl+C** in that window. To start again, double-click the same launcher.

### Install an app shortcut

In Chrome or Edge, choose **Install Studio** if available, or use the browser's app installation menu. In Safari on macOS Sonoma or newer, choose **File → Add to Dock**. The shortcut gives Studio its own icon and window. After a restart, run the launcher to start the local server before opening the shortcut.

## Create and send a sticker

1. Drop a file into Studio. It accepts MP4, MOV, WebM, GIF, PNG, JPEG, still WebP, and BMP. Use a video or GIF for a moving source.
2. Studio suggests a square crop based on edges and motion. Move the crop directly in the preview or use the position and zoom controls. Choose **Auto focus** to recalculate the crop for the selected time range.
3. Enter the start and end times, then click **Render preview**. Studio uses the original audio from the selected video segment. For a still image or silent source, add a WAV, MP3, Ogg/Opus, FLAC, M4A, or AAC file. Added audio plays from the beginning. Studio fills any remaining time with silence.
4. Check the animation and listen to the preview. Studio limits clips to 10 seconds and each attachment to 950,000 bytes. It may lower frame rate or image quality to fit.
5. Click **Connect**. On your phone, go to **WhatsApp → Linked devices → Link a device** and scan the QR in Studio. Choose **Enlarge QR** for a larger code. If it expires, click **Connect** again.
6. Click **Send to Message Yourself**, then confirm with **Send sound sticker**. Studio uses the linked account to select the destination. Open your own chat and tap the sticker to check playback.

**Disconnect** closes the connection and keeps the session on this computer. **Delete session** disconnects and removes the local credentials and session backups. To revoke the device from your account as well, remove Studio in **Linked devices** on your phone.

## WhatsApp privacy and account safety

**Studio does not collect chat contents, contact lists, or WhatsApp history.** It uses only the information needed to link the device and send to your own chat. That includes your account identifier, linked-device credentials, and Signal session keys. WhatsApp needs these to recognize the device and encrypt messages.

Credentials and keys stay outside the project folder. On Windows they are stored at `%LOCALAPPDATA%\SoundStickerStudio\auth`. On macOS they are stored at `~/Library/Application Support/SoundStickerStudio/auth`. They stay on the linked computer and are excluded from GitHub.

Studio turns off history sync, skips Baileys' initial data queries, and ignores other chats. WhatsApp can still deliver protocol traffic to a linked device. Studio does not store message contents, contacts, or history from that traffic.

QR rendering, cropping, and conversion run on your computer. Studio uploads the sticker and its audio to WhatsApp only after you confirm sending. It uses no external conversion service, analytics, telemetry, or cloud storage for media or sessions.

**Baileys is a third-party library.** Studio cannot guarantee uninterrupted compatibility or protection from WhatsApp account restrictions. You can revoke access anytime in **Linked devices** on your phone. [Baileys project](https://github.com/WhiskeySockets/Baileys)

## Local server and temporary files

The Studio server listens only on `127.0.0.1:48761`. It checks the request origin, Host header, and a server session token for sensitive requests.

Processing files go into the operating system's temporary directory. Studio removes them on clear, source replacement, or normal shutdown. A forced shutdown can leave a `sound-sticker-*` folder behind.

## References and attribution

Studio learned the sound-sticker format from two reference repositories and one Baileys issue. `alkhrzmy/wa-sound-sticker` documents how to link the audio and WebP through EXIF. `raditted/whatsapp-sound-sticker` demonstrates the two-pass Opus encode. Baileys issue #2932 describes the native message structure at protobuf field `134`. [alkhrzmy/wa-sound-sticker](https://github.com/alkhrzmy/wa-sound-sticker) · [raditted/whatsapp-sound-sticker](https://github.com/raditted/whatsapp-sound-sticker) · [Baileys #2932](https://github.com/WhiskeySockets/Baileys/issues/2932)

The interface, local conversion workflow, and self-chat sending guard were written for this Studio. It installs neither reference repository as a dependency and runs neither repository's setup scripts. Studio uses Baileys and FFmpeg as third-party dependencies. Studio is an independent project and has no affiliation with WhatsApp or Meta.

## Protocol and dependency review

- Studio links the WebP and audio through a SHA-256 hash in EXIF tag `0x5741`. It converts audio in two passes to mono 48 kHz Ogg/Opus for mobile playback. [EXIF and protobuf reference](https://github.com/alkhrzmy/wa-sound-sticker) · [Opus conversion reference](https://github.com/raditted/whatsapp-sound-sticker)
- Baileys 7.1.1 and protococktail 2.1057646942.0 can encode the native fields missing in older versions. Studio verifies the protobuf path `134 → 1 → 26 → 26`, including the envelope for an account's own devices. It supplies a property that lets Baileys classify the payload as a sticker. The serialized payload contains one native sound sticker. [Baileys #2932](https://github.com/WhiskeySockets/Baileys/issues/2932)
- Before initial installation, the review covered download sources, integrity hashes, versions, and install scripts in the lockfile. The source review focused on the protocol, send path, session storage, QR rendering, and reference implementations. On 8 December 2026, `npm audit` reported zero known vulnerabilities. The review did not independently verify the Rust/WASM build or audit every line of each transitive dependency.

Run the launcher with `--test` or use `npm test` after setup to check offline conversion, local HTTP, and protobuf serialization. The v1.0.0 tests passed on Windows, Apple Silicon, and Intel Mac. Check WhatsApp playback on your phone after linking and confirming a send. [Release test run](https://github.com/TerangStefanus/whatsapp-sound-sticker-studio/actions/runs/47967918130)

Launcher dependencies come from [Node.js](https://nodejs.org/download), [Gyan FFmpeg for Windows](https://github.com/GyanD/codexffmpeg/releases/tag/9.1), [Martin Riedl FFmpeg builds for macOS](https://ffmpeg.martin-riedl.de/), and [the npm registry](https://registry.npmjs.org/).

<details>
<summary>Manual setup for developers</summary>

The launcher reuses compatible Node.js and FFmpeg or downloads pinned builds and verifies their SHA-256 checksums. It installs npm packages from the lockfile with install scripts disabled.

To run from source, use Node.js 24 or newer, FFmpeg with `libwebp_anim` and `libopus`, and FFprobe. From the project folder, run `npm ci --ignore-scripts --no-audit --no-fund`, followed by `npm start`. Set `STUDIO_FFMPEG_DIR` if FFmpeg and FFprobe are outside PATH. On Windows, set `NODE_EXE` if Node.js is outside PATH.

</details>
