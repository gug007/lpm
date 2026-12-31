import XCTest
@testable import LpmMobile

/// An SSH project's server, tried by the Mac before the project is added.
@MainActor
final class SshCheckTests: XCTestCase {
    private let staging = SshTarget(host: "staging", user: "deploy", port: 22, key: "")

    func testTheRequestAndItsAnswers() throws {
        let sent = try XCTUnwrap(JSONSerialization.jsonObject(
            with: Data(Wire.checkSshProject(reqId: "r1", ssh: staging, trustHost: true).utf8)) as? [String: Any])
        XCTAssertEqual(sent["t"] as? String, "checkSshProject")
        XCTAssertEqual(sent["trustHost"] as? Bool, true)
        XCTAssertEqual((sent["ssh"] as? [String: Any])?["host"] as? String, "staging")

        func answer(_ json: String) -> SshCheckAnswer? {
            guard case .checkSshProject("r1", let answer) = Wire.Inbound.parse(
                #"{"t": "checkSshProject", "reqId": "r1", \#(json)}"#) else { return nil }
            return answer
        }
        XCTAssertEqual(answer(#""ok": true"#), .good)
        XCTAssertEqual(answer(#""ok": true, "fault": {"field": "dir", "words": "No folder"}"#),
                       .fault(SshFault(field: .dir, words: "No folder")))
        XCTAssertEqual(answer(#""ok": true, "fault": {"field": "", "words": "Odd"}"#),
                       .fault(SshFault(field: nil, words: "Odd")))
        XCTAssertEqual(answer(#""ok": false, "error": "Enter a host""#),
                       .fault(SshFault(field: nil, words: "Enter a host")))
        XCTAssertEqual(answer(#""ok": true, "needs": {"kind": "trustHost", "keyType": null, "fingerprint": null}"#),
                       .question(.trust(keyType: nil, fingerprint: nil)))
        XCTAssertEqual(answer(#""ok": true, "identity": {"kind": "changed", "command": "ssh-keygen -R staging"}"#),
                       .question(.changed(command: "ssh-keygen -R staging")))
    }

    func testAGoodLoginAddsTheProjectAndARefusedOneKeepsTheForm() async {
        let model = await demo()
        var added = 0
        model.sshCheck.run(staging) { added += 1 }
        XCTAssertTrue(model.sshCheck.checking)
        await until { added == 1 }
        XCTAssertFalse(model.sshCheck.checking)

        var admin = staging
        admin.user = "admin"
        model.sshCheck.run(admin) { added += 1 }
        await until { model.sshCheck.tellingFault }
        XCTAssertEqual(model.sshCheck.fault?.field, .user)
        model.sshCheck.keep(for: admin)
        XCTAssertNotNil(model.sshCheck.fault)
        XCTAssertEqual(added, 1)
        model.sshCheck.addAnyway()
        XCTAssertEqual(added, 2)
        XCTAssertNil(model.sshCheck.fault)
    }

    func testANewServerIsAskedAboutAndTrustingItAddsTheProject() async {
        let model = await demo()
        var added = 0
        model.sshCheck.run(SshTarget(host: "web-1", user: "deploy", port: 22, key: "")) { added += 1 }
        await until { model.sshCheck.question != nil }
        XCTAssertEqual(added, 0)
        model.sshCheck.trust()
        XCTAssertNil(model.sshCheck.question)
        await until { added == 1 }
    }

    func testAnotherServerTypedMeanwhileDropsTheAnswer() async {
        let model = await demo()
        model.sshCheck.run(staging) { XCTFail("added") }
        model.sshCheck.keep(for: SshTarget(host: "staging-2", user: "deploy", port: 22, key: ""))
        XCTAssertFalse(model.sshCheck.checking)
        try? await Task.sleep(for: .milliseconds(900))
    }

    func testAFolderPathThatIsntThereSaysSo() async {
        let model = await demo()
        model.loadDirs("~/Projects/blog")
        await until { model.dirListing?.path == "/Users/demo/Projects/blog" }
        model.loadDirs("/srv/shop")
        await until { model.dirListingError != nil }
        XCTAssertEqual(model.dirListing?.path, "/Users/demo/Projects/blog")
        XCTAssertEqual(FolderProblem.words(model.dirListingError ?? "", path: " /srv/shop"),
                       "There is no folder /srv/shop on your Mac.")
        XCTAssertEqual(FolderProblem.words("not a directory: /etc/hosts", path: "/etc/hosts"),
                       "/etc/hosts on your Mac is a file, not a folder.")
        XCTAssertEqual(FolderProblem.words("The Mac didn't respond. Try again.", path: "/srv"),
                       "The Mac didn't respond. Try again.")
    }

    private func demo() async -> AppModel {
        let model = AppModel()
        model.enterDemo()
        await until { model.client?.hostFeatures.contains(LpmClient.checkSshProjectFeature) == true }
        return model
    }

    private func until(_ done: () -> Bool) async {
        for _ in 0..<300 where !done() { try? await Task.sleep(for: .milliseconds(10)) }
        XCTAssertTrue(done())
    }
}
