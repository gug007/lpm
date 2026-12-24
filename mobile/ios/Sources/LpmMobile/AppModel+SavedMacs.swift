import Foundation

/// Whether the saved Macs have been read. Until they have, an empty `macs` says
/// nothing about what this phone is paired with.
enum SavedMacs {
    case unread
    /// iOS started the app before the phone's first unlock since it restarted.
    case locked
    case read
}

extension AppModel {
    /// Reads the saved Macs unless they already were; false while they can't be. A
    /// launch in the background gets here before any screen has.
    func readMacs() -> Bool {
        guard savedMacs != .read, macs.isEmpty else { return true }
        MacStore.migrate()
        guard let saved = MacStore.load() else {
            savedMacs = .locked
            return false
        }
        savedMacs = .read
        macs = saved.macs
        activeMacId = saved.active ?? saved.macs.first?.localId
        return true
    }

    /// The phone was unlocked, or the app came on screen, which takes an unlock.
    func bootstrapIfLocked() {
        if savedMacs == .locked { bootstrap() }
    }
}
