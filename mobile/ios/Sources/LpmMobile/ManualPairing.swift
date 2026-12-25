import Foundation

/// What someone types to pair by hand: the code and address lpm shows as
/// "0D8B-B028 · 192.168.1.40:8765". The desktop's manualDetails.ts sorts them the
/// same way.
struct ManualPairing: Equatable {
    var code = ""
    var host = ""
    var port = ""

    private static let codeInFront = try! NSRegularExpression(
        pattern: #"^(?:.*:\s+)?([0-9a-z]{4}-[0-9a-z]{4})(?:\s*[·•|,;]\s*|\s+)(\S.*)$"#, options: .caseInsensitive)
    // One colon only: an IPv6 address has more, and none of its parts is a port.
    private static let hostPort = try! NSRegularExpression(pattern: #"^([^\s:\[\]]+)\s*:\s*([^\s:/]*)$"#)
    private static let bracketed = try! NSRegularExpression(pattern: #"^\[([^\s\[\]]+)\]\s*(?::\s*([^\s:/]*))?$"#)

    /// Each detail in its own field, however they were typed. A port that can't be
    /// one stays in the address, for `problem` to point at.
    var sorted: ManualPairing {
        let shown = Self.match(Self.codeInFront, host.trimmed) ?? Self.match(Self.codeInFront, code.trimmed)
        let text = (shown?[1] ?? host).trimmed
        let own = (shown?[0] ?? code).trimmed
        guard let split = Self.hostAndPort(text), split.port.isEmpty || Self.isPort(split.port) else {
            return ManualPairing(code: own, host: text, port: port.trimmed)
        }
        return ManualPairing(code: own, host: split.host, port: split.port.isEmpty ? port.trimmed : split.port)
    }

    /// Why sorted details can't be tried; nil when they can.
    var problem: String? {
        var bad = Self.hostAndPort(host)?.port ?? ""
        if bad.isEmpty, !port.isEmpty, !Self.isPort(port) { bad = port }
        return bad.isEmpty ? nil : "\"\(bad)\" isn't a port. Use a number from 1 to 65535."
    }

    var portNumber: Int { Int(port) ?? Int(MacStore.defaultPort) }

    /// The code as lpm compares it.
    var cleanCode: String { code.filter { !$0.isWhitespace }.uppercased() }

    private static func hostAndPort(_ text: String) -> (host: String, port: String)? {
        guard let parts = match(hostPort, text) ?? match(bracketed, text) else { return nil }
        return (parts[0], parts[1])
    }

    private static func isPort(_ text: String) -> Bool {
        text.count <= 5 && text.allSatisfy { ("0"..."9").contains($0) } && (1...65535).contains(Int(text) ?? 0)
    }

    private static func match(_ regex: NSRegularExpression, _ text: String) -> [String]? {
        guard let found = regex.firstMatch(in: text, range: NSRange(text.startIndex..., in: text)) else { return nil }
        return (1...2).map { group in Range(found.range(at: group), in: text).map { String(text[$0]) } ?? "" }
    }
}

private extension String {
    var trimmed: String { trimmingCharacters(in: .whitespacesAndNewlines) }
}
