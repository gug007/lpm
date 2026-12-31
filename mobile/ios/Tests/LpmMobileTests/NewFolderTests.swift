import XCTest
@testable import LpmMobile

/// New Folder… in the folder picker: what the phone sends and reads, and the
/// demo Mac's folders.
@MainActor
final class NewFolderTests: XCTestCase {
    func testTheRequestAndItsReplies() throws {
        let sent = try XCTUnwrap(JSONSerialization.jsonObject(
            with: Data(Wire.makeDir(path: "/Users/me", name: "shop").utf8)) as? [String: String])
        XCTAssertEqual(sent, ["t": "makeDir", "path": "/Users/me", "name": "shop"])

        guard case .makeDir(let made?, nil) = Wire.Inbound.parse(
            #"{"t": "makeDir", "ok": true, "path": "/Users/me/shop", "parent": "/Users/me", "dirs": []}"#)
        else { return XCTFail() }
        XCTAssertEqual(made.path, "/Users/me/shop")
        guard case .makeDir(nil, "shop already exists") = Wire.Inbound.parse(
            #"{"t": "makeDir", "ok": false, "error": "shop already exists"}"#) else { return XCTFail() }
    }

    func testThePickerOpensTheNewFolderAndATakenNameIsRefused() async {
        let model = AppModel()
        model.enterDemo()
        await until { model.canMakeDirs }
        model.loadDirs("~")
        await until { model.dirListing != nil }

        model.makeDir("projects")
        await until { model.newDirError != nil }
        XCTAssertEqual(model.newDirError, "projects already exists")
        XCTAssertEqual(model.dirListing?.path, "/Users/demo")

        model.makeDir("recipes")
        XCTAssertNil(model.newDirError)
        await until { model.dirListing?.path == "/Users/demo/recipes" }
        XCTAssertEqual(model.dirListing?.dirs, [])
        model.loadDirs("/Users/demo")
        await until { model.dirListing?.dirs.contains("recipes") == true }
    }

    private func until(_ done: () -> Bool) async {
        for _ in 0..<300 where !done() { try? await Task.sleep(for: .milliseconds(10)) }
        XCTAssertTrue(done())
    }
}
