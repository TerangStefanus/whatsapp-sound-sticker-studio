# Sound Sticker Studio

A private Windows web app for turning a local clip into one native WhatsApp sound sticker and sending it to your own **Message Yourself** chat.

## Download and open

1. Download `Sound-Sticker-Studio.zip` from the latest release in this private repository and extract the entire folder.
2. Double-click **Start Studio.cmd** on Windows or **Start Studio.command** on macOS. The Windows launcher supports x64. The macOS launcher supports Apple Silicon and Intel. If a macOS unzip tool drops the executable bit, run `chmod +x 'Start Studio.command'` inside the extracted folder, then open it again. The launchers are scripts distributed without a publisher signature.
3. The first launch needs internet for dependencies. The launcher reuses a suitable Node.js and FFmpeg on your machine or downloads pinned builds and checks their SHA-256 hashes. It installs the locked npm packages with lifecycle scripts disabled. Later starts reuse those files.
4. The launcher opens [the local Studio](http://127.0.0.1:48761/). Leave the launcher window open while using it. Press Ctrl+C there to stop the server.

### App shortcut

While Studio is open, use **Install Studio** or the browser's install option in Chrome or Edge. In Safari on macOS Sonoma or newer, use **File → Add to Dock**. This gives Studio its own window and icon. The launcher still starts the local server after a reboot or shutdown. The shortcut opens the existing local server.

For manual setup, use Node.js 24 or newer, FFmpeg with `libwebp_anim` and `libopus`, and FFprobe. Run `npm ci --ignore-scripts --no-audit --no-fund` followed by `npm start`. Set `STUDIO_FFMPEG_DIR` if both FFmpeg executables are outside PATH, or `NODE_EXE` on Windows if Node is outside PATH.

The app accepts MP4, MOV, WebM, GIF, PNG, JPEG, WebP (still), and BMP. For animation, use a video or GIF.

## Create and send

1. Drop a local file. The studio suggests a square crop using visual edges and motion. Drag on the frame or adjust the position and zoom sliders. **Auto focus** recalculates the crop for the selected trim. For scenes with several subjects or a busy background, adjust the crop manually.
2. Enter the start and end times and render. The app uses the video's original audio for the selected time range. For an image or other silent source, add a local WAV, MP3, Ogg/Opus, FLAC, M4A, or AAC file. Added audio starts at its beginning. Short audio is padded to fit.
3. Check the animation and listen in the preview. The Studio limits clips to 10 seconds and each attachment to 950,000 bytes. These are Studio settings. Encoding may lower frame rate and quality to fit.
4. Click **Connect**. On the phone, open **WhatsApp → Linked devices → Link a device** and scan the QR shown in the Studio. Use **Enlarge QR** for a larger code with a wider white border. If a code expires, click **Connect** again. The app derives the destination from the authenticated account and exposes no recipient field.
5. Click **Send to Message Yourself**, then click **Send sound sticker** in the confirmation dialog. Open Message Yourself on the phone and tap the received sticker to verify playback.

**Disconnect** closes the network connection and keeps local credentials for reconnection. **Delete session** disconnects and removes credentials and backups from this PC. Remove the linked device in WhatsApp as well when you want to revoke it from your account.

## Data handling

Only `127.0.0.1:48761` listens. The app checks the request origin, the Host header, and a per-process token on sensitive routes. QR rendering, cropping, and conversion all run locally. Temporary files go in the Windows temporary directory and are removed on clear, source replacement, or orderly shutdown. A forced termination can leave a `sound-sticker-*` temp folder. Media are sent to WhatsApp only after explicit confirmation.

Local credentials and Signal session keys live outside the project, in `%LOCALAPPDATA%\SoundStickerStudio\auth` on Windows or `~/Library/Application Support/SoundStickerStudio/auth` on macOS. The Studio disables history sync, skips initial queries and ignores other chats in Baileys. It has no message, contact, or history store. WhatsApp itself may still deliver protocol traffic to any linked device. The Studio connects to WhatsApp for linking and sending. It includes no conversion service, analytics, or telemetry integration.

## Protocol and dependency review

- [alkhrzmy/wa-sound-sticker](https://github.com/alkhrzmy/wa-sound-sticker) documents the sound hash in WebP EXIF tag `0x5741` and the message shape. The Studio implements the format locally and has no URL audio input or bridge.
- [raditted/whatsapp-sound-sticker](https://github.com/raditted/whatsapp-sound-sticker) demonstrates the two-pass Opus conversion used for mobile playback. Its bot, message intake, reactions, and install-time schema modifications are outside the Studio.
- [Baileys issue #2932](https://github.com/WhiskeySockets/Baileys/issues/2932) describes the fields absent from the older schema. The locked Baileys 7.1.1 and protococktail 2.1057646942.0 encode the fields natively. The app verifies the bytes for `134 → 1 → 26 → 26`, including Baileys' own-device envelope. Its message object supplies an inherited sticker property for Baileys' media classifier. The serialized protobuf contains only the native sound-sticker field.
- Before installing, the dependency review inspected the lockfile's source URLs, integrity hashes, versions and install scripts, and examined the protocol, socket send path, auth storage, QR renderer/package, and reference implementations. The npm advisory check returned zero known vulnerabilities on 8 December 2026. This was a targeted review of the exercised paths and metadata. It did not independently verify the Rust/WASM build or every line of every transitive package.

Run the launcher with `--test` or run `npm test` after setup for offline conversion, local HTTP and protocol checks. GitHub Actions runs the launcher tests on Windows, Apple Silicon and Intel. The client playback check requires a paired phone and a confirmed send.

Launcher downloads come from [Node.js](https://nodejs.org/download), [Gyan FFmpeg for Windows](https://github.com/GyanD/codexffmpeg/releases/tag/9.1), [the FFmpeg builds for macOS](https://github.com/vanloctech/ffmpeg-macos/releases/tag/ffmpeg-2026.06.11), and [the npm registry](https://registry.npmjs.org/).
