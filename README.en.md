# Sound Sticker Studio

[Bahasa Indonesia](README.md) · **English**

<img src="public/studio-icon-192.png" alt="Sound Sticker Studio icon" width="96">

A local app for Windows and macOS. Turn a video or image into a sound sticker and send it as one native WhatsApp sticker to your own **Message Yourself** chat.

## Download and open

Open the [releases page](https://github.com/TerangStefanus/whatsapp-sound-sticker-studio/releases/latest) and choose the ZIP for your computer under **Assets**. Sign in with an account that has access to this private repository.

### Windows (x64)

1. Download the [Windows ZIP](https://github.com/TerangStefanus/whatsapp-sound-sticker-studio/releases/latest/download/Sound-Sticker-Studio-Windows-x64.zip).
2. In **Downloads**, right-click the ZIP → **Extract All…** → **Extract**. [Microsoft ZIP guide](https://support.microsoft.com/en-us/windows/experience/storage-filemanagement/zip-and-unzip-files)
3. Open the extracted folder and double-click the **Sound Sticker Studio** icon. The file is named **Sound Sticker Studio.exe**. Keep the other files in the same folder so the app can open again.
4. For a desktop shortcut, right-click the app and choose **Show more options → Send to → Desktop (create shortcut)**.

#### If Studio does not open on Windows

- **You double-clicked and can't see the window:** press **Alt+Tab** and look for **Sound Sticker Studio**. If it is still setting up, leave the window open until setup finishes.
- **“The Studio port is already in use”:** if an older copy of Studio is open, finish any edits in that window. Then close its app or launcher window and try opening Studio again.
- **“An Application Control policy has blocked this file”:** Windows blocked the EXE from the release ZIP. The EXE is unsigned. Keep your Windows security settings enabled. On a work or school PC, ask the device administrator for help. [Microsoft's Application Control guide](https://learn.microsoft.com/en-us/windows/security/application-security/application-control/app-control-for-business/)

**If the EXE is blocked**, you can use the **browser edition** if Windows allows its launcher.

1. Download [Sound-Sticker-Studio.zip](https://github.com/TerangStefanus/whatsapp-sound-sticker-studio/releases/latest/download/Sound-Sticker-Studio.zip).
2. Right-click the ZIP → **Extract All…** → **Extract**. Open the extracted folder and double-click **Start Studio.cmd**.
3. Wait for Studio to open in your browser. If a tab does not open after setup, visit [the local Studio](http://127.0.0.1:48761/). Keep the launcher window open while using Studio.
4. If Windows also blocks the launcher, note the message and ask your device administrator for help.

### Mac (Apple Silicon and Intel)

1. Open ** → About This Mac**. If it shows an Apple **Chip**, download the [Apple Silicon ZIP](https://github.com/TerangStefanus/whatsapp-sound-sticker-studio/releases/latest/download/Sound-Sticker-Studio-Mac-Apple-Silicon.zip). If it shows an Intel **Processor**, download the [Intel Mac ZIP](https://github.com/TerangStefanus/whatsapp-sound-sticker-studio/releases/latest/download/Sound-Sticker-Studio-Mac-Intel.zip).
2. In **Downloads**, double-click the ZIP and open the extracted folder.
3. Double-click the **Sound Sticker Studio** icon. You can drag **Sound Sticker Studio.app** into **Applications**. Once the app opens, choose **Options → Keep in Dock** on its Dock icon to keep the shortcut.

<details>
<summary>If your Mac won't open the app</summary>

This build is not notarized by Apple, so macOS may require one-time approval. If you trust the ZIP you downloaded from this private repository, try opening the app, then use **System Settings → Privacy & Security → Open Anyway** and select **Open**. [Apple guide](https://support.apple.com/en-us/102445)

</details>

### After Studio opens

Studio opens in its own window. It automatically downloads the video tools on the first launch if they are missing. Preview and conversion can then run offline. Linking a WhatsApp account and sending stickers require internet access.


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

The desktop app uses [Electron](https://www.electronjs.org/). When suitable video tools are missing, Studio uses [Gyan FFmpeg for Windows](https://github.com/GyanD/codexffmpeg/releases/tag/9.1) or [Martin Riedl FFmpeg for macOS](https://ffmpeg.martin-riedl.de/).

<details>
<summary>Manual setup for developers</summary>

For the browser edition, download `Sound-Sticker-Studio.zip`, then click **Start Studio.cmd** or **Start Studio.command**. This launcher verifies the checksums of its Node.js and FFmpeg downloads and installs packages from the lockfile with install scripts disabled.

To run from source, use Node.js 24 or newer, FFmpeg with `libwebp_anim` and `libopus`, and FFprobe. From the project folder, run `npm ci --ignore-scripts --no-audit --no-fund`, followed by `npm start`. Set `STUDIO_FFMPEG_DIR` if FFmpeg and FFprobe are outside PATH. On Windows, set `NODE_EXE` if Node.js is outside PATH.

</details>
