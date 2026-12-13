import Foundation
import UniformTypeIdentifiers

struct IntakeItem: Codable, Identifiable {
    let id: UUID
    let name: String
    let kind: Kind
    let file: String?
    let text: String?

    enum Kind: String, Codable {
        case video, image, audio, link

        var limit: Int { self == .audio ? 25_000_000 : 100_000_000 }

        init?(type: UTType) {
            if type.conforms(to: .movie) || type.conforms(to: .video) { self = .video }
            else if type.conforms(to: .image) { self = .image }
            else if type.conforms(to: .audio) { self = .audio }
            else { return nil }
        }
    }
}

enum IntakeError: LocalizedError {
    case appGroup, unsupported, tooLarge, empty, corrupt

    var errorDescription: String? {
        switch self {
        case .appGroup: return "Shared storage is unavailable. Open Studio and use Choose file."
        case .unsupported: return "Choose a supported video, image, or audio file."
        case .tooLarge: return "The file exceeds the import size limit."
        case .empty: return "The shared file is empty or unavailable."
        case .corrupt: return "Studio could not open this import."
        }
    }
}

struct IntakeStore {
    let root: URL
    static let groupID = "group.com.soundstickerstudio.app"

    static func shared() throws -> IntakeStore {
        guard let root = FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: groupID) else {
            throw IntakeError.appGroup
        }
        return IntakeStore(root: root.appendingPathComponent("Incoming", isDirectory: true))
    }

    static func local() throws -> IntakeStore {
        let root = try FileManager.default.url(for: .applicationSupportDirectory, in: .userDomainMask,
                                               appropriateFor: nil, create: true)
        return IntakeStore(root: root.appendingPathComponent("Studio imports", isDirectory: true))
    }

    func directory(_ item: IntakeItem) -> URL {
        root.appendingPathComponent(item.id.uuidString, isDirectory: true)
    }

    func mediaURL(_ item: IntakeItem) -> URL? {
        guard let path = item.file, path.range(of: "^source\\.[a-z0-9]{1,8}$", options: .regularExpression) != nil else {
            return nil
        }
        return directory(item).appendingPathComponent(path)
    }

    func items() -> [IntakeItem] {
        let directories = (try? FileManager.default.contentsOfDirectory(at: root, includingPropertiesForKeys: nil)) ?? []
        return directories.compactMap { directory in
            guard let id = UUID(uuidString: directory.lastPathComponent),
                  let data = try? Data(contentsOf: directory.appendingPathComponent("item.json")),
                  let item = try? JSONDecoder().decode(IntakeItem.self, from: data), item.id == id else { return nil }
            return item
        }.sorted { $0.name.localizedStandardCompare($1.name) == .orderedAscending }
    }

    func save(text: String) throws -> IntakeItem {
        let cleaned = String(text.prefix(4096)).trimmingCharacters(in: .whitespacesAndNewlines)
        guard !cleaned.isEmpty else { throw IntakeError.empty }
        let item = IntakeItem(id: UUID(), name: ShareLink.provider(cleaned) ?? "Shared text", kind: .link,
                              file: nil, text: cleaned)
        try write(item, source: nil)
        return item
    }

    func save(source: URL, type: UTType? = nil, name: String? = nil) throws -> IntakeItem {
        let ext = source.pathExtension.lowercased()
        let resolvedType = type ?? UTType(filenameExtension: ext)
        guard let resolvedType, let kind = IntakeItem.Kind(type: resolvedType) else { throw IntakeError.unsupported }
        let suffix = ext.isEmpty ? resolvedType.preferredFilenameExtension ?? "" : ext
        guard suffix.range(of: "^[a-z0-9]{1,8}$", options: .regularExpression) != nil else { throw IntakeError.unsupported }
        let proposed = name?.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
        let display = proposed.isEmpty ? source.lastPathComponent : proposed
        let item = IntakeItem(id: UUID(), name: String(display.prefix(200)), kind: kind,
                              file: "source." + suffix, text: nil)
        try write(item, source: source)
        return item
    }

    func consume(_ item: IntakeItem, from shared: IntakeStore) throws {
        try prepareRoot()
        try FileManager.default.moveItem(at: shared.directory(item), to: directory(item))
    }

    func remove(_ item: IntakeItem) throws {
        try FileManager.default.removeItem(at: directory(item))
    }

    private func write(_ item: IntakeItem, source: URL?) throws {
        try prepareRoot()
        let folder = directory(item)
        try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: false)
        do {
            if let source, let output = mediaURL(item) { try copy(source, into: output, limit: item.kind.limit) }
            try JSONEncoder().encode(item).write(to: folder.appendingPathComponent("item.json"), options: .atomic)
        } catch {
            try? FileManager.default.removeItem(at: folder)
            throw error
        }
    }

    private func prepareRoot() throws {
        try FileManager.default.createDirectory(at: root, withIntermediateDirectories: true)
        var folder = root
        var values = URLResourceValues()
        values.isExcludedFromBackup = true
        try folder.setResourceValues(values)
    }

    private func copy(_ source: URL, into output: URL, limit: Int) throws {
        let input = try FileHandle(forReadingFrom: source)
        defer { try? input.close() }
        guard FileManager.default.createFile(atPath: output.path, contents: nil) else { throw IntakeError.corrupt }
        let target = try FileHandle(forWritingTo: output)
        defer { try? target.close() }
        var total = 0
        while let bytes = try input.read(upToCount: 64 * 1024), !bytes.isEmpty {
            total += bytes.count
            guard total <= limit else { throw IntakeError.tooLarge }
            try target.write(contentsOf: bytes)
        }
        guard total > 0 else { throw IntakeError.empty }
    }
}

