import Foundation

/// The saved-Macs list and which one is active, in a file of the app's own;
/// credentials live per-Mac in the Keychain (keyed by `MacRecord.localId`).
///
/// It isn't kept in UserDefaults, where it used to be: iOS can start the app before
/// the phone's first unlock after a restart, when they read as empty and can stay so
/// until the app is started again. That looked like a phone never paired, and pairing
/// it again wrote over the list. A file says it can't be read yet.
enum MacStore {
    struct Saved: Equatable, Encodable {
        var macs: [MacRecord] = []
        var active: UUID?
    }

    static let file = URL.applicationSupportDirectory.appending(path: "saved-macs.json")
    static let defaultPort: UInt16 = 8765

    // Where the list was before it had a file, read until `migrate` moves it.
    private static let recordsKey = "lpm.macs"
    private static let activeKey = "lpm.activeMacId"
    // Legacy (pre multi-Mac) flat endpoint keys, read once by the migration.
    private static let legacyHostsKey = "lpm.hosts"
    private static let legacyHostKey = "lpm.host"
    private static let legacyPortKey = "lpm.port"

    /// What's saved, or nil while it can't be read: never take that for an empty list.
    static func load(file: URL = file, defaults: UserDefaults = .standard,
                     locked: () -> Bool = { Keychain.awaitsFirstUnlock }) -> Saved? {
        do {
            if let saved = decode(try Data(contentsOf: file)) { return saved }
        } catch CocoaError.fileReadNoSuchFile {
        } catch {
            return nil
        }
        return inDefaults(defaults) ?? (locked() ? nil : Saved())
    }

    static func save(_ saved: Saved, file: URL = file) {
        saved.writeReadableAfterFirstUnlock(to: file)
    }

    static func loadRecords() -> [MacRecord] { load()?.macs ?? [] }

    static func loadActiveId() -> UUID? { load()?.active }

    /// Give the list its file, from UserDefaults or from a legacy single-Mac pairing.
    /// Runs at startup; a no-op once the file exists. Only an actually-paired device (a
    /// legacy Keychain credential present) becomes a record — a stray host with no
    /// credential is just cleared, leaving the phone at the pairing screen.
    ///
    /// Ordering is crash-safe: the new state (per-Mac Keychain credential, then the
    /// file) is written *before* the legacy keys are cleared, so an interruption leaves
    /// them harmless and the user is never stranded unpaired.
    static func migrate(file: URL = file, defaults: UserDefaults = .standard) {
        guard !FileManager.default.fileExists(atPath: file.path) else { return }
        if let old = inDefaults(defaults), !old.macs.isEmpty { return save(old, file: file) }

        guard let cred = Keychain.loadLegacy() else { return }
        let hosts = legacyHosts()
        let record = MacRecord(
            localId: UUID(),
            serverId: nil,
            name: hosts.first ?? "My Mac",
            hosts: hosts,
            port: legacyPort()
        )
        Keychain.save(deviceId: cred.deviceId, token: cred.token, for: record.localId)
        save(Saved(macs: [record], active: record.localId), file: file)

        Keychain.clearLegacy()
        clearLegacyKeys()
    }

    /// One record at a time, so one that can't be read doesn't take the others with it.
    private struct Kept: Decodable {
        let record: MacRecord?
        init(from decoder: Decoder) { record = try? MacRecord(from: decoder) }
    }

    private struct Read: Decodable {
        let macs: [Kept]
        let active: UUID?
    }

    private static func decode(_ data: Data) -> Saved? {
        guard let read = try? JSONDecoder().decode(Read.self, from: data) else { return nil }
        return Saved(macs: read.macs.compactMap(\.record), active: read.active)
    }

    private static func inDefaults(_ defaults: UserDefaults) -> Saved? {
        guard let data = defaults.data(forKey: recordsKey),
              let kept = try? JSONDecoder().decode([Kept].self, from: data) else { return nil }
        return Saved(macs: kept.compactMap(\.record),
                     active: defaults.string(forKey: activeKey).flatMap(UUID.init(uuidString:)))
    }

    private static func legacyHosts() -> [String] {
        let d = UserDefaults.standard
        if let data = d.data(forKey: legacyHostsKey),
           let arr = try? JSONDecoder().decode([String].self, from: data), !arr.isEmpty {
            return arr
        }
        if let h = d.string(forKey: legacyHostKey) { return [h] }
        return ["127.0.0.1"]
    }

    private static func legacyPort() -> UInt16 {
        let p = UserDefaults.standard.integer(forKey: legacyPortKey)
        return p > 0 ? UInt16(clamping: p) : defaultPort
    }

    private static func clearLegacyKeys() {
        let d = UserDefaults.standard
        d.removeObject(forKey: legacyHostsKey)
        d.removeObject(forKey: legacyHostKey)
        d.removeObject(forKey: legacyPortKey)
    }
}

extension Encodable {
    /// Saves this as JSON that can be read from the phone's first unlock on, also while
    /// it's locked again.
    func writeReadableAfterFirstUnlock(to file: URL) {
        guard let data = try? JSONEncoder().encode(self) else { return }
        try? FileManager.default.createDirectory(at: file.deletingLastPathComponent(), withIntermediateDirectories: true)
        try? data.write(to: file, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
    }
}
