import Foundation

/// One saved Mac the phone can connect to. The phone keeps several of these but
/// talks to exactly one at a time (the active record). `localId` is the stable
/// key the phone owns — it names the per-Mac Keychain credential and survives even
/// before the Mac has told us its `serverId`. `serverId` is the Mac's own stable
/// identity (learned from the handshake), used to recognize a Mac we already saved
/// when it's re-paired. `hosts` are the addresses to race (LAN + Tailscale).
struct MacRecord: Codable, Identifiable, Equatable {
    let localId: UUID
    var serverId: String?
    // The learned name — the Mac's server-provided computer name, or its first host
    // until that's known. Refreshed on every connect; never a user's choice.
    var name: String
    // A name the user typed for this Mac. Wins over `name` for display and is never
    // overwritten by learning/re-pairing, so a rename survives reconnects. Absent
    // from records saved before this feature — decodes as nil (Optional + default).
    var customName: String? = nil
    var hosts: [String]
    var port: UInt16
    // What the machine runs on ("macos"/"linux"), learned on every connect like
    // `name`. nil until a build that reports it is reached — treat as a Mac.
    var platform: String? = nil
    // When the phone was last connected to it, and why it last went away if it
    // said so. Absent from records saved before these existed.
    var lastConnected: Date? = nil
    var farewell: Farewell? = nil
    // Set for a machine this phone opens through another saved Mac instead of
    // pairing with it. It connects with that Mac's addresses, credential and
    // certificate, and the Mac carries it the rest of the way.
    var via: MacVia? = nil
    // The network cards it can be woken through, as it last said in `ready`.
    var wake: [WakeTarget]? = nil
    // The port lpm's login helper answers on, which can open lpm while it's
    // closed, as the Mac last said in `ready`; nil while it's off there.
    var launcher: Int? = nil

    var id: UUID { localId }

    var isLinuxHost: Bool { platform == "linux" }
    var isMac: Bool { (platform ?? "").isEmpty || platform == "macos" }
    /// "Mac", "PC" or "Linux host", for copy that names what it is.
    var noun: String { MachineNoun.of(platform) }

    /// What to show wherever this Mac is named: the user's custom name if set,
    /// otherwise the learned name (which may still be a raw address).
    var displayName: String {
        if let custom = trimmedCustomName { return custom }
        return name
    }

    /// True when the *displayed* name is really just a network address, not a
    /// friendly Mac name. A user rename is always treated as a real name. Migrated
    /// / not-yet-identified Macs seed `name` from their first host, so until the
    /// Mac's `serverName` is learned the name is a raw IP — detected by matching a
    /// known host or by looking like an address.
    var isAddressName: Bool {
        if trimmedCustomName != nil { return false }
        let trimmed = name.trimmingCharacters(in: .whitespaces)
        if hosts.contains(trimmed) { return true }
        return MacRecord.looksLikeAddress(trimmed)
    }

    /// The address to show/speak when `isAddressName` is true — the name itself is
    /// the address; otherwise the first host as a fallback.
    var displayAddress: String {
        isAddressName ? name.trimmingCharacters(in: .whitespaces) : (hosts.first ?? displayName)
    }

    private var trimmedCustomName: String? {
        guard let c = customName?.trimmingCharacters(in: .whitespacesAndNewlines), !c.isEmpty else { return nil }
        return c
    }

    private static func looksLikeAddress(_ s: String) -> Bool {
        if s.isEmpty { return false }
        // IPv4: four 0–255 octets.
        let octets = s.split(separator: ".", omittingEmptySubsequences: false)
        if octets.count == 4, octets.allSatisfy({ Int($0).map { (0...255).contains($0) } ?? false }) {
            return true
        }
        // IPv6: contains a colon and only hex digits / colons (allowing a %zone).
        if s.contains(":") {
            let core = s.split(separator: "%", maxSplits: 1).first.map(String.init) ?? s
            let allowed = CharacterSet(charactersIn: "0123456789abcdefABCDEF:")
            if core.unicodeScalars.allSatisfy({ allowed.contains($0) }) { return true }
        }
        return false
    }
}

/// Where a machine opened through another Mac is reached: that Mac's saved
/// record and the machine's slug among the machines it connects to.
struct MacVia: Codable, Equatable {
    let macId: UUID
    let slug: String
}
