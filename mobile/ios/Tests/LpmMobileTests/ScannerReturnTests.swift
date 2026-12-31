import XCTest
@testable import LpmMobile

final class ScannerReturnTests: XCTestCase {
    private var defaults: UserDefaults!

    override func setUp() {
        defaults = UserDefaults(suiteName: "ScannerReturnTests")
        defaults.removePersistentDomain(forName: "ScannerReturnTests")
    }

    func testTheScannerOpensAgainOnceWhereItWas() {
        let kept = ScannerReturn(adding: true, repairMacId: UUID(), localOnly: true)
        kept.keep(in: defaults)
        XCTAssertEqual(ScannerReturn.take(cameraAllowed: true, from: defaults), kept)
        XCTAssertNil(ScannerReturn.take(cameraAllowed: true, from: defaults))
    }

    func testItStaysClosedWithTheCameraStillOffOrMuchLater() {
        ScannerReturn().keep(in: defaults)
        XCTAssertNil(ScannerReturn.take(cameraAllowed: false, from: defaults))

        ScannerReturn().keep(in: defaults)
        XCTAssertNil(ScannerReturn.take(cameraAllowed: true, now: Date().addingTimeInterval(601), from: defaults))
    }
}
