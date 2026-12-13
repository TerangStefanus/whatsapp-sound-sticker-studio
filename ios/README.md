# Sound Sticker Studio for iOS

This development build provides a native file picker, local media preview, a video trim and MP4 export flow, and a Share Extension for importing one file or recognizing a TikTok or YouTube link. After a share completes, open Studio and choose the item under **Shared with Studio**. The editor reads the local copy. URL recognition does not contact the provider.

On a Mac with Xcode and XcodeGen, run `xcodegen generate` in this directory, then open `SoundStickerStudio.xcodeproj`, choose the `Studio` scheme, and run it. For a signed device build, configure a development team on both targets and register `group.com.soundstickerstudio.app` so the extension and app can use the same container. The CI artifact targets the iOS Simulator. A signed iPhone build and TestFlight distribution require separate setup and approval.

WhatsApp pack export and WebP/Opus sticker rendering remain separate milestones. This build uses Apple's media playback and MP4 export APIs. It does not share the Termux or Node runtime used by the Android preview.
