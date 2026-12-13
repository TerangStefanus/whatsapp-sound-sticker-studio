import Foundation
import XCTest
@testable import Studio

final class IntakeTests: XCTestCase {
    func testRecognizesSupportedVideoLinksWithoutFetchingThem() {
        XCTAssertEqual(ShareLink.provider("Check https://youtube.com/shorts/L6FfPEcJMHg?si=example)"), "YouTube Shorts")
        XCTAssertEqual(ShareLink.provider("https://youtu.be/L6FfPEcJMHg"), "YouTube")
        XCTAssertEqual(ShareLink.provider("https://vm.tiktok.com/Zexample/"), "TikTok")
        XCTAssertNil(ShareLink.provider("https://youtube.com.fake.example/shorts/L6FfPEcJMHg"))
        XCTAssertNil(ShareLink.provider("https://abc@youtu.be/L6FfPEcJMHg"))
    }

    func testFileCanMoveFromShareInboxToLocalStoreWithoutChangingBytes() throws {
        let root = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        try FileManager.default.createDirectory(at: root, withIntermediateDirectories: true)
        defer { try? FileManager.default.removeItem(at: root) }
        let source = root.appendingPathComponent("fixture.mp4")
        let bytes = Data([11, 22, 33])
        try bytes.write(to: source)
        let inbox = IntakeStore(root: root.appendingPathComponent("inbox"))
        let local = IntakeStore(root: root.appendingPathComponent("local"))
        let item = try inbox.save(source: source)
        XCTAssertEqual(inbox.items().map(\.id), [item.id])
        try local.consume(item, from: inbox)
        XCTAssertTrue(inbox.items().isEmpty)
        XCTAssertEqual(local.items().map(\.id), [item.id])
        XCTAssertEqual(try Data(contentsOf: XCTUnwrap(local.mediaURL(item))), bytes)
        try local.remove(item)
        XCTAssertTrue(local.items().isEmpty)
    }

    func testEmptySourceDoesNotLeaveAnInboxItem() throws {
        let root = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        try FileManager.default.createDirectory(at: root, withIntermediateDirectories: true)
        defer { try? FileManager.default.removeItem(at: root) }
        let source = root.appendingPathComponent("empty.mp4")
        try Data().write(to: source)
        let store = IntakeStore(root: root.appendingPathComponent("inbox"))
        XCTAssertThrowsError(try store.save(source: source))
        XCTAssertTrue(store.items().isEmpty)
    }

    func testHostCanReadAnItemInTheAppGroup() throws {
        let inbox = try IntakeStore.shared()
        let local = try IntakeStore.local()
        let text = "https://youtube.com/shorts/L6FfPEcJMHg"
        let item = try inbox.save(text: text)
        defer {
            try? inbox.remove(item)
            try? local.remove(item)
        }
        XCTAssertTrue(inbox.items().contains { $0.id == item.id })
        try local.consume(item, from: inbox)
        XCTAssertEqual(local.items().first { $0.id == item.id }?.text, text)
    }
}
