import Foundation

/// Each copy on its own ports, as the Mac moves them (copyports.rs): the
/// original's ports up by the copy's slot times the step. Mirrors the desktop's
/// copyPorts.ts.
enum CopyPorts {
    /// How far apart the switch puts copies' ports: 3000 becomes 3100, 3200…
    static let step = 100

    /// One of the original's services that listens on a port, as its config writes it.
    struct PortedService: Equatable {
        let name: String
        let port: Int
        /// Its command names the port itself, so it starts there whatever $PORT says.
        let fixed: Bool
    }

    /// The project a copy was made from, or the project itself.
    static func original(of project: Project, in projects: [Project]) -> Project {
        guard project.isDuplicate else { return project }
        return projects.first { $0.name == project.parentName } ?? project
    }

    static func portedServices(_ original: Project) -> [PortedService] {
        original.allServices.compactMap { s in
            let port = s.configPort ?? s.port
            guard port > 0 else { return nil }
            return PortedService(name: s.name, port: port, fixed: names(port, in: s.configCmd))
        }
    }

    /// The slots the next `count` copies take: the lowest ones no copy holds.
    static func nextSlots(copies: [Project], step: Int, count: Int) -> [Int] {
        let taken = Set(copies.compactMap { c -> Int? in
            guard let offset = c.portOffset, step > 0, offset % step == 0 else { return nil }
            return offset / step
        }.filter { $0 > 0 })
        var slots: [Int] = []
        var slot = 1
        while slots.count < count {
            if !taken.contains(slot) { slots.append(slot) }
            slot += 1
        }
        return slots
    }

    /// "3100 · 3200 · 3300…": where a port lands in the copies about to be made.
    static func plan(_ port: Int, slots: [Int], step: Int, shown: Int = 3) -> String {
        let ports = slots.prefix(shown).map { String(port + $0 * step) }
        return ports.joined(separator: " · ") + (slots.count > shown ? "…" : "")
    }

    /// `web  3000 → 3100`, the names padded so the ports line up in a monospaced font.
    static func lines(_ services: [PortedService], slots: [Int], step: Int) -> [String] {
        let width = services.map(\.name.count).max() ?? 0
        return services.map { s in
            s.name.padding(toLength: width, withPad: " ", startingAt: 0)
                + "  \(s.port) → " + plan(s.port, slots: slots, step: step)
        }
    }

    /// Whether `cmd` names `port` on its own, not as part of a longer number or a `$` variable.
    /// `${PORT:-3000}` falls back to 3000 only when PORT is unset, and lpm sets PORT and
    /// LPM_PORT_* whenever the switch is on.
    static func names(_ port: Int, in cmd: String) -> Bool {
        let bare = cmd.replacingOccurrences(of: #"\$\{(PORT|LPM_PORT_\w+):?-[^}]*\}"#, with: "",
                                            options: .regularExpression)
        let chars = Array(bare)
        let needle = Array(String(port))
        guard !needle.isEmpty, chars.count >= needle.count else { return false }
        for start in 0...(chars.count - needle.count) where Array(chars[start..<start + needle.count]) == needle {
            let before = start == 0 ? nil : chars[start - 1]
            let after = start + needle.count < chars.count ? chars[start + needle.count] : nil
            let openBefore = before.map { !$0.isASCIIDigit && $0 != "$" } ?? true
            let openAfter = after.map { !$0.isASCIIDigit } ?? true
            if openBefore && openAfter { return true }
        }
        return false
    }
}

private extension Character {
    var isASCIIDigit: Bool { ("0"..."9").contains(self) }
}
