import Foundation

/// The app lock's settings, in a file of their own for the reason `MacStore` has one:
/// UserDefaults can read as empty after a restart, which would say the lock is off.
struct AppLockSettings: Codable, Equatable {
    var enabled = false
    /// Seconds away before it locks again.
    var after = 0
    var confirmRisky = false

    static let file = URL.applicationSupportDirectory.appending(path: "app-lock.json")

    // Where they were before they had a file.
    private static let enabledKey = "lpm.lock.enabled"
    private static let afterKey = "lpm.lock.after"
    private static let riskyKey = "lpm.lock.confirmRisky"

    /// The settings, or nil while they can't be read: never take that for a lock that's off.
    static func load(file: URL = file, defaults: UserDefaults = .standard,
                     locked: () -> Bool = { Keychain.awaitsFirstUnlock }) -> AppLockSettings? {
        do {
            let data = try Data(contentsOf: file)
            if let kept = try? JSONDecoder().decode(AppLockSettings.self, from: data) { return kept }
        } catch CocoaError.fileReadNoSuchFile {
        } catch {
            return nil
        }
        let keys = [enabledKey, afterKey, riskyKey]
        guard keys.contains(where: { defaults.object(forKey: $0) != nil }) else {
            // Not saved: they may only look unset.
            return locked() ? nil : AppLockSettings()
        }
        let old = AppLockSettings(enabled: defaults.bool(forKey: enabledKey),
                                  after: defaults.integer(forKey: afterKey),
                                  confirmRisky: defaults.bool(forKey: riskyKey))
        old.save(file: file)
        return old
    }

    func save(file: URL = file) {
        guard let data = try? JSONEncoder().encode(self) else { return }
        try? FileManager.default.createDirectory(at: file.deletingLastPathComponent(), withIntermediateDirectories: true)
        try? data.write(to: file, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
    }
}
