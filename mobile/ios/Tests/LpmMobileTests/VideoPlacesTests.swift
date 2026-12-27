import XCTest
@testable import LpmMobile

/// The desktop's conversation/videoPlace.test.ts.
@MainActor
final class VideoPlacesTests: XCTestCase {
    private var defaults: UserDefaults!
    private let suite = "VideoPlacesTests"

    override func setUp() async throws {
        defaults = UserDefaults(suiteName: suite)
        defaults.removePersistentDomain(forName: suite)
    }

    override func tearDown() async throws { defaults.removePersistentDomain(forName: suite) }

    private func kept() -> VideoPlaces { VideoPlaces(defaults: defaults) }

    func testGoesOnFromWhereAVideoWasLeftNextTimeToo() {
        kept().keep("/m/v.mp4", at: 17.4, of: 48, settled: true)
        XCTAssertEqual(kept().place("/m/v.mp4"), 17.4)
        XCTAssertEqual(kept().place("/m/other.mp4"), 0)
    }

    func testOneBarelyStartedOrFinishedStartsOver() {
        let places = kept()
        places.keep("/m/v.mp4", at: 2, of: 48, settled: true)
        XCTAssertEqual(places.place("/m/v.mp4"), 0)
        places.keep("/m/v.mp4", at: 20, of: 48, settled: true)
        places.keep("/m/v.mp4", at: 46, of: 48, settled: true)
        XCTAssertEqual(places.place("/m/v.mp4"), 0)
        XCTAssertEqual(kept().place("/m/v.mp4"), 0)
    }

    func testAPlayingOneIsWrittenDownEveryFewSeconds() {
        let places = kept()
        places.keep("/m/v.mp4", at: 10, of: 48)
        places.keep("/m/v.mp4", at: 12, of: 48)
        XCTAssertEqual(places.place("/m/v.mp4"), 10)
        places.keep("/m/v.mp4", at: 15, of: 48)
        XCTAssertEqual(places.place("/m/v.mp4"), 15)
        places.keep("/m/v.mp4", at: 16, of: 48, settled: true)
        XCTAssertEqual(places.place("/m/v.mp4"), 16)
    }

    func testKeepsTheLatest() {
        let places = kept()
        for i in 0...100 { places.keep("/m/\(i).mp4", at: 10, of: 48, settled: true) }
        XCTAssertEqual(places.place("/m/0.mp4"), 0)
        XCTAssertEqual(places.place("/m/100.mp4"), 10)
    }

    func testAPlayerThatCantSayItsLengthSaysNothing() {
        let places = kept()
        places.keep("/m/v.mp4", at: 10, of: .nan, settled: true)
        XCTAssertEqual(places.place("/m/v.mp4"), 0)
    }
}
