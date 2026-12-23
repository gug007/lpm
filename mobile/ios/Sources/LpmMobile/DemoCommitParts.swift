import Foundation

/// Demo answers for committing only some of a file's changes: what they are, and the
/// file with the rest of them once those are in. Mirrored in the Android demo.
extension DemoServer {
    func registerCommitPartsHandlers() {
        register("gitFileParts") { [weak self] o in
            guard let self, let project = o["project"] as? String, let path = o["path"] as? String else { return }
            self.pushAfter(0.2) { [weak self] in
                guard let self else { return nil }
                return ["t": "gitFileParts", "project": project, "path": path, "reqId": o["reqId"] ?? NSNull(),
                        "ok": true, "file": self.demoFileParts(project, path) as Any? ?? NSNull()]
            }
        }
    }

    private func demoFileParts(_ project: String, _ path: String) -> [String: Any]? {
        guard world.git[project]?.files.first(where: { $0.path == path })?.status == "modified" else { return nil }
        let diff = demoDiff(project: project, path: path)
        return ["stamp": Self.demoPartsStamp(diff), "diff": diff,
                "parts": CommitFileChanges.changes(in: diff).count, "modeChanged": false]
    }

    /// Commits the picked changes of the files in `parts`, and leaves the others
    /// uncommitted; the refusal when a file isn't as it was picked.
    func demoCommitParts(_ parts: [[String: Any]], in repo: inout DemoWorld.GitRepo, _ project: String) -> String? {
        for part in parts {
            let path = part["path"] as? String ?? ""
            let diff = demoDiff(project: project, path: path)
            guard let at = repo.files.firstIndex(where: { $0.path == path }),
                  part["stamp"] as? String == Self.demoPartsStamp(diff) else {
                return "\(path) changed after you picked its changes. Check it again."
            }
            let left = Self.demoDiffLeft(diff, committed: Set(part["parts"] as? [Int] ?? []))
            if let left {
                repo.files[at].diff = left
                repo.files[at].stamp += "+"
            } else {
                repo.files.remove(at: at)
            }
        }
        return nil
    }

    private static func demoPartsStamp(_ diff: String) -> String { "demo-\(diff.utf8.count)" }

    /// `diff` once the changes in `committed` are part of the last commit; nil when
    /// that is all of them.
    static func demoDiffLeft(_ diff: String, committed: Set<Int>) -> String? {
        let lines = diff.components(separatedBy: "\n")
        guard let first = lines.firstIndex(where: { $0.hasPrefix("@@") }) else { return nil }
        var out = Array(lines[..<first])
        var change = -1
        var shift = 0
        var at = first
        while at < lines.count {
            let end = lines[(at + 1)...].firstIndex { $0.hasPrefix("@@") } ?? lines.count
            var hunk: [String] = []
            var inChange = false
            for line in lines[(at + 1)..<end] {
                let changed = line.hasPrefix("+") || line.hasPrefix("-")
                if changed, !inChange { change += 1 }
                inChange = changed
                if !changed || !committed.contains(change) {
                    hunk.append(line)
                } else if line.hasPrefix("+") {
                    hunk.append(" " + line.dropFirst())
                }
            }
            let added = hunk.filter { $0.hasPrefix("+") }.count
            let removed = hunk.filter { $0.hasPrefix("-") }.count
            if added + removed > 0, let (old, _, new, _) = CommitFileChanges.header(lines[at]) {
                let context = lines[at].components(separatedBy: "@@").dropFirst(2).joined(separator: "@@")
                out.append("@@ -\(old + shift),\(hunk.count - added) +\(new),\(hunk.count - removed) @@\(context)")
                out += hunk
            }
            // What went in moves the last commit's lines below it.
            let was = lines[(at + 1)..<end].filter { !$0.hasPrefix("+") }.count
            shift += hunk.count - added - was
            at = end
        }
        return out.count > first ? out.joined(separator: "\n") : nil
    }
}
