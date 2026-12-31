import XCTest
@testable import LpmMobile

/// The card on top of the projects list while the Mac is low on disk space.
@MainActor
final class MacDiskTests: XCTestCase {
    private func disk(_ more: [String: Any] = [:]) -> MacDisk {
        MacDisk(["low": true, "free": 14_200_000_000, "total": 494_000_000_000].merging(more) { $1 })
    }
    private let found: [String: Any] = [
        "comesBack": ["bytes": 37_200_000_000, "groups": [["name": "Build files", "bytes": 24_000_000_000]]],
    ]

    func testItSaysWhatIsFreeAndWhatMakesRoom() {
        let state = disk(found)
        XCTAssertEqual(MacDisk.lowTitle("your Mac"), "Your Mac is low on disk space")
        XCTAssertEqual(state.line(noun: "Mac"),
                       "14.2 GB is free. What comes back by itself makes room for 37.2 GB more.")
        XCTAssertEqual(state.button, "Free 37.2 GB…")
        XCTAssertEqual(state.comesBack?.groups, [.init(name: "Build files", bytes: 24_000_000_000)])
    }

    func testThereIsNoButtonUntilItIsAddedUpOrWithNothingToFree() {
        XCTAssertNil(disk().button)
        XCTAssertEqual(disk().line(noun: "Mac"), "14.2 GB is free. Adding up what comes back by itself…")
        let none = disk(["comesBack": ["bytes": 0, "groups": []]])
        XCTAssertNil(none.button)
        XCTAssertEqual(none.line(noun: "PC"), "14.2 GB is free. Open Disk space on the PC to choose what else can go.")
    }

    func testHowFarItIs() throws {
        let state = disk(["cleaning": ["freed": 9_300_000_000, "of": 37_200_000_000, "name": "web · target"]])
        XCTAssertEqual(try XCTUnwrap(state.cleaning).fraction, 0.25, accuracy: 0.001)
        XCTAssertEqual(state.line(noun: "Mac"), "14.2 GB is free. Freed 9.3 GB of 37.2 GB so far.")
        XCTAssertEqual(state.button, "Show Progress…")
    }

    func testSizesReadAsOnTheMac() {
        XCTAssertEqual(MacDisk.size(2_000_000_000), "2 GB")
        XCTAssertEqual(MacDisk.size(250_000_000), "250 MB")
        XCTAssertEqual(MacDisk.size(494_000_000_000), "494 GB")
    }

    func testATappedNotificationOpensTheSheetOnlyWhileTheDiskIsStillLow() throws {
        let notice = try XCTUnwrap(DiskNotice(payload: ["key": "disk", "low": true, "title": "Studio is low", "body": "b"]))
        let store = DiskStore()
        store.openTapped(notice)
        store.noteReady(features: [LpmClient.diskCleanFeature])
        XCTAssertFalse(store.sheetOpen)
        store.apply(disk(found))
        XCTAssertTrue(store.sheetOpen)
        XCTAssertNil(store.notice)

        store.sheetOpen = false
        store.openTapped(notice)
        store.apply(disk(["low": false]))
        XCTAssertFalse(store.sheetOpen)
        store.apply(disk(found))
        XCTAssertFalse(store.sheetOpen)
    }

    func testAnOlderMacShowsItsOwnWordsWithoutAButton() throws {
        let notice = try XCTUnwrap(DiskNotice(payload: [
            "key": "disk", "title": "Studio is low on disk space", "body": "21 GB is free.",
        ]))
        let store = DiskStore()
        store.openTapped(notice)
        store.noteReady(features: [])
        XCTAssertNil(store.state)
        XCTAssertEqual(store.notice?.body, "21 GB is free.")
        store.closeNotice()
        XCTAssertNil(store.notice)
        XCTAssertNil(DiskNotice(payload: ["key": "disk", "title": "Freed 12 GB on Studio"]))
    }
}
