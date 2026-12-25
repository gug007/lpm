import XCTest
@testable import LpmMobile

/// Pairing by hand: the line lpm shows, sorted into its fields wherever it was
/// typed. The desktop's manualDetails.test.ts and Android's ManualPairingTest hold
/// the same cases.
final class ManualPairingTests: XCTestCase {
    private func sorted(host: String = "", port: String = "8765", code: String = "") -> ManualPairing {
        ManualPairing(code: code, host: host, port: port).sorted
    }

    private let shown = ManualPairing(code: "0D8B-B028", host: "192.168.1.40", port: "9000")

    func testTheWholeLineIsSortedOutWhereverItWasPasted() {
        for line in ["0D8B-B028 · 192.168.1.40:9000", "  0D8B-B028  ·  192.168.1.40 : 9000  ", "0D8B-B028·192.168.1.40:9000",
                     "0D8B-B028 192.168.1.40:9000", "\n0D8B-B028 · 192.168.1.40:9000\n", "0D8B-B028\n192.168.1.40:9000",
                     "Or enter manually: 0D8B-B028 · 192.168.1.40:9000"] {
            XCTAssertEqual(sorted(host: line), shown, line)
            XCTAssertEqual(sorted(code: line), shown, line)
            XCTAssertNil(sorted(host: line).problem)
        }
    }

    func testAnAddressMayCarryItsPort() {
        XCTAssertEqual(sorted(host: "studio.local:9000", code: "ab12-cd34"),
                       ManualPairing(code: "ab12-cd34", host: "studio.local", port: "9000"))
        XCTAssertEqual(sorted(host: " studio.local : 9000 ").host, "studio.local")
        XCTAssertEqual(sorted(host: "mini-main"), ManualPairing(host: "mini-main", port: "8765"))
        XCTAssertEqual(sorted(host: "studio.local:"), ManualPairing(host: "studio.local", port: "8765"))
        XCTAssertEqual(sorted(host: "studio.local", port: "").portNumber, 8765)
    }

    func testBracketsHoldAnIPv6AddressWithOrWithoutAPort() {
        XCTAssertEqual(sorted(host: "[::1]:9000"), ManualPairing(host: "::1", port: "9000"))
        XCTAssertEqual(sorted(host: "[fe80::1%en0]"), ManualPairing(host: "fe80::1%en0", port: "8765"))
        XCTAssertEqual(sorted(host: "0D8B-B028 · [2001:db8::1]:9000"),
                       ManualPairing(code: "0D8B-B028", host: "2001:db8::1", port: "9000"))
    }

    func testABareIPv6AddressIsLeftWhole() {
        for bare in ["::1", "fe80::1", "2001:db8::1:8766"] {
            XCTAssertEqual(sorted(host: bare), ManualPairing(host: bare, port: "8765"))
            XCTAssertNil(sorted(host: bare).problem)
        }
    }

    func testAPortThatCannotBeOneIsRefusedWithTheReason() {
        for bad in ["0", "70000", "99999", "web"] {
            let reason = "\"\(bad)\" isn't a port. Use a number from 1 to 65535."
            XCTAssertEqual(sorted(host: "192.168.1.40:\(bad)").problem, reason)
            XCTAssertEqual(sorted(host: "[::1]:\(bad)").problem, reason)
            XCTAssertEqual(sorted(host: "0D8B-B028 · 192.168.1.40:\(bad)").problem, reason)
            XCTAssertEqual(sorted(host: "192.168.1.40", port: bad).problem, reason)
        }
        XCTAssertNil(sorted(host: "192.168.1.40", port: "65535").problem)
    }

    func testSortingTwiceChangesNothing() {
        for line in ["0D8B-B028 · 192.168.1.40:9000", "[::1]:9000", "192.168.1.40:0"] {
            XCTAssertEqual(sorted(host: line).sorted, sorted(host: line))
        }
    }

    func testTheCodeIsSentAsLpmComparesIt() {
        XCTAssertEqual(sorted(code: " ab12-cd34 ").cleanCode, "AB12-CD34")
    }
}
