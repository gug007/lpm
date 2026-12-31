import Foundation

/// What the Host field of an SSH project takes besides a host: the line people
/// have for a server, `ssh -p 2222 deploy@web-1`, `deploy@web-1` or `web-1:2222`,
/// read by the desktop's rules (sshTarget.ts, sshHostLine.ts).
enum SshHostLine {
    static let hint = "Use user@server, -p for a port, -i for a key, or a name from ~/.ssh/config."

    /// What a line names, nil when it is a host by itself or can't be read.
    /// `port` is 0 when it names none.
    static func read(_ text: String) -> SshTarget? {
        let line = text.trimmingCharacters(in: .whitespacesAndNewlines)
        return isPlainHost(line) ? nil : parse(line)
    }

    /// Why a line can't be taken; nil for a host or a good line.
    static func problem(_ text: String) -> String? {
        let line = text.trimmingCharacters(in: .whitespacesAndNewlines)
        if isPlainHost(line) || parse(line) != nil { return nil }
        guard let option = words(line).first(where: { $0.hasMatch(#"^-[^pli]"#) })?.prefix(2) else { return hint }
        return "lpm can't keep \(option) here. Put it in ~/.ssh/config under a name, then type that name."
    }

    private static func isPlainHost(_ line: String) -> Bool {
        line.hasMatch(#"^(?:[^\s@/\[\]:]+|[^\s@/\[\]]*:[^\s@/\[\]]*:[^\s@/\[\]]*)?$"#)
    }

    private static func words(_ line: String) -> [String] {
        line.split(whereSeparator: \.isWhitespace).map(String.init)
    }

    private static func parse(_ line: String) -> SshTarget? {
        var rest = words(line)[...]
        if rest.count > 1, rest.first == "ssh" { rest.removeFirst() }
        var options: [Character: String] = [:]
        var destination: String?
        while let word = rest.popFirst() {
            if word.hasMatch(#"^-[pli]"#) {
                let value = String(word.dropFirst(2))
                guard let value = value.isEmpty ? rest.popFirst() : value else { return nil }
                options[word[word.index(after: word.startIndex)]] = value
            } else if destination != nil || word.hasPrefix("-") {
                return nil
            } else {
                destination = word
            }
        }
        guard var target = destination.flatMap(place) else { return nil }
        if let text = options["p"] {
            guard let port = port(text) else { return nil }
            target.port = port
        }
        if target.user.isEmpty { target.user = options["l"] ?? "" }
        target.key = options["i"] ?? ""
        return target
    }

    /// `user@host:port`. An IPv6 address has several colons, so its port needs
    /// brackets around the address.
    private static func place(_ destination: String) -> SshTarget? {
        guard !destination.contains("/") else { return nil }
        let at = destination.lastIndex(of: "@")
        let user = at.map { String(destination[..<$0]) } ?? ""
        let host = at.map { String(destination[destination.index(after: $0)...]) } ?? destination
        if at != nil, user.isEmpty { return nil }

        var address = host
        var portText: String?
        if host.hasPrefix("["), let close = host.lastIndex(of: "]") {
            let after = host[host.index(after: close)...]
            address = String(host[host.index(after: host.startIndex)..<close])
            guard after.isEmpty || after.hasMatch(#"^:\d+$"#), !address.contains(where: { "[]".contains($0) })
            else { return nil }
            portText = after.isEmpty ? nil : String(after.dropFirst())
        } else if host.hasMatch(#"^[^:]+:\d+$"#), let colon = host.lastIndex(of: ":") {
            address = String(host[..<colon])
            portText = String(host[host.index(after: colon)...])
        }
        guard !address.isEmpty else { return nil }
        guard let portText else { return SshTarget(host: address, user: user, port: 0, key: "") }
        return port(portText).map { SshTarget(host: address, user: user, port: $0, key: "") }
    }

    private static func port(_ text: String) -> Int? {
        guard text.hasMatch(#"^[0-9]+$"#), let port = Int(text), (1...65535).contains(port) else { return nil }
        return port
    }
}

private extension StringProtocol {
    func hasMatch(_ pattern: String) -> Bool {
        range(of: pattern, options: .regularExpression) != nil
    }
}
