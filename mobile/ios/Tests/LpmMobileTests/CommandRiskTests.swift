import XCTest
@testable import LpmMobile

final class CommandRiskTests: XCTestCase {
    private func said(_ command: String) -> [String]? {
        CommandRisk(command).map { [$0.reason, String(command[$0.range])] }
    }

    func testNamesWhatCantBeUndoneAndThePartThatDoesIt() {
        XCTAssertEqual(said("npm run build\ngit push --force origin main"),
                       ["Rewrites history on the remote", "git push --force"])
        XCTAssertEqual(said("cd web && rm -rf dist"), ["Deletes files", "rm"])
        XCTAssertEqual(said("psql -c 'DROP TABLE users'"), ["Deletes data", "DROP TABLE"])
        XCTAssertEqual(said("git restore ."), ["Discards changes", "git restore ."])
    }

    func testLetsEverydayCommandsThrough() {
        XCTAssertNil(said("npm test"))
        XCTAssertNil(said("git push origin main"))
    }

    func testTintsOnlyThatPart() {
        let tinted = CommandRisk.tinted("git push --force origin main").runs.filter { $0.foregroundColor == .orange }
        XCTAssertEqual(tinted.count, 1)
    }
}
