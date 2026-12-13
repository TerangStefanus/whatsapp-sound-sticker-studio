import AVFoundation
import XCTest
@testable import Studio

final class ClipExportTests: XCTestCase {
    func testTrimsLocalVideoAndKeepsItsAudioTrack() async throws {
        let fixture = try XCTUnwrap(Bundle(for: Self.self).url(forResource: "tone-and-color", withExtension: "mp4"))
        let range = CMTimeRange(start: CMTime(value: 1, timescale: 2), duration: CMTime(value: 1, timescale: 1))
        let output = try await ClipExport.trim(fixture, range: range)
        defer { try? FileManager.default.removeItem(at: output) }

        let asset = AVURLAsset(url: output)
        let duration = try await asset.load(.duration)
        let video = try await asset.loadTracks(withMediaType: .video)
        let audio = try await asset.loadTracks(withMediaType: .audio)
        XCTAssertEqual(duration.seconds, 1, accuracy: 0.15)
        XCTAssertEqual(video.count, 1)
        XCTAssertEqual(audio.count, 1)
    }
}
