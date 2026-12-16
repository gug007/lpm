import Foundation

/// Whether a block of plain text holds commands, as the desktop's code blocks tell
/// (`plainCommands.ts`): agents often leave the language off one. It's a session that
/// opens at a "$ " prompt, or a few lines that each start with a known tool and don't
/// read as a sentence or as output.
enum PlainCommands {
    private static let tools = Set("""
        npm npx pnpm pnpx yarn bun bunx deno node corepack nvm fnm tsc tsx vite vitest jest eslint turbo nx prisma drizzle-kit \
        git gh glab docker docker-compose podman kubectl helm terraform ansible-playbook \
        cargo rustup go python python3 pip pip3 pipx uv uvx poetry pytest ruby gem bundle rails rake php composer \
        java mvn gradle dotnet swift xcodebuild xcrun xcodegen pod flutter dart adb make cmake \
        brew apt apt-get dnf yum pacman winget choco scoop systemctl journalctl launchctl \
        cd ls cat mkdir rm cp mv chmod chown ln curl wget ssh scp rsync tar unzip grep rg sed awk jq tail source lsof openssl ffmpeg \
        psql mysql sqlite3 redis-cli mongosh vercel netlify wrangler supabase firebase flyctl heroku aws gcloud az \
        claude codex gemini opencode lpm
        """.split(separator: " ").map(String.init))

    /// Bare words a sentence has and a command's arguments don't, and the ones npm
    /// opens its own output with.
    private static let sentenceWords = Set("""
        a an the is are was were be to of and or not it you your this that sure should will can has have \
        err! error warn notice
        """.split(separator: " ").map(String.init))

    private static let maxLines = 12

    static func reads(_ code: String) -> Bool {
        let text = code.trimmingCharacters(in: .whitespacesAndNewlines)
        if matches(text, #"^\$ [^\s\d]"#) { return true }
        let lines = text.components(separatedBy: "\n")
        guard lines.count <= maxLines else { return false }
        var found = false
        var continued = false
        for raw in lines {
            let line = raw
                .replacingOccurrences(of: #""[^"]*"|'[^']*'"#, with: "''", options: .regularExpression)
                .replacingOccurrences(of: #"(^|\s+)#.*$"#, with: "", options: .regularExpression)
                .trimmingCharacters(in: .whitespacesAndNewlines)
            if !continued, !line.isEmpty {
                guard isCommand(line) else { return false }
                found = true
            }
            continued = line.hasSuffix("\\")
        }
        return found
    }

    private static func isCommand(_ line: String) -> Bool {
        if matches(line, #"[A-Za-z0-9_][.!?:,]$"#) { return false }
        let words = line.components(separatedBy: " ")
        guard let start = words.firstIndex(where: { $0 != "sudo" && !matches($0, #"^[A-Za-z_][A-Za-z0-9_]*="#) })
        else { return false }
        let program = words[start]
        let args = words[(start + 1)...]
        let isScript = matches(program, #"^\.\.?/([A-Za-z0-9_-]+/)*[A-Za-z0-9_-]+(\.sh)?$"#)
        guard let first = args.first else { return isScript && program.hasSuffix(".sh") }
        guard isScript || tools.contains(program) else { return false }
        // "node 20" lists a version, and a gap after the name lines up a column.
        if first.isEmpty || (args.count == 1 && matches(first, #"^v?[0-9][0-9.]*$"#)) { return false }
        return !args.contains { sentenceWords.contains($0.lowercased()) }
    }

    private static func matches(_ text: String, _ pattern: String) -> Bool {
        text.range(of: pattern, options: .regularExpression) != nil
    }
}
