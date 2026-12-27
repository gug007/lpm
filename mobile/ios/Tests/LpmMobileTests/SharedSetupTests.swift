import XCTest
@testable import LpmMobile

/// What an empty shared file can start from.
final class SharedSetupTests: XCTestCase {
    private func start(_ setup: String) -> SharedStart? {
        guard case .readConfig(_, _, _, _, let shared, _) = Wire.Inbound.parse(
            #"{"t": "readConfig", "ok": true, "project": "shop", "layer": "repo", "content": "", "available": true\#(setup)}"#)
        else { return nil }
        return shared
    }

    func testNamesTheVariablesLeftOut() throws {
        let one = try XCTUnwrap(start(#", "setup": {"yaml": "services: {}\n", "leftOut": [{"owner": "web", "names": ["KEY"]}]}"#)?.setup)
        XCTAssertEqual(one.yaml, "services: {}\n")
        XCTAssertEqual(one.leftOutText, "1 variable was left out, as anyone with the code could read its value: KEY of web.")
        let more = try XCTUnwrap(start(#"""
            , "setup": {"yaml": "a", "leftOut": [{"owner": "web", "names": ["A", "B"]}, {"owner": "api", "names": ["C"]}]}
            """#)?.setup)
        XCTAssertEqual(more.leftOutText,
                       "3 variables were left out, as anyone with the code could read their values: A and B of web; C of api.")
    }

    func testTellsNothingToCopyFromAMacThatDoesntSay() {
        XCTAssertNotNil(start(#", "setup": null"#))
        XCTAssertNil(start(#", "setup": null"#)?.setup)
        XCTAssertNil(start(""))
        XCTAssertNil(start(#", "setup": {"yaml": "a", "leftOut": []}"#)?.setup?.leftOutText)
    }
}
