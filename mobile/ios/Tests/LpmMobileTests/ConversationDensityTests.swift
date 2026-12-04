import SwiftUI
import XCTest
@testable import LpmMobile

/// The compact chat's switch, as the views read it: unset, or a value this version
/// doesn't know, is compact; only "comfortable" gives the cards.
final class ConversationDensityTests: XCTestCase {
    private let suite = "ConversationDensityTests"

    override func tearDown() {
        UserDefaults().removePersistentDomain(forName: suite)
        super.tearDown()
    }

    private func stored(_ raw: String?) -> ConversationDensity {
        let defaults = UserDefaults(suiteName: suite)!
        defaults.removePersistentDomain(forName: suite)
        if let raw { defaults.set(raw, forKey: ConversationDensity.storageKey) }
        return AppStorage(wrappedValue: ConversationDensity.standard, ConversationDensity.storageKey,
                          store: defaults).wrappedValue
    }

    func testIsCompactUnlessComfortableWasPicked() {
        XCTAssertEqual(ConversationDensity.standard, .compact)
        XCTAssertEqual(stored(nil), .compact)
        XCTAssertEqual(stored(""), .compact)
        XCTAssertEqual(stored("dense"), .compact)
        XCTAssertEqual(stored("compact"), .compact)
        XCTAssertEqual(stored("comfortable"), .comfortable)
    }

    func testKeepsTheDesktopsNamesAndKey() {
        XCTAssertEqual(ConversationDensity.storageKey, "conversation.density")
        XCTAssertEqual(ConversationDensity.allCases.map(\.rawValue), ["comfortable", "compact"])
        XCTAssertEqual(ConversationDensity.allCases.map(\.label), ["Comfortable", "Compact"])
    }
}