enum ShareLink {
    static func provider(_ text: String) -> String? {
        let pattern = #"https://[^\s<>"']+"#
        guard let matches = try? NSRegularExpression(pattern: pattern, options: .caseInsensitive) else { return nil }
        let input = String(text.prefix(4096))
        for result in matches.matches(in: input, range: NSRange(input.startIndex..., in: input)) {
            guard let range = Range(result.range, in: input),
                  let url = URLComponents(string: String(input[range]).trimmingCharacters(in: CharacterSet(charactersIn: "),.!]}"))),
                  url.scheme?.lowercased() == "https", url.user == nil, url.password == nil,
                  url.port == nil || url.port == 443, let host = url.host?.lowercased() else { continue }
            let parts = url.path.split(separator: "/").map(String.init)
            if host == "youtu.be", parts.count == 1, isVideoID(parts[0]) { return "YouTube" }
            if ["youtube.com", "www.youtube.com", "m.youtube.com", "music.youtube.com"].contains(host) {
                if parts.count == 2, parts[0] == "shorts", isVideoID(parts[1]) { return "YouTube Shorts" }
                if parts == ["watch"], isVideoID(url.queryItems?.first(where: { $0.name == "v" })?.value ?? "") { return "YouTube" }
            }
            if ["vm.tiktok.com", "vt.tiktok.com"].contains(host), parts.count == 1,
               parts[0].range(of: "^[a-z0-9_-]+$", options: [.regularExpression, .caseInsensitive]) != nil { return "TikTok" }
            if ["tiktok.com", "www.tiktok.com", "m.tiktok.com"].contains(host),
               url.path.range(of: #"^/(?:@[\w.-]+/video/\d+|t/[\w-]+)/?$"#, options: .regularExpression) != nil { return "TikTok" }
        }
        return nil
    }

    static func instructions(_ text: String) -> String {
        switch provider(text) {
        case "TikTok": return "Use Save video in TikTok if the creator allows it, then choose the saved file."
        case "YouTube", "YouTube Shorts": return "Choose a file you have permission to use. For your own uploads, download from YouTube Studio."
        default: return "Choose a local video, image, or audio file you have permission to use."
        }
    }

    private static func isVideoID(_ value: String) -> Bool {
        value.range(of: "^[A-Za-z0-9_-]{11}$", options: .regularExpression) != nil
    }
}
