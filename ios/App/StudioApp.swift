import AVKit
import SwiftUI
import UniformTypeIdentifiers

@main
struct StudioApp: App {
    var body: some Scene {
        WindowGroup { StudioHome() }
    }
}

struct StudioHome: View {
    @Environment(\.scenePhase) private var phase
    @State private var localItems: [IntakeItem] = []
    @State private var sharedItems: [IntakeItem] = []
    @State private var choosingFile = false
    @State private var importing = false
    @State private var link = ""
    @State private var status = ""
    @State private var selected: IntakeItem?

    var body: some View {
        NavigationStack {
            List {
                Section {
                    Button("Choose file", systemImage: "folder") { choosingFile = true }
                        .disabled(importing)
                    DisclosureGroup("Check a shared link") {
                        TextField("TikTok or YouTube link", text: $link, axis: .vertical)
                            .textInputAutocapitalization(.never)
                            .autocorrectionDisabled()
                        Button("Check link") { status = ShareLink.instructions(link) }
                    }
                    if !status.isEmpty { Text(status).foregroundStyle(.secondary) }
                }
                if !sharedItems.isEmpty {
                    Section("Shared with Studio") {
                        ForEach(sharedItems) { item in
                            Button(item.name) { accept(item) }
                                .swipeActions { Button("Remove", role: .destructive) { remove(item, shared: true) } }
                        }
                    }
                }
                Section("Local media") {
                    if localItems.isEmpty { Text("Choose a file or share one from another app.").foregroundStyle(.secondary) }
                    ForEach(localItems) { item in
                        Button(item.name) { selected = item }
                            .swipeActions { Button("Remove", role: .destructive) { remove(item, shared: false) } }
                    }
                }
            }
            .navigationTitle("Sound Sticker Studio")
            .fileImporter(isPresented: $choosingFile, allowedContentTypes: [.movie, .image, .audio]) { result in
                switch result {
                case .success(let url): importFile(url)
                case .failure: status = "Could not open the file picker."
                }
            }
            .sheet(item: $selected, onDismiss: refresh) { item in
                NavigationStack {
                    MediaPreview(item: item, url: (try? IntakeStore.local())?.mediaURL(item))
                        .toolbar { ToolbarItem(placement: .cancellationAction) { Button("Done") { selected = nil } } }
                }
            }
        }
        .onAppear(perform: refresh)
        .onChange(of: phase) { _, newPhase in if newPhase == .active { refresh() } }
    }

    private func refresh() {
        localItems = (try? IntakeStore.local().items()) ?? []
        sharedItems = (try? IntakeStore.shared().items()) ?? []
    }

    private func importFile(_ url: URL) {
        importing = true
        status = "Importing file…"
        Task {
            defer { importing = false; refresh() }
            do {
                selected = try await Task.detached(priority: .userInitiated) {
                    let granted = url.startAccessingSecurityScopedResource()
                    defer { if granted { url.stopAccessingSecurityScopedResource() } }
                    return try IntakeStore.local().save(source: url)
                }.value
                status = ""
            } catch {
                status = (error as? IntakeError)?.errorDescription ?? "Could not import this file."
            }
        }
    }

    private func accept(_ item: IntakeItem) {
        do {
            try IntakeStore.local().consume(item, from: IntakeStore.shared())
            selected = item
            refresh()
        } catch { status = "Could not open this share. Try sharing again." }
    }

    private func remove(_ item: IntakeItem, shared: Bool) {
        do {
            let store = shared ? try IntakeStore.shared() : try IntakeStore.local()
            try store.remove(item)
            refresh()
        } catch { status = "Could not remove this item." }
    }
}

struct MediaPreview: View {
    let item: IntakeItem
    let url: URL?
    @State private var player: AVPlayer?
    @State private var image: UIImage?
    @State private var duration: Double = 0
    @State private var start = 0.0
    @State private var end = 0.0
    @State private var rendering = false
    @State private var exported: URL?
    @State private var message = ""

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                if item.kind == .link { Text(ShareLink.instructions(item.text ?? "")) }
                if let image { Image(uiImage: image).resizable().scaledToFit() }
                if let player { VideoPlayer(player: player).frame(height: item.kind == .audio ? 100 : 270) }
                if item.kind == .video, duration >= 0.2 {
                    Text("Start: \(start, format: .number.precision(.fractionLength(2))) s")
                    Slider(value: $start, in: 0...max(0.2, duration), onEditingChanged: { editing in
                        if !editing { start = min(start, end - 0.2) }
                    }).accessibilityLabel("Trim start")
                    Text("End: \(end, format: .number.precision(.fractionLength(2))) s")
                    Slider(value: $end, in: 0...max(0.2, duration), onEditingChanged: { editing in
                        if !editing { end = max(end, start + 0.2) }
                    }).accessibilityLabel("Trim end")
                    Button("Export trimmed MP4") { trim() }
                        .disabled(rendering || end - start < 0.19)
                    if let exported { ShareLinkView(url: exported) }
                }
                if !message.isEmpty { Text(message).foregroundStyle(.secondary) }
            }.padding()
        }
        .navigationTitle(item.name)
        .navigationBarTitleDisplayMode(.inline)
        .task {
            guard let url else { return }
            if item.kind == .image {
                image = UIImage(contentsOfFile: url.path)
                if image == nil { message = "Could not preview this image." }
                return
            }
            let asset = AVURLAsset(url: url)
            do {
                guard try await asset.load(.isPlayable) else { throw IntakeError.corrupt }
                player = AVPlayer(playerItem: AVPlayerItem(asset: asset))
                let seconds = try await asset.load(.duration).seconds
                if seconds.isFinite, seconds > 0 { duration = seconds; end = seconds }
            } catch { message = "Could not preview this media." }
        }
        .onDisappear { player?.pause() }
    }

    private func trim() {
        guard let url, end <= duration, start >= 0, end - start >= 0.19 else { return }
        rendering = true
        exported = nil
        message = "Exporting on this device…"
        let range = CMTimeRange(start: CMTime(seconds: start, preferredTimescale: 600),
                                end: CMTime(seconds: end, preferredTimescale: 600))
        Task {
            defer { rendering = false }
            do {
                exported = try await ClipExport.trim(url, range: range)
                message = "Export ready."
            } catch { message = "Could not export this clip." }
        }
    }

}

enum ClipExport {
    static func trim(_ input: URL, range: CMTimeRange) async throws -> URL {
        guard let exporter = AVAssetExportSession(asset: AVURLAsset(url: input), presetName: AVAssetExportPresetMediumQuality),
              exporter.supportedFileTypes.contains(.mp4) else { throw IntakeError.unsupported }
        let output = FileManager.default.temporaryDirectory.appendingPathComponent("studio-\(UUID()).mp4")
        exporter.outputURL = output
        exporter.outputFileType = .mp4
        exporter.timeRange = range
        do {
            try await withCheckedThrowingContinuation { (result: CheckedContinuation<Void, Error>) in
                exporter.exportAsynchronously {
                    if exporter.status == .completed { result.resume() }
                    else { result.resume(throwing: exporter.error ?? IntakeError.corrupt) }
                }
            }
        } catch {
            try? FileManager.default.removeItem(at: output)
            throw error
        }
        return output
    }
}

struct ShareLinkView: View {
    let url: URL
    var body: some View { SwiftUI.ShareLink(item: url) { Label("Share MP4", systemImage: "square.and.arrow.up") } }
}
