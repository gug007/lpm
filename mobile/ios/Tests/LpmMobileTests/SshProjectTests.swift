import XCTest
@testable import LpmMobile

/// SSH projects: the name a new one is offered, and the server said beside it.
final class SshProjectTests: XCTestCase {
    private func idea(_ dir: String, user: String = "deploy", host: String = "staging",
                      taken: Set<String> = []) -> SshProjectName {
        SshProjectName(dir: dir, user: user, host: host, taken: taken)
    }

    func testItIsNamedAfterItsFolder() {
        for dir in ["~/apps/web", "/srv/web/", " ~/web ", "/srv/.web", "web"] {
            XCTAssertEqual(idea(dir).name, "web", dir)
            XCTAssertEqual(idea(dir).hint, "Taken from the folder. Change it if you like.")
        }
        XCTAssertEqual(idea("/srv/My Site").name, "my-site")
    }

    func testWithoutAFolderItIsNamedAfterTheAccount() {
        for dir in ["", "~", "~/", "/"] {
            XCTAssertEqual(idea(dir).name, "deploy-staging", dir)
            XCTAssertNil(idea(dir).hint)
        }
        XCTAssertEqual(idea("", user: "", host: "staging").name, "staging")
        XCTAssertEqual(idea("", user: "", host: "").name, "")
    }

    func testATakenNameGetsTheNextFreeOneAndSaysSo() {
        let web = idea("~/web", taken: ["web", "web-2"])
        XCTAssertEqual(web.name, "web-3")
        XCTAssertEqual(web.hint, "“web” is taken, so this is the next free name.")
        XCTAssertEqual(idea("", taken: ["deploy-staging"]).hint,
                       "“deploy-staging” is taken, so this is the next free name.")
    }

    func testARefusedNameIsSaidInFull() {
        XCTAssertEqual(ProjectNames.problem("project \"web\" already exists", name: "web"),
                       "A project named “web” already exists. Choose another name.")
        XCTAssertEqual(ProjectNames.problem("invalid project name \"-\"", name: "-"),
                       "“-” can't be a project's name. Choose another one.")
        XCTAssertEqual(ProjectNames.problem("The Mac didn't respond. Try again.", name: "web"),
                       "The Mac didn't respond. Try again.")
    }

    func testTheServerIsReadWithoutTheUser() {
        XCTAssertEqual(Project(["name": "web", "sshHost": "staging"]).sshHost, "staging")
        XCTAssertNil(Project(["name": "web", "isRemote": true]).sshHost)
        XCTAssertEqual(SshBadge.server("deploy@staging.internal"), "staging.internal")
        XCTAssertEqual(SshBadge.server("staging"), "staging")
    }
}
