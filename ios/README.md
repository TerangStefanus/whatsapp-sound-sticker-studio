# Sound Sticker Studio for iOS

This development build provides a native file picker, local media preview, a video trim and MP4 export flow, and a Share Extension for importing one file or recognizing a TikTok or YouTube link. After a share completes, open Studio and choose the item under **Shared with Studio**. The editor reads the local copy. URL recognition does not contact the provider.

## Simulator download on Mac

Sign in to GitHub and open a successful run in **Verify iOS preview**. At the bottom, select **Artifacts → iOS-Simulator-preview**, which is available for seven days from the run. Extract the outer ZIP and then `Sound-Sticker-Studio-iOS-Simulator.zip` to get `Studio.app`. With an iOS 17 or newer simulator booted in Xcode, run `xcrun simctl install booted /path/to/Studio.app` with the extracted path and open **Sound Sticker Studio** on the simulator's Home Screen. [iOS build runs](https://github.com/TerangStefanus/whatsapp-sound-sticker-studio/actions/workflows/ios-preview.yml?query=branch%3Aandroid-rust-preview)

To build from source on a Mac with Xcode and XcodeGen, run `xcodegen generate` in this directory, open `SoundStickerStudio.xcodeproj`, then choose the `Studio` scheme and an iPhone simulator.

## Physical iPhone

For the app with Share Extension, configure the same Apple Developer team on both targets and register an App Group so the extension and app can use the same container. The simulator ZIP is compiled for Simulator and cannot install on an iPhone. Device testing needs a signed build. Distribution through TestFlight also needs an approved Apple Developer Program team and App Store Connect setup. [Apple signing and distribution](https://developer.apple.com/documentation/xcode/distribution)

WhatsApp pack export and WebP/Opus sticker rendering remain separate milestones. This build uses Apple's media playback and MP4 export APIs. It does not share the Termux or Node runtime used by the Android preview.

The bundled test fixture is a synthetic color pattern with a sine tone. To regenerate it from this directory, run `ffmpeg -f lavfi -i testsrc2=size=96x96:rate=12 -f lavfi -i sine=frequency=440:sample_rate=48000 -t 2 -c:v libx264 -pix_fmt yuv420p -c:a aac -b:a 32k -movflags +faststart Tests/tone-and-color.mp4`.
