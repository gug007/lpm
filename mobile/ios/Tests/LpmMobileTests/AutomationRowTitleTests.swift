import SwiftUI
import XCTest
@testable import LpmMobile

/// The name stays whole: the project goes under it once they don't fit on one line.
@MainActor
final class AutomationRowTitleTests: XCTestCase {
    private func height(_ name: String, scope: String, width: CGFloat) -> CGFloat {
        let job = AutomationJob(["id": "bump", "label": name, "valid": true, "enabled": true])
        let view = AutomationRowTitle(job: job, scope: scope).frame(width: width, alignment: .leading)
        return UIHostingController(rootView: view)
            .sizeThatFits(in: CGSize(width: width, height: .greatestFiniteMagnitude)).height
    }

    func testTheProjectSharesTheLineOnlyWhenBothFit() {
        let line = height("Nightly dependency bump", scope: "", width: 320)
        let roomy = height("Nightly dependency bump", scope: "saas-app", width: 320)
        let tight = height("Nightly dependency bump", scope: "saas-app", width: 210)
        XCTAssertEqual(roomy, line, accuracy: 1)
        XCTAssertGreaterThan(tight, line + 10)
        XCTAssertLessThan(tight, line * 2.5)
    }

    func testANameTooLongForTheLineTakesTwo() {
        let line = height("Nightly", scope: "", width: 150)
        let two = height("Nightly dependency bump", scope: "", width: 150)
        XCTAssertGreaterThan(two, line * 1.7)
        let cut = height("Nightly dependency bump for every project in the shop", scope: "", width: 150)
        XCTAssertEqual(cut, two, accuracy: 1)
    }
}
