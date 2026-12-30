import XCTest
@testable import LpmMobile

/// The key bar as the reader set it up, as both apps save it (`terminal.keyBar`,
/// `terminal.chatReplies`), and what a key sends with ctrl held.
final class KeyBarLayoutTests: XCTestCase {
    func testUnsetOrUnreadableIsTodaysBar() {
        XCTAssertEqual(KeyBarPrefs.keys(""), KeyBarPrefs.defaultKeys)
        XCTAssertEqual(KeyBarPrefs.keys("not json"), KeyBarPrefs.defaultKeys)
        XCTAssertEqual(KeyBarPrefs.defaultKeys.map(\.kind),
                       [.esc, .tab, .shiftTab, .ctrlC, .enter, .ctrlReturn, .up, .down, .left, .right])
        XCTAssertEqual(KeyBarPrefs.replies(""), ["Yes", "No", "Continue"])
    }

    func testSavesOnlyWhatDiffersFromTheDefault() {
        XCTAssertEqual(KeyBarPrefs.raw(KeyBarPrefs.defaultKeys), "")
        XCTAssertEqual(KeyBarPrefs.raw(replies: KeyBarPrefs.defaultReplies), "")
        let keys = [KeyBarKey.command("npm test", label: "tests"), .builtIn(.ctrl), .builtIn(.esc)]
        let raw = KeyBarPrefs.raw(keys)
        XCTAssertEqual(raw, #"[{"key":"command","label":"tests","text":"npm test"},{"key":"ctrl"},{"key":"esc"}]"#)
        XCTAssertEqual(KeyBarPrefs.keys(raw), keys)
        XCTAssertEqual(KeyBarPrefs.raw(replies: ["Run the tests"]), #"["Run the tests"]"#)
    }

    func testAnEmptyBarStaysEmptyAndUnknownKeysAreSkipped() {
        XCTAssertEqual(KeyBarPrefs.keys("[]"), [])
        XCTAssertEqual(KeyBarPrefs.replies("[]"), [])
        XCTAssertEqual(KeyBarPrefs.keys(#"[{"key":"f13"},{"key":"command"},{"key":"esc"},{"key":"esc"}]"#),
                       [.builtIn(.esc)])
    }

    func testACommandsCapIsItsLabelElseItsTextCutShort() {
        XCTAssertEqual(KeyBarKey.command("npm test").cap, "npm test")
        XCTAssertEqual(KeyBarKey.command("npm test", label: "tests").cap, "tests")
        XCTAssertEqual(KeyBarKey.command(String(repeating: "a", count: 30)).cap,
                       String(repeating: "a", count: 23) + "…")
    }

    func testControlReturnSendsNowOnlyWhereThatIsUnderstood() {
        XCTAssertEqual(KeyBarKey.builtIn(.ctrlReturn).kind.sequence, "\u{1b}[13;5u")
        XCTAssertEqual(KeyChord.control("\r", sendsNow: true), "\u{1b}[13;5u")
        XCTAssertEqual(KeyChord.control("\r"), "\r")
        XCTAssertEqual(KeyChord.control("c", sendsNow: true), "\u{03}")
    }

    @MainActor
    func testControlReturnIsForAClaudeThatRuns() {
        let model = AppModel()
        let tab = { (id: String, cli: String, ended: Bool) in
            TerminalInfo(["id": id, "project": "web", "label": id, "cli": cli, "agentEnded": ended])
        }
        model.terminals["web"] = [tab("t1", "claude", false), tab("t2", "claude", true),
                                  tab("t3", "opencode", false), tab("t4", "", false)]
        XCTAssertEqual(["t1", "t2", "t3", "t4", "gone"].filter(model.sendsNow), ["t1"])
    }

    func testControlChords() {
        XCTAssertEqual(KeyChord.control("c"), "\u{03}")
        XCTAssertEqual(KeyChord.control("R"), "\u{12}")
        XCTAssertEqual(KeyChord.control("["), "\u{1b}")
        XCTAssertEqual(KeyChord.control(" "), "\u{0}")
        XCTAssertEqual(KeyChord.control("?"), "\u{7f}")
        XCTAssertEqual(KeyChord.control("\u{1b}[A"), "\u{1b}[1;5A")
        XCTAssertEqual(KeyChord.control("\t"), "\t")
        XCTAssertEqual(KeyChord.control("1"), "1")
        XCTAssertTrue(KeyChord.takesControl("x"))
        XCTAssertTrue(KeyChord.takesControl("\u{1b}[D"))
        XCTAssertFalse(KeyChord.takesControl("\u{1b}[I"))
        XCTAssertFalse(KeyChord.takesControl("ls"))
    }
}
