import XCTest
@testable import LpmMobile

/// The lock's settings when they can't be read, as before the phone's first unlock
/// after a restart: the app stays locked rather than taking the lock for off.
@MainActor
final class AppLockSettingsTests: XCTestCase {
    private var file: URL!
    private var defaults: UserDefaults!
    private var suite = ""

    override func setUp() async throws {
        suite = "AppLockSettingsTests.\(UUID().uuidString)"
        defaults = UserDefaults(suiteName: suite)
        file = FileManager.default.temporaryDirectory.appending(path: "\(suite)/app-lock.json")
    }

    override func tearDown() async throws {
        defaults.removePersistentDomain(forName: suite)
        try? FileManager.default.removeItem(at: file.deletingLastPathComponent())
    }

    private func load(locked: Bool = false) -> AppLockSettings? {
        AppLockSettings.load(file: file, defaults: defaults, locked: { locked })
    }

    private func setReadable(_ readable: Bool) throws {
        try FileManager.default.setAttributes([.posixPermissions: readable ? 0o600 : 0], ofItemAtPath: file.path)
    }

    func testTheSettingsMoveFromUserDefaultsAndOutlastThem() {
        defaults.set(true, forKey: "lpm.lock.enabled")
        defaults.set(300, forKey: "lpm.lock.after")
        let old = AppLockSettings(enabled: true, after: 300, confirmRisky: false)
        XCTAssertEqual(load(), old)
        defaults.removePersistentDomain(forName: suite)
        XCTAssertEqual(load(), old, "empty UserDefaults no longer turn the lock off")
    }

    func testUnsetSettingsAreOffOnlyOnceUnlockedAndAreNotKept() {
        XCTAssertNil(load(locked: true))
        XCTAssertEqual(load(), AppLockSettings())
        XCTAssertFalse(FileManager.default.fileExists(atPath: file.path))
    }

    func testTheAppStaysLockedUntilItsSettingsCanBeRead() throws {
        let off = AppLockSettings(enabled: false, after: 60, confirmRisky: false)
        off.save(file: file)
        try setReadable(false)
        let lock = AppLock(file: file)
        XCTAssertTrue(lock.locked)
        lock.readIfUnread()
        XCTAssertTrue(lock.locked)

        try setReadable(true)
        XCTAssertEqual(load(), off, "nothing was written over the settings")
        lock.readIfUnread()
        XCTAssertFalse(lock.enabled)
        XCTAssertFalse(lock.locked)
        XCTAssertEqual(lock.after, 60)

        lock.after = 900
        XCTAssertEqual(load()?.after, 900)
    }

    func testALockThatIsOnStartsLocked() {
        AppLockSettings(enabled: true).save(file: file)
        XCTAssertTrue(AppLock(file: file).locked)
        AgentWidgetLock.set(AppLock.on)
    }
}
