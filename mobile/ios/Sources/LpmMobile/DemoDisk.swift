import Foundation

/// Demo handlers for the disk: the demo Mac starts low on space, and freeing what
/// comes back by itself takes a few seconds and makes room.
extension DemoServer {
    private static let diskFree: Int64 = 14_200_000_000
    private static let diskItems: [(group: String, name: String, bytes: Int64)] = [
        ("Build files", "storefront · .next", 13_400_000_000),
        ("Build files", "mobile-app · build", 9_200_000_000),
        ("Download caches", "npm", 9_400_000_000),
        ("Old test runs", "storefront", 3_800_000_000),
        ("Simulator pictures", "iPhone 18", 1_400_000_000),
    ]
    private static var diskComesBack: Int64 { diskItems.reduce(0) { $0 + $1.bytes } }

    func registerDiskHandlers() {
        register("disk") { [weak self] _ in self?.pushDisk(after: 0.2) }
        register("diskClean") { [weak self] _ in
            guard let self, self.world.diskStep == nil, !self.world.diskCleaned else { return }
            self.world.diskStep = 0
            self.pushAfter(0.2) { [weak self] in
                self.map { ["t": "diskClean", "ok": true, "state": $0.diskState(step: 0)] }
            }
            for step in 1...Self.diskItems.count {
                self.pushAfter(0.2 + Double(step) * 0.8) { [weak self] in
                    guard let self else { return nil }
                    let over = step == Self.diskItems.count
                    self.world.diskStep = over ? nil : step
                    self.world.diskCleaned = over
                    return ["t": "disk", "state": self.diskState(step: self.world.diskStep)]
                }
            }
        }
    }

    private func pushDisk(after delay: Double) {
        pushAfter(delay) { [weak self] in
            self.map { ["t": "disk", "state": $0.diskState(step: $0.world.diskStep)] }
        }
    }

    private func diskState(step: Int?) -> [String: Any] {
        let all = Self.diskComesBack
        let freed = world.diskCleaned ? all : Self.diskItems.prefix(step ?? 0).reduce(0) { $0 + $1.bytes }
        var groups: [[String: Any]] = []
        if step == nil && !world.diskCleaned {
            for item in Self.diskItems {
                if let at = groups.firstIndex(where: { $0["name"] as? String == item.group }) {
                    groups[at]["bytes"] = (groups[at]["bytes"] as? Int64 ?? 0) + item.bytes
                } else {
                    groups.append(["name": item.group, "bytes": item.bytes])
                }
            }
        }
        let comesBack: [String: Any] = ["bytes": groups.isEmpty ? 0 : all, "groups": groups]
        let cleaning: [String: Any]? = step.map {
            ["freed": freed, "of": all, "name": Self.diskItems[$0].name]
        }
        let cleaned: [String: Any]? = world.diskCleaned ? ["freed": all, "problem": NSNull()] : nil
        return [
            "low": !world.diskCleaned,
            "free": Self.diskFree + freed,
            "total": Int64(494_000_000_000),
            "comesBack": comesBack,
            "cleaning": cleaning ?? NSNull(),
            "cleaned": cleaned ?? NSNull(),
        ]
    }
}
