import Foundation

/// Demo answers for the Last Turn review: Claude's last turn in storefront, which
/// changed two of the files that aren't committed. Mirrored in the Android demo.
extension DemoServer {
    private static let turnStart = String(repeating: "a", count: 40)
    private static let turnEnd = String(repeating: "b", count: 40)
    private static let turnFiles = [("components/CheckoutForm.tsx", "modified"), ("lib/payments.ts", "added")]

    func registerLastTurnHandlers() {
        register("gitTurnFiles") { [weak self] o in
            guard let self, let project = o["project"] as? String else { return }
            var turn: Any = NSNull()
            if project == "storefront" {
                turn = ["base": Self.turnStart, "head": Self.turnEnd, "at": Int(Date().timeIntervalSince1970 * 1000) - 12 * 60_000,
                        "agent": "claude", "running": false,
                        "files": Self.turnFiles.map { ["path": $0.0, "status": $0.1, "staged": false] }] as [String: Any]
            }
            self.pushAfter(0.3, ["t": "gitTurnFiles", "project": project, "ok": true, "turn": turn])
        }
        register("gitTurnDiffs") { [weak self] o in
            guard let self, let project = o["project"] as? String else { return }
            let entries = (o["paths"] as? [String] ?? []).map { path -> [String: Any] in
                guard Self.turnFiles.contains(where: { $0.0 == path }) else {
                    return ["path": path, "error": "The turn didn't change \(path)."]
                }
                return ["path": path, "diff": demoCannedDiffs[path] ?? "", "binary": false, "truncated": false]
            }
            self.pushAfter(0.2, ["t": "gitTurnDiffs", "project": project, "ok": true, "base": o["base"] ?? "",
                                 "head": o["head"] ?? "", "files": entries])
        }
    }
}
