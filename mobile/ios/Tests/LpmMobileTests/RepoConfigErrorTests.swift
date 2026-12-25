import XCTest
@testable import LpmMobile

/// A repo's .lpm.yml that doesn't load: what the phone reads and says.
final class RepoConfigErrorTests: XCTestCase {
    private func project(_ json: String) throws -> Project {
        Project(try XCTUnwrap(JSONSerialization.jsonObject(with: Data(json.utf8)) as? [String: Any]))
    }

    func testSaysWhatIsMissing() throws {
        let all = try project(#"{"name": "shop", "repoConfigError": {"error": "bad (line 6)", "actions": false}}"#)
        XCTAssertEqual(all.repoConfigError?.error, "bad (line 6)")
        XCTAssertEqual(all.repoConfigError?.title,
                       "This repo's .lpm.yml doesn't load, so its services and actions are missing.")
        let some = try project(#"{"name": "shop", "repoConfigError": {"error": "bad", "actions": true}}"#)
        XCTAssertEqual(some.repoConfigError?.title,
                       "This repo's .lpm.yml doesn't load, so its services and profiles are missing.")
    }

    func testAFileThatLoadsAndAnOlderMacSayNothing() throws {
        XCTAssertNil(try project(#"{"name": "shop"}"#).repoConfigError)
        XCTAssertNil(try project(#"{"name": "shop", "repoConfigError": null}"#).repoConfigError)
    }
}
