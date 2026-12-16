import XCTest
@testable import LpmMobile

/// Setup and cleanup scripts for copies: what the phone reads, what it sends, and
/// what the closed Advanced section says.
final class CopyScriptsTests: XCTestCase {
    private func inbound(_ json: String) -> Wire.Inbound? { .parse(json) }

    func testReadsTheScriptsAndWhichWaitForAnOK() throws {
        let frame = inbound("""
            {"t": "copyScripts", "project": "web", "ok": true, "scripts": {
              "setup": {"command": "npm ci", "repo": "npm ci", "held": true},
              "cleanup": {"command": "make drop", "repo": "", "held": false}}}
            """)
        guard case .copyScripts("web", let scripts?, nil)? = frame else { return XCTFail("\(String(describing: frame))") }
        XCTAssertEqual(scripts.setup, CopyScript(command: "npm ci", repo: "npm ci", held: true))
        XCTAssertEqual(scripts.cleanup, CopyScript(command: "make drop"))
        XCTAssertEqual(scripts.summary, "The repo's scripts need your OK")
    }

    func testOnlyARepoScriptThatWasShownIsAllowed() {
        var script = CopyScript(command: "npm ci", repo: "npm ci", held: true)
        XCTAssertEqual(script.toAllow, "npm ci")
        script.command = "make db"
        XCTAssertEqual(script.toAllow, "")
        XCTAssertEqual(CopyScript(command: "npm ci", repo: "npm ci").toAllow, "")
    }

    func testARefusalSaysWhy() {
        let frame = inbound(#"{"t": "setCopyScripts", "project": "web", "ok": false, "error": "disk full"}"#)
        guard case .copyScripts("web", nil, "disk full")? = frame else { return XCTFail("\(String(describing: frame))") }
    }

    func testARemovedCopySaysWhenItsCleanupScriptFailed() {
        guard case .remove(nil, "Cleanup script failed in web-2")? =
            inbound(#"{"t": "remove", "ok": true, "warning": "Cleanup script failed in web-2"}"#)
        else { return XCTFail() }
        guard case .remove(nil, nil)? = inbound(#"{"t": "remove", "ok": true}"#) else { return XCTFail() }
    }

    func testTheClosedSectionSaysWhatsSet() {
        var scripts = CopyScripts()
        XCTAssertEqual(scripts.summary, "No scripts")
        scripts.cleanup.command = "make drop"
        XCTAssertEqual(scripts.summary, "Cleanup script")
        scripts.setup.command = "npm ci"
        XCTAssertEqual(scripts.summary, "Setup and cleanup scripts")
        scripts.cleanup.command = ""
        XCTAssertEqual(scripts.summary, "Setup script")
    }

    func testDeletingACopyNamesTheScriptThatRunsFirst() throws {
        let copy = Project(["name": "web-2", "label": "Web 2", "parentName": "web"])
        let said = CopyRemoval.message(for: copy, snapshot: nil, checking: false, cleanup: "make drop")
        XCTAssertTrue(said.contains("Its cleanup script runs first: make drop"), said)
        XCTAssertFalse(CopyRemoval.message(for: copy, snapshot: nil, checking: false).contains("cleanup"))
    }
}
