import Foundation

/// Demo handlers for searching notes: a project's own notebook, and those of the Mac's
/// other projects.
extension DemoServer {
    func registerNotesSearchHandlers() {
        register("notesSearch") { [weak self] o in
            guard let self, let project = o["project"] as? String,
                  let query = o["query"] as? String else { return }
            let notebook = self.world.originalName(of: project)
            let limit = (o["limit"] as? NSNumber)?.intValue ?? 50
            self.pushAfter(0.35) { [weak self] in
                guard let self else { return nil }
                return ["t": "notesSearch", "project": project, "query": query, "ok": true,
                        "hits": self.noteHits(notebook, query: query, limit: limit)]
            }
        }

        register("notesMentions") { [weak self] o in
            guard let self, let project = o["project"] as? String else { return }
            let query = o["query"] as? String ?? ""
            let limit = (o["limit"] as? NSNumber)?.intValue ?? 20
            self.pushAfter(0.2, ["t": "notesMentions", "project": project, "query": query,
                                 "reqId": o["reqId"] ?? "", "ok": true,
                                 "notes": self.mentionNotes(self.world.originalName(of: project), query: query, limit: limit)])
        }

        register("notesSearchOthers") { [weak self] o in
            guard let self, let project = o["project"] as? String,
                  let query = o["query"] as? String else { return }
            let notebook = self.world.originalName(of: project)
            let limit = (o["limit"] as? NSNumber)?.intValue ?? 50
            self.pushAfter(0.45) { [weak self] in
                guard let self else { return nil }
                let hits = self.world.noteChats.keys.sorted()
                    .filter { $0 != notebook }
                    .flatMap { other in
                        self.noteHits(other, query: query, limit: limit).map { $0.merging(["project": other]) { a, _ in a } }
                    }
                    .sorted { ($0["ts"] as? Int ?? 0) > ($1["ts"] as? Int ?? 0) }
                return ["t": "notesSearchOthers", "project": project, "query": query, "ok": true,
                        "hits": Array(hits.prefix(max(limit, 1)))]
            }
        }
    }

    private func mentionNotes(_ project: String, query: String, limit: Int) -> [[String: Any]] {
        let words = query.split(whereSeparator: \.isWhitespace)
        let titles = Dictionary(uniqueKeysWithValues: (world.noteChats[project] ?? []).map { ($0.id, $0.title) })
        return (world.noteMessages[project] ?? [])
            .filter { note in
                !note.text.isEmpty && words.allSatisfy { note.text.range(of: $0, options: .caseInsensitive) != nil }
            }
            .sorted { $0.ts == $1.ts ? $0.seq > $1.seq : $0.ts > $1.ts }
            .prefix(max(limit, 1))
            .map { ["id": $0.id, "chatTitle": titles[$0.chatId] ?? "", "ts": $0.ts, "text": $0.text] }
    }

    private func noteHits(_ project: String, query: String, limit: Int) -> [[String: Any]] {
        let words = query.lowercased().split(whereSeparator: \.isWhitespace).map(String.init)
        guard !words.isEmpty else { return [] }
        let holds = { (text: String, word: String) in text.range(of: word, options: .caseInsensitive) != nil }
        let titles = Dictionary(uniqueKeysWithValues: (world.noteChats[project] ?? []).map { ($0.id, $0.title) })
        return (world.noteMessages[project] ?? [])
            .filter { note in
                words.allSatisfy { w in holds(note.text, w) || note.attachments.contains { holds($0.name, w) } }
            }
            // Newest first across every chat, so this orders on the timestamp
            // rather than the per-chat paging seq.
            .sorted { $0.ts == $1.ts ? $0.seq > $1.seq : $0.ts > $1.ts }
            .prefix(max(limit, 1))
            .map { note -> [String: Any] in
                ["id": note.id, "chatId": note.chatId,
                 "chatTitle": titles[note.chatId] ?? "",
                 "ts": note.ts,
                 "snippet": noteSnippet(note.text, term: words.first { holds(note.text, $0) } ?? words[0]),
                 "files": note.attachments.filter { f in words.contains { holds(f.name, $0) } }
                    .map { ["name": $0.name, "size": $0.size] as [String: Any] }]
            }
    }
}

/// A window around the match, matching the Mac's 80-before / 160-after budget.
private func noteSnippet(_ text: String, term: String) -> String {
    let before = 80, after = 160
    guard let match = text.range(of: term, options: .caseInsensitive) else {
        return text.count <= before + after ? text : String(text.prefix(before + after)) + "…"
    }
    let start = text.index(match.lowerBound, offsetBy: -before, limitedBy: text.startIndex)
        ?? text.startIndex
    let end = text.index(match.upperBound, offsetBy: after, limitedBy: text.endIndex) ?? text.endIndex
    return (start > text.startIndex ? "…" : "") + String(text[start..<end])
        + (end < text.endIndex ? "…" : "")
}
