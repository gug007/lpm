import XCTest
@testable import LpmMobile

/// Clone: what the address field takes, and where the clone lands. The cases are the
/// desktop's (`cloneInput.test.ts`).
final class CloneInputTests: XCTestCase {
    private let https = "https://github.com/acme/storefront.git"

    func testReadsAddressesAndWholeCommands() {
        for (text, url) in [
            (https, https),
            ("git clone \(https)", https),
            ("  $ git clone \(https)\n", https),
            ("git clone \"\(https)\"", https),
            ("git clone --depth 1 \(https) shop", https),
            ("git clone \(https) && cd storefront", https),
            ("git clone \(https)\r\ncd storefront\nnpm install", https),
            ("git clone git@github.com:acme/storefront.git", "git@github.com:acme/storefront.git"),
            ("git clone ssh://git@example.com:2222/team/app.git", "ssh://git@example.com:2222/team/app.git"),
            ("git clone github.com/acme/storefront", "https://github.com/acme/storefront"),
            ("github.com/acme/storefront", "https://github.com/acme/storefront"),
            ("git.example.com:8443/team/app.git", "https://git.example.com:8443/team/app.git"),
            ("git@github.com:acme/storefront.git", "git@github.com:acme/storefront.git"),
            ("acme/storefront", "https://github.com/acme/storefront"),
            (" Acme-Inc/shop.js ", "https://github.com/Acme-Inc/shop.js"),
        ] {
            XCTAssertEqual(CloneInput(text).url, url, text)
            XCTAssertEqual(CloneInput(text).branch, "", text)
        }
    }

    func testKeepsACommandsBranch() {
        for text in ["git clone -b release/2.0 \(https)", "git clone --branch release/2.0 --single-branch \(https)",
                     "git clone \(https) --branch=release/2.0"] {
            XCTAssertEqual(CloneInput(text).url, https, text)
            XCTAssertEqual(CloneInput(text).branch, "release/2.0", text)
        }
    }

    func testLeavesAnythingElseAlone() {
        for text in ["", "storefront", "acme/..", "src/app/main", "-x/app", "git clone", "git clone storefront", "~/code/app.git", "/srv/app.git"] {
            XCTAssertEqual(CloneInput(text).url, text)
            XCTAssertEqual(CloneInput(text).branch, "")
        }
    }

    func testKnowsWhatTheMacCanClone() {
        for text in ["acme/storefront", "github.com/acme/storefront", https, "git@github.com:acme/storefront.git",
                     "git clone ssh://git@example.com:2222/team/app.git"] {
            XCTAssertTrue(CloneInput(text).isRepository, text)
        }
        for text in ["", "storefront", "~/code/app.git", "/srv/app.git", "git clone storefront", "https://", "https://x.com/a;b"] {
            XCTAssertFalse(CloneInput(text).isRepository, text)
        }
    }

    func testTheCloneLandsInAFolderNamedAfterTheProject() {
        let free = CloneDestination(parent: "/Users/ana/Projects", siblings: ["docs"], name: "storefront")
        XCTAssertEqual(free?.path, "/Users/ana/Projects/storefront")
        XCTAssertNil(free?.taken)
        XCTAssertEqual(CloneDestination(parent: "/", siblings: [], name: "srv")?.path, "/srv")
        XCTAssertNil(CloneDestination(parent: "", siblings: [], name: "storefront"))
        XCTAssertNil(CloneDestination(parent: "/Users/ana", siblings: [], name: ""))
    }

    func testAFolderAlreadyThereIsNamedAsTheMacSpellsIt() {
        let taken = CloneDestination(parent: "/Users/ana/Projects/", siblings: ["docs", "Storefront"], name: "storefront")
        XCTAssertEqual(taken?.taken, "/Users/ana/Projects/Storefront")
    }
}
