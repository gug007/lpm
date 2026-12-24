import XCTest
@testable import LpmMobile

final class SidebarFolderWireTests: XCTestCase {
    private func frame(_ wire: String) -> NSDictionary? {
        try? JSONSerialization.jsonObject(with: Data(wire.utf8)) as? NSDictionary
    }

    func testAFolderGoesByItsId() {
        XCTAssertEqual(frame(Wire.sidebarRenameFolder(id: "g1", name: "Work", newName: "Clients")),
                       ["t": "sidebarRenameFolder", "id": "g1", "name": "Work", "newName": "Clients"])
        XCTAssertEqual(frame(Wire.sidebarDeleteFolder(id: "g1", name: "Work")),
                       ["t": "sidebarDeleteFolder", "id": "g1", "name": "Work"])
        XCTAssertEqual(frame(Wire.sidebarMoveProject(project: "blog", folder: "Work", folderId: "g1")),
                       ["t": "sidebarMoveProject", "project": "blog", "folder": "Work", "folderId": "g1"])
    }

    func testANewFolderAndTheTopLevelHaveNoId() {
        XCTAssertEqual(frame(Wire.sidebarMoveProject(project: "blog", folder: "Clients")),
                       ["t": "sidebarMoveProject", "project": "blog", "folder": "Clients"])
        XCTAssertEqual(frame(Wire.sidebarMoveProject(project: "blog", folder: nil)),
                       ["t": "sidebarMoveProject", "project": "blog"])
    }
}
