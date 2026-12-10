import Foundation

// Reading what people paste into the MCP server form: a whole command line, as a
// README shows it, and a server's JSON from any agent's docs. The desktop's
// mcpParse.ts.

struct McpPastedEntry: Equatable {
    let key: String
    let value: String
}

struct McpPastedServer: Equatable {
    var name: String?
    var transport: McpTransport
    var command: String
    var args: [String]
    var url: String
    var env: [McpPastedEntry]
    var headers: [McpPastedEntry]
    /// How many more servers the snippet held, which the form leaves out.
    var others: Int
}

enum McpParse {
    /// A command line split the way a POSIX shell splits it: quotes group, a
    /// backslash escapes, and quotes themselves go.
    static func splitCommandLine(_ line: String) -> [String] {
        let chars = Array(line)
        var out: [String] = []
        var cur = ""
        var has = false
        var quote: Character?
        var i = 0
        while i < chars.count {
            let c = chars[i]
            defer { i += 1 }
            if let q = quote {
                if c == q {
                    quote = nil
                } else if c == "\\", q == "\"", i + 1 < chars.count {
                    i += 1
                    cur.append(chars[i])
                } else {
                    cur.append(c)
                }
                continue
            }
            if c == "\"" || c == "'" {
                quote = c
                has = true
            } else if c == "\\", i + 1 < chars.count {
                i += 1
                if chars[i] != "\n" {
                    cur.append(chars[i])
                    has = true
                }
            } else if c.isWhitespace {
                if has { out.append(cur) }
                cur = ""
                has = false
            } else {
                cur.append(c)
                has = true
            }
        }
        if has { out.append(cur) }
        return out
    }

    /// `KEY=value`, split at the first `=`.
    private static func assignment(_ word: String) -> (String, String)? {
        guard let eq = word.firstIndex(of: "="),
              word[..<eq].range(of: "^[A-Za-z_][A-Za-z0-9_]*$", options: .regularExpression) != nil
        else { return nil }
        return (String(word[..<eq]), String(word[word.index(after: eq)...]))
    }

    /// A pasted command line as the form's fields: `KEY=value` words before the
    /// command become environment variables.
    static func fromCommandLine(_ line: String) -> (command: String, args: [String], env: [McpPastedEntry])? {
        var words = splitCommandLine(line.trimmingCharacters(in: .whitespacesAndNewlines))
        var env: [McpPastedEntry] = []
        while words.count > 1, let (key, value) = assignment(words[0]) {
            words.removeFirst()
            env.append(McpPastedEntry(key: key, value: value))
        }
        guard let command = words.first else { return nil }
        return (command, Array(words.dropFirst()), env)
    }

    private static func strings(_ v: OrderedJSON?) -> [McpPastedEntry] {
        (v?.object ?? []).map { key, value in McpPastedEntry(key: key, value: value.string ?? value.text()) }
    }

    private static func isServer(_ v: OrderedJSON) -> Bool {
        guard v.object != nil else { return false }
        return ["command", "url", "httpUrl", "serverUrl"].contains { v[$0]?.string != nil } || v["command"]?.array != nil
    }

    private static func serverOf(_ def: OrderedJSON, name: String?, others: Int) -> McpPastedServer {
        let url = [def["url"], def["httpUrl"], def["serverUrl"]].lazy.compactMap { $0?.string }.first ?? ""
        let kind = def["type"]?.string?.lowercased() ?? ""
        // OpenCode writes the command and its arguments as one list.
        let commandList = def["command"]?.array.map { $0.compactMap(\.string) }
        if !url.isEmpty, commandList == nil, def["command"]?.string == nil {
            return McpPastedServer(name: name, transport: kind == "sse" ? .sse : .http, command: "", args: [], url: url,
                                   env: [], headers: strings(def["headers"] ?? def["http_headers"]), others: others)
        }
        let args = def["args"]?.array?.compactMap(\.string) ?? []
        let command: String
        if let commandList {
            command = commandList.first ?? ""
        } else {
            switch def["command"] {
            case nil, .null?: command = ""
            case .string(let s)?: command = s
            case let other?: command = other.text()
            }
        }
        return McpPastedServer(name: name, transport: .stdio, command: command,
                               args: commandList.map { Array($0.dropFirst()) } ?? args, url: "",
                               env: strings(def["env"] ?? def["environment"]), headers: [], others: others)
    }

