import XCTest
@testable import LpmMobile

/// The saved Macs' file: what reads as "none saved" and what as "can't be read yet",
/// which iOS makes it before the phone's first unlock after a restart.
final class MacStoreTests: XCTestCase {
    private var file: URL!
    private var defaults: UserDefaults!
    private var suite = ""

    override func setUp() {
        suite = "MacStoreTests.\(UUID().uuidString)"
        defaults = UserDefaults(suiteName: suite)
        file = FileManager.default.temporaryDirectory.appending(path: "\(suite)/saved-macs.json")
    }

    override func tearDown() {
        defaults.removePersistentDomain(forName: suite)
        try? FileManager.default.removeItem(at: file.deletingLastPathComponent())
    }

    private func mac(_ name: String) -> MacRecord {
        MacRecord(localId: UUID(), serverId: name, name: name, hosts: ["10.0.0.2"], port: 8765)
    }

    private func load(locked: Bool = false) -> MacStore.Saved? {
        MacStore.load(file: file, defaults: defaults, locked: { locked })
    }

    func testWhatIsSavedComesBack() {
        let saved = MacStore.Saved(macs: [mac("Studio"), mac("Air")], active: UUID())
        MacStore.save(saved, file: file)
        XCTAssertEqual(load(), saved)
    }

    func testAFileThatCannotBeReadIsNotAnEmptyList() throws {
        let saved = MacStore.Saved(macs: [mac("Studio")])
        MacStore.save(saved, file: file)
        try FileManager.default.setAttributes([.posixPermissions: 0], ofItemAtPath: file.path)
        XCTAssertNil(load())
        try FileManager.default.setAttributes([.posixPermissions: 0o600], ofItemAtPath: file.path)
        XCTAssertEqual(load(), saved)
    }

    func testNothingSavedIsEmptyOnlyOnceUnlocked() {
        XCTAssertNil(load(locked: true))
        XCTAssertEqual(load(), MacStore.Saved())
    }

    func testTheListMovesFromUserDefaultsOnce() throws {
        let (studio, air) = (mac("Studio"), mac("Air"))
        defaults.set(try JSONEncoder().encode([studio, air]), forKey: "lpm.macs")
        defaults.set(air.localId.uuidString, forKey: "lpm.activeMacId")
        let old = MacStore.Saved(macs: [studio, air], active: air.localId)
        XCTAssertEqual(load(), old)

        MacStore.migrate(file: file, defaults: defaults)
        defaults.removePersistentDomain(forName: suite)
        XCTAssertEqual(load(), old)

        MacStore.save(MacStore.Saved(), file: file)
        defaults.set(try JSONEncoder().encode([studio]), forKey: "lpm.macs")
        MacStore.migrate(file: file, defaults: defaults)
        XCTAssertEqual(load(), MacStore.Saved(), "removing the last Mac doesn't bring an old list back")
    }

    func testARecordThatCannotBeReadLeavesTheOthers() throws {
        let studio = mac("Studio")
        MacStore.save(MacStore.Saved(macs: [mac("Broken"), studio], active: studio.localId), file: file)
        let text = try String(contentsOf: file, encoding: .utf8)
        try text.replacingOccurrences(of: "\"name\":\"Broken\"", with: "\"name\":7")
            .write(to: file, atomically: true, encoding: .utf8)
        XCTAssertEqual(load(), MacStore.Saved(macs: [studio], active: studio.localId))
    }
}
