import Foundation

/// Demo Mode's merged copies: any whose pull request was merged from this phone.
extension DemoServer {
    func registerMergedCopiesHandlers() {
        register("mergedCopies") { [weak self] _ in
            guard let self else { return }
            let copies: [[String: Any]] = self.world.projects.compactMap { p in
                guard !p.parentName.isEmpty, self.world.ciMerged.contains(p.name) else { return nil }
                return ["project": p.name, "number": 42, "title": self.world.ciCreated[p.name]?.title ?? "",
                        "clean": self.world.git[p.name]?.files.isEmpty ?? true]
            }
            self.push(["t": "mergedCopies", "copies": copies])
        }
    }
}