    /// A server from a pasted snippet: `{"mcpServers": {"name": {…}}}` (Claude Code,
    /// Cursor, Gemini), `{"servers": …}` (VS Code), `{"mcp": …}` (OpenCode), a bare
    /// `{"name": {…}}`, or one definition on its own. Nil when it holds none.
    static func parseServerJson(_ text: String) -> McpPastedServer? {
        let lenient = { (t: String) in
            OrderedJSON.parse(t.replacingOccurrences(of: ",(\\s*[}\\]])", with: "$1", options: .regularExpression))
        }
        let trimmed = text.trimmingCharacters(in: .whitespacesAndNewlines)
        let wrapped = "{" + trimmed.replacingOccurrences(of: ",\\s*$", with: "", options: .regularExpression) + "}"
        guard let v = lenient(trimmed) ?? lenient(wrapped), v.object != nil else { return nil }
        if isServer(v) { return serverOf(v, name: nil, others: 0) }
        let map = [v["mcpServers"], v["servers"], v["mcp"], v["mcp_servers"], v].lazy.compactMap { $0 }
            .first { m in m.object?.contains { isServer($0.1) } == true }
        guard let named = map?.object?.filter({ isServer($0.1) }), let (name, def) = named.first else { return nil }
        return serverOf(def, name: name, others: named.count - 1)
    }

    private static let addFlagsWithValue: Set<String> = [
        "-s", "--scope", "-t", "--transport", "-e", "--env", "-H", "--header", "--url", "--bearer-token-env-var",
        "--timeout", "--description", "--include-tools", "--exclude-tools", "--client-id", "--callback-port",
    ]

    private static func isURL(_ s: String) -> Bool {
        s.range(of: "^https?://", options: .regularExpression) != nil
    }

    /// `claude mcp add`, `codex mcp add` or `gemini mcp add`, as a README shows it.
    static func fromAddCommand(_ line: String) -> McpPastedServer? {
        let words = splitCommandLine(line.trimmingCharacters(in: .whitespacesAndNewlines))
        let cli = (words.first ?? "").split(whereSeparator: { $0 == "/" || $0 == "\\" }).last.map(String.init) ?? ""
        guard ["claude", "codex", "gemini"].contains(cli), words.count > 2, words[1] == "mcp", words[2] == "add" else {
            return nil
        }
        var env: [McpPastedEntry] = []
        var headers: [McpPastedEntry] = []
        var positional: [String] = []
        var transport: McpTransport?
        var url = ""
        var i = 3
        // Once the name and a command are in, the rest are the command's own words;
        // flags can still follow a URL.
        let commandStarted = { positional.count >= 2 && !isURL(positional[1]) }
        while i < words.count, !commandStarted() {
            defer { i += 1 }
            let w = words[i]
            if w == "--" { break }
            var flag = w
            var inline: String?
            if w.hasPrefix("--"), let eq = w.firstIndex(of: "=") {
                flag = String(w[..<eq])
                inline = String(w[w.index(after: eq)...])
            }
            guard addFlagsWithValue.contains(flag) else {
                if !w.hasPrefix("-") { positional.append(w) }
                continue
            }
            var value = inline ?? ""
            if inline == nil {
                i += 1
                value = i < words.count ? words[i] : ""
            }
            switch flag {
            case "-e", "--env":
                if let (key, v) = assignment(value) { env.append(McpPastedEntry(key: key, value: v)) }
            case "-H", "--header":
                if let colon = value.firstIndex(of: ":"), colon > value.startIndex {
                    headers.append(McpPastedEntry(
                        key: value[..<colon].trimmingCharacters(in: .whitespacesAndNewlines),
                        value: value[value.index(after: colon)...].trimmingCharacters(in: .whitespacesAndNewlines)))
                }
            case "-t", "--transport":
                transport = value == "sse" ? .sse : value == "http" ? .http : .stdio
            case "--url":
                url = value
            case "--bearer-token-env-var":
                headers.append(McpPastedEntry(key: "Authorization", value: "Bearer ${\(value)}"))
            default:
                break
            }
        }
        var rest = positional + (i < words.count ? Array(words[i...]) : [])
        let name = rest.isEmpty ? nil : rest.removeFirst()
        if url.isEmpty, let first = rest.first, isURL(first), transport != .stdio {
            url = rest.removeFirst()
        }
        if !url.isEmpty {
            return McpPastedServer(name: name, transport: transport == .sse ? .sse : .http, command: "", args: [],
                                   url: url, env: [], headers: headers, others: 0)
        }
        guard let command = rest.first else { return nil }
        return McpPastedServer(name: name, transport: .stdio, command: command, args: Array(rest.dropFirst()), url: "",
                               env: env, headers: [], others: 0)
    }

    /// Anything pasted that describes a whole server: JSON, or an `mcp add` line.
    static func parsePasted(_ text: String) -> McpPastedServer? {
        let trimmed = text.trimmingCharacters(in: .whitespacesAndNewlines)
        return trimmed.hasPrefix("{") || trimmed.hasPrefix("\"") ? parseServerJson(text) : fromAddCommand(text)
    }
}
