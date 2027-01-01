import WebKit
import XCTest
@testable import LpmMobile

@MainActor
final class PreviewTextHandleTests: XCTestCase {
    func testFindGoesFromTheSourceToTheRenderedPage() {
        let handle = PreviewTextHandle()
        XCTAssertNil(handle.findInteraction)
        let code = UITextView()
        code.isFindInteractionEnabled = true
        handle.attach(code)
        XCTAssertIdentical(handle.findInteraction, code.findInteraction)

        let page = WKWebView()
        page.isFindInteractionEnabled = true
        handle.attach(page)
        handle.detach(code)
        XCTAssertTrue(handle.attached)
        XCTAssertNotNil(handle.findInteraction)
        XCTAssertIdentical(handle.findInteraction, page.findInteraction)

        handle.detach(page)
        XCTAssertFalse(handle.attached)
        XCTAssertNil(handle.findInteraction)
    }
}
