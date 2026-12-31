import XCTest
@testable import LpmMobile

@MainActor
final class ListFoldsTests: XCTestCase {
    private var defaults: UserDefaults!
    private let suite = "ListFoldsTests"
    private let studio = UUID(), mini = UUID()

    override func setUp() async throws {
        defaults = UserDefaults(suiteName: suite)
        defaults.removePersistentDomain(forName: suite)
    }

    override func tearDown() async throws { defaults.removePersistentDomain(forName: suite) }

    func testAFolderStaysAsItWasLeftOnItsOwnMac() {
        let folds = ListFolds(defaults: defaults)
        folds.set("work", open: false, on: studio, saved: [studio, mini])
        folds.set("work", open: true, on: mini, saved: [studio, mini])

        let reopened = ListFolds(defaults: defaults)
        XCTAssertEqual(reopened.isOpen("work", on: studio), false)
        XCTAssertEqual(reopened.isOpen("work", on: mini), true)
        XCTAssertNil(reopened.isOpen("play", on: studio))
        XCTAssertNil(reopened.isOpen("work", on: nil))
    }

    func testDemoModeAndRemovedMacsLeaveNothingBehind() {
        let folds = ListFolds(defaults: defaults)
        folds.set("work", open: false, on: UUID(), saved: [])
        XCTAssertNil(defaults.dictionary(forKey: "lpm.listFolds"))

        folds.set("work", open: false, on: studio, saved: [studio, mini])
        folds.set("work", open: false, on: mini, saved: [mini])
        XCTAssertNil(ListFolds(defaults: defaults).isOpen("work", on: studio))
    }
}
