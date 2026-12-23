import XCTest
@testable import LpmMobile

/// What the phone says of a pull request the desktop's Board ships to merged:
/// the armed merge names the agent its failed checks go to, and a loop nothing
/// has failed for yet has no round.
final class GitShipWordsTests: XCTestCase {
    private func loop(round: Int) throws -> CiFixLoop {
        try XCTUnwrap(CiFixLoop(["project": "web", "agent": "Claude Code", "round": round, "state": "watching"]))
    }

    func testAnArmedLoopHasNoRoundYet() throws {
        XCTAssertTrue(try loop(round: 0).running)
        XCTAssertEqual(try loop(round: 0).roundLabel, "Nothing has failed")
        XCTAssertEqual(try loop(round: 2).roundLabel, "Round 2 of 3")
    }

    func testAnArmedMergeSaysWhatAFailedCheckDoes() {
        let watch = GitMergeWatch(number: 42, title: "Checkout", method: .squash, deleteBranch: false, bypass: false)
        XCTAssertEqual(watch.armedText(base: "main", site: "GitHub"),
                       "Squash and merge once the running checks pass. Stops if a check fails.")
        XCTAssertEqual(watch.armedText(base: "main", site: "GitHub", fixer: "Claude Code"),
                       "Squash and merge once the running checks pass. Claude Code fixes a check that fails.")
    }
}
