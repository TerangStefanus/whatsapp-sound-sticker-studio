# Android preview

The APK uses Android WebView for the editor. The bundled Node.js and FFmpeg processes run on Android, and the app starts the local Studio itself. The APK does not need Termux, Chrome, or a PC to run. The Android file picker provides access to the selected clip.

Drag the crop box to move it, or drag a corner to resize it. Select **Render preview** and wait for the sticker to appear. Studio accepts Indonesian mobile numbers starting with `08` or `8`. For other countries, use the full international number. After you link once through **WhatsApp → Linked devices**, the APK stores its own credentials on your phone and tries to reconnect when you reopen it.

Windows build prerequisites are Node.js 24, Rust with the `wasm32-unknown-unknown` target, Git for Windows (GnuPG), JDK 17, Android API 36, Build Tools 36.0.0, and this repository's installed lockfile dependencies. Use a separate APK per architecture to keep downloads smaller.

```powershell
$env:STUDIO_GPG = Join-Path (Split-Path (Split-Path (Get-Command git).Source)) 'usr/bin/gpg.exe'
cargo build --release --manifest-path rust-media/Cargo.toml --target wasm32-unknown-unknown --target-dir .runtime/rust-media
node android/runtime.mjs .runtime/apk x86_64 arm64-v8a
.\android\build.ps1 -Abi x86_64
.\android\build.ps1 -Abi arm64-v8a
```

The build writes preview APKs to `dist`. The build scripts expect the SDK and JDK under `%LOCALAPPDATA%\Android\StudioToolchain` by default. The preview signing key is generated under the ignored `.runtime` directory. Retain that key to install updates over a prior local build.

The runtime binaries come from the official Termux package repository. The build verifies the signed repository index and package SHA-256 hashes. Each APK includes the package versions, checksums, and notices available in the archives. Review runtime redistribution obligations before publishing an APK.
