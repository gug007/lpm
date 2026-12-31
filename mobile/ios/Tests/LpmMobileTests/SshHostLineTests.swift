import XCTest
@testable import LpmMobile

/// A whole ssh command in the Host field of an SSH project, read as the desktop
/// reads it (sshTarget.test.ts, sshHostLine.test.ts).
final class SshHostLineTests: XCTestCase {
    private func target(_ host: String, _ user: String = "", _ port: Int = 0, _ key: String = "") -> SshTarget {
        SshTarget(host: host, user: user, port: port, key: key)
    }

    func testItTakesACommandALoginAndAPortApart() {
        XCTAssertEqual(SshHostLine.read("ssh -p 2222 deploy@web-1"), target("web-1", "deploy", 2222))
        XCTAssertEqual(SshHostLine.read(" deploy@web-1:2222\n"), target("web-1", "deploy", 2222))
        XCTAssertEqual(SshHostLine.read("web-1:2222"), target("web-1", "", 2222))
        XCTAssertEqual(SshHostLine.read("ssh -i ~/.ssh/key deploy@web-1"), target("web-1", "deploy", 0, "~/.ssh/key"))
        XCTAssertEqual(SshHostLine.read("ssh -l root -p2222 web-1"), target("web-1", "root", 2222))
        XCTAssertEqual(SshHostLine.read("ssh staging"), target("staging"))
        XCTAssertEqual(SshHostLine.read("root@[fd7a:115c:a1e0::1]:2222"), target("fd7a:115c:a1e0::1", "root", 2222))
        XCTAssertEqual(SshHostLine.read("root@fd7a:115c:a1e0::1"), target("fd7a:115c:a1e0::1", "root"))
    }

    func testAHostOrAnAliasStaysAsTyped() {
        for host in ["web-1", "10.0.0.5", "staging.example.com", "fd7a:115c:a1e0::1", "::1", ""] {
            XCTAssertNil(SshHostLine.read(host), host)
            XCTAssertNil(SshHostLine.problem(host), host)
        }
    }

    func testItSaysWhatItCantKeepInsteadOfCuttingIt() {
        XCTAssertEqual(SshHostLine.problem("ssh -J jump deploy@web-1"),
                       "lpm can't keep -J here. Put it in ~/.ssh/config under a name, then type that name.")
        XCTAssertEqual(SshHostLine.problem("ssh -oProxyJump=jump web-1")?.contains("can't keep -o here"), true)
        for line in ["ssh://deploy@web-1", "ssh web-1 ls", "deploy@web-1:/srv", "ssh -p x web-1", "root@h:0",
                     "root@h:70000", "@host", "ssh -p"] {
            XCTAssertNil(SshHostLine.read(line), line)
            XCTAssertEqual(SshHostLine.problem(line), SshHostLine.hint, line)
        }
    }

    func testOnlyWhatTheLineNamesReplacesTheOtherFields() {
        var draft = AddProjectDraft()
        draft.user = "root"
        draft.identityFile = "~/.ssh/mine"
        draft.host = "ssh  -p 2222 web-1"
        draft.settleHost()
        XCTAssertEqual(draft.sshTarget, SshTarget(host: "web-1", user: "root", port: 2222, key: "~/.ssh/mine"))
        XCTAssertEqual(draft.hostCameFrom, "ssh -p 2222 web-1")
        draft.host = "web-2"
        XCTAssertNil(draft.hostCameFrom)
    }
}
