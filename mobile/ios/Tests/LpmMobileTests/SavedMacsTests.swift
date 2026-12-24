import XCTest
@testable import LpmMobile

/// The app started before the phone's first unlock after a restart: the saved Macs
/// can't be read, and nothing may take them for gone.
@MainActor
final class SavedMacsTests: XCTestCase {
    private var before: Data?

    override func setUp() async throws {
        before = try? Data(contentsOf: MacStore.file)
    }

    override func tearDown() async throws {
        try? FileManager.default.removeItem(at: MacStore.file)
        try before?.write(to: MacStore.file, options: .atomic)
    }

    private func setReadable(_ readable: Bool) throws {
        try FileManager.default.setAttributes([.posixPermissions: readable ? 0o600 : 0],
                                              ofItemAtPath: MacStore.file.path)
    }

    func testALockedPhoneKeepsItsMacsAndTheirWaitingPrompts() async throws {
        let mac = MacRecord(localId: UUID(), serverId: "studio", name: "Studio", hosts: [], port: 8765)
        MacStore.save(.init(macs: [mac], active: mac.localId))
        try setReadable(false)

        let model = AppModel()
        let prompt = KeptPrompt(mac: mac.localId, project: "web", terminal: "t1", tab: "t1", label: "Claude",
                                agent: "claude", text: "hi")
        model.outbox.add(prompt)
        defer { model.outbox.remove(prompt.id) }

        await model.sendKeptPrompts()
        XCTAssertTrue(model.outbox.prompts.contains(prompt))
        model.bootstrap()
        XCTAssertEqual(model.savedMacs, .locked)
        model.persistMacs()

        try setReadable(true)
        XCTAssertEqual(MacStore.load()?.macs, [mac], "nothing was written over the list")
        model.bootstrapIfLocked()
        XCTAssertEqual(model.savedMacs, .read)
        XCTAssertEqual(model.macs, [mac])
        XCTAssertEqual(model.activeMacId, mac.localId)
    }

    func testAMacThatIsReallyGoneLetsItsPromptsGo() async throws {
        MacStore.save(.init())
        let model = AppModel()
        let prompt = KeptPrompt(mac: UUID(), project: "web", terminal: "t1", tab: "t1", label: "Claude",
                                agent: "claude", text: "hi")
        model.outbox.add(prompt)
        await model.sendKeptPrompts()
        XCTAssertFalse(model.outbox.prompts.contains(prompt))
    }
}
