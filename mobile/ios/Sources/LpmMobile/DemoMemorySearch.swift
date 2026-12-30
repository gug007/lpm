import Foundation

/// Demo handler for a search over the whole text of a project's memory sessions,
/// which the phone holds only the start of.
extension DemoServer {
    func registerMemorySearchHandler() {
        register("memorySearch") { [weak self] o in
            guard let self, let project = o["project"] as? String else { return }
            let query = o["query"] as? String ?? ""
            let words = query.lowercased().split(whereSeparator: \.isWhitespace).map(String.init)
            self.pushAfter(0.25) { [weak self] in
                guard let self else { return nil }
                return ["t": "memorySearch", "project": project, "query": query, "ok": true,
                        "hits": self.memoryHits(project, words)]
            }
        }
    }

    private func memoryHits(_ project: String, _ words: [String]) -> [[String: Any]] {
        sortedMemoryDocs(world.originalName(of: project)).compactMap { doc in
            let title = doc.title.lowercased()
            let all = "\(title)\n\(doc.name)\n\(doc.content.lowercased())"
            guard words.allSatisfy(all.contains) else { return nil }
            let missing = words.filter { !title.contains($0) }
            var line = "", most = 0
            for candidate in doc.content.components(separatedBy: "\n") {
                let held = missing.filter(candidate.lowercased().contains).count
                if held > most { (line, most) = (candidate, held) }
            }
            return ["name": doc.name, "line": line.trimmingCharacters(in: .whitespaces)]
        }
    }
}
