import Foundation

/// Demo handlers for the paged message-History screen (query/paging, favorites, folders,
/// drafts, delete).
extension DemoServer {
    func registerHistoryHandlers() {
        seedHistoryFixtures()

        register("historyQuery") { [weak self] o in
            guard let self else { return }
            let project = (o["project"] as? String).flatMap { $0.isEmpty ? nil : $0 }
            let search = o["search"] as? String ?? ""
            let favoritesOnly = o["favoritesOnly"] as? Bool ?? false
            let folder = (o["folder"] as? String).flatMap { $0.isEmpty ? nil : $0 }
            var items = self.world.historyMessages
            if let project {
                let original = self.world.originalName(of: project)
                items = items.filter { self.world.originalName(of: $0.project) == original }
            }
            // A prompt sent several times is one row, where it was last sent.
            var rows = Dictionary(grouping: items, by: self.historyPrompt).values.map(self.historyRow)
            if favoritesOnly { rows = rows.filter(\.message.favorite) }
            else if let folder { rows = rows.filter { $0.message.folder == folder } }
            rows = rows.filter { HistorySearch.matches(search, [$0.message.text, $0.message.project]) }
            rows.sort { self.sentLater($0.message, $1.message) }
            if let before = o["before"] as? [String: Any],
               let at = (before["at"] as? NSNumber)?.intValue,
               let seq = (before["seq"] as? NSNumber)?.intValue {
                rows = rows.filter { $0.message.at < at || ($0.message.at == at && $0.message.seq < seq) }
            }
            let page = rows.prefix(60).map { row in
                self.historyItemDict(row.message).merging(["sends": row.sends]) { $1 }
            }
            self.push(["t": "historyQuery", "items": page, "hasMore": rows.count > page.count])
        }

        register("historySaveDraft") { [weak self] o in
            guard let self else { return }
            var text = o["message"] as? String
            if text == nil, let m = o["message"] as? [String: Any] { text = m["text"] as? String }
            if self.settleDraft(o["draft"] as? String, text: text ?? "", project: o["project"] as? String ?? "") {
                self.push(["t": "historySaveDraft", "ok": true])
                return
            }
            let nowMs = Int(Date().timeIntervalSince1970 * 1000)
            let seq = (self.world.historyMessages.map(\.seq).max() ?? 0) + 1
            self.world.historyMessages.append(DemoWorld.HistoryMessage(
                id: "hm-\(seq)", text: text ?? "", timestamp: nowMs, kind: "draft",
                project: o["project"] as? String ?? "", at: nowMs, seq: seq))
            self.push(["t": "historySaveDraft", "ok": true])
        }

        register("historyToggleFavorite") { [weak self] o in
            guard let self, let id = o["id"] as? String else { return }
            let sends = self.historySends(of: id, scope: o["scope"] as? String)
            guard !sends.isEmpty else {
                self.push(["t": "historyToggleFavorite", "id": id, "ok": false,
                           "error": "Message not found."])
                return
            }
            let favorite = !sends.contains { self.world.historyMessages[$0].favorite }
            for i in sends { self.world.historyMessages[i].favorite = favorite }
            self.push(["t": "historyToggleFavorite", "id": id, "ok": true, "favorite": favorite])
        }

        register("historySetFolder") { [weak self] o in
            guard let self, let id = o["id"] as? String else { return }
            let sends = self.historySends(of: id, scope: o["scope"] as? String)
            guard !sends.isEmpty else {
                self.push(["t": "historySetFolder", "ok": false, "error": "Message not found."])
                return
            }
            let folder = (o["folder"] as? String).flatMap { $0.isEmpty ? nil : $0 }
            for i in sends { self.world.historyMessages[i].folder = folder }
            self.push(["t": "historySetFolder", "ok": true])
        }

        register("historyDelete") { [weak self] o in
            guard let self, let id = o["id"] as? String else { return }
            let sends = self.historySends(of: id, scope: o["scope"] as? String).map { self.world.historyMessages[$0] }
            var deleted = sends.first { $0.id == id }.map(self.historyItemDict)
            let others = sends.filter { $0.id != id }.sorted(by: self.sentLater)
            if !others.isEmpty { deleted?["others"] = others.map(self.historyItemDict) }
            let gone = Set(sends.map(\.id))
            self.world.historyMessages.removeAll { gone.contains($0.id) }
            self.push(["t": "historyDelete", "ok": true, "deleted": deleted ?? NSNull()])
        }

        register("historyRestore") { [weak self] o in
            guard let self else { return }
            guard let given = o["message"] as? [String: Any], (given["id"] as? String)?.isEmpty == false else {
                self.push(["t": "historyRestore", "ok": false, "error": "Message not found."])
                return
            }
            for m in [given] + (given["others"] as? [[String: Any]] ?? []) {
                guard let id = m["id"] as? String,
                      !self.world.historyMessages.contains(where: { $0.id == id }) else { continue }
                let folder = m["folder"] as? String
                self.world.historyMessages.append(DemoWorld.HistoryMessage(
                    id: id, text: m["text"] as? String ?? "",
                    timestamp: (m["timestamp"] as? NSNumber)?.intValue ?? 0,
                    favorite: m["favorite"] as? Bool ?? false,
                    folder: self.world.historyFolders.contains { $0.id == folder } ? folder : nil,
                    kind: m["kind"] as? String ?? "sent", project: m["project"] as? String ?? "",
                    at: (m["at"] as? NSNumber)?.intValue ?? 0, seq: (m["seq"] as? NSNumber)?.intValue ?? 0))
            }
            self.push(["t": "historyRestore", "ok": true])
        }

        register("historyFolders") { [weak self] _ in
            guard let self else { return }
            let folders = self.world.historyFolders
                .sorted { $0.name.localizedCaseInsensitiveCompare($1.name) == .orderedAscending }
            self.push(["t": "historyFolders", "folders": folders.map(self.historyFolderDict)])
        }

        register("historyCreateFolder") { [weak self] o in
            guard let self else { return }
            let name = (o["name"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
            guard !name.isEmpty else {
                self.push(["t": "historyCreateFolder", "ok": false,
                           "error": "Folder name can't be empty."])
                return
            }
            if let existing = self.world.historyFolders
                .first(where: { $0.name.caseInsensitiveCompare(name) == .orderedSame }) {
                self.push(["t": "historyCreateFolder", "ok": true,
                           "folder": self.historyFolderDict(existing)])
                return
            }
            let next = (self.world.historyFolders
                .compactMap { Int($0.id.dropFirst("folder-".count)) }.max() ?? 0) + 1
            let folder = DemoWorld.HistoryFolder(id: "folder-\(next)", name: name)
            self.world.historyFolders.append(folder)
            self.push(["t": "historyCreateFolder", "ok": true,
                       "folder": self.historyFolderDict(folder)])
        }

        register("historyRenameFolder") { [weak self] o in
            guard let self else { return }
            let name = (o["name"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
            if !name.isEmpty, let i = self.world.historyFolders.firstIndex(where: { $0.id == o["id"] as? String }) {
                self.world.historyFolders[i].name = name
            }
            self.push(["t": "historyRenameFolder", "ok": true])
        }

        register("historyDeleteFolder") { [weak self] o in
            guard let self else { return }
            let byId = o["id"] as? String
            let byName = o["name"] as? String
            if let folder = self.world.historyFolders.first(where: {
                (byId != nil && $0.id == byId) || (byName != nil && $0.name == byName)
            }) {
                for i in self.world.historyMessages.indices
                where self.world.historyMessages[i].folder == folder.id {
                    self.world.historyMessages[i].folder = nil
                }
                self.world.historyFolders.removeAll { $0.id == folder.id }
            }
            self.push(["t": "historyDeleteFolder", "ok": true])
        }
    }

    /// A prompt opened from the saved draft `id`, stored in that draft's place, sent or
    /// saved again; false when it came from none.
    func settleDraft(_ id: String?, text: String, project: String, sent: Bool = false) -> Bool {
        guard let i = world.historyMessages.firstIndex(where: { $0.id == id && $0.kind == "draft" }) else { return false }
        let nowMs = Int(Date().timeIntervalSince1970 * 1000)
        world.historyMessages[i].text = text
        world.historyMessages[i].project = project
        world.historyMessages[i].timestamp = nowMs
        world.historyMessages[i].at = nowMs
        if sent { world.historyMessages[i].kind = "sent" }
        return true
    }

    // MARK: prompts sent more than once

    private func sentLater(_ a: DemoWorld.HistoryMessage, _ b: DemoWorld.HistoryMessage) -> Bool {
        a.at == b.at ? a.seq > b.seq : a.at > b.at
    }

    /// The same for every send of a prompt; a draft is one of its own.
    private func historyPrompt(_ m: DemoWorld.HistoryMessage) -> [String] {
        m.kind == "draft" ? [m.text, m.id] : [m.text]
    }

    private func historyRow(_ sends: [DemoWorld.HistoryMessage]) -> (message: DemoWorld.HistoryMessage, sends: Int) {
        let sorted = sends.sorted(by: sentLater)
        var message = sorted[0]
        message.favorite = sorted.contains(where: \.favorite)
        message.folder = sorted.lazy.compactMap(\.folder).first
        return (message, sorted.count)
    }

    /// Where the sends of a prompt are: in its project and the copies of it, or in every one.
    private func historySends(of id: String, scope: String?) -> [Int] {
        guard let message = world.historyMessages.first(where: { $0.id == id }) else { return [] }
        return world.historyMessages.indices.filter { i in
            let other = world.historyMessages[i]
            return historyPrompt(other) == historyPrompt(message)
                && (scope == "all" || world.originalName(of: other.project) == world.originalName(of: message.project))
        }
    }

    // MARK: history fixtures + builders

    private func seedHistoryFixtures() {
        let nowMs = Int(Date().timeIntervalSince1970 * 1000)
        let checkout = "folder-1"
        world.historyFolders = [DemoWorld.HistoryFolder(id: checkout, name: "Checkout")]

        var newestFirst: [(minutesAgo: Int, text: String, project: String, kind: String,
                           favorite: Bool, folder: String?)] = [
            (18, "Investigate the flaky checkout e2e — start with the payment mock timeouts",
             "storefront", "draft", false, nil),
            (42, "Fix the checkout button spacing on mobile", "storefront", "sent", false, checkout),
            (95, "Handle declined cards gracefully in the checkout flow",
             "storefront", "sent", true, checkout),
            (160, "Add rate limiting middleware to the gateway", "api-gateway", "sent", true, nil),
            (230, "Write unit tests for lib/payments.ts", "storefront", "sent", false, checkout),
            (310, "Fix the flicker when switching tabs on Android", "mobile-app", "sent", false, nil),
            (420, "Refactor CheckoutForm to use react-hook-form",
             "storefront", "sent", true, checkout),
            (560, "Draft a post about the Astro migration", "blog", "sent", false, nil),
            (700, "Fix Button focus ring in dark mode", "design-system", "sent", false, nil),
            (840, "Add loading skeletons to the product grid", "storefront", "sent", false, nil),
            (1_000, "Return 429 with Retry-After when the limiter trips",
             "api-gateway", "sent", false, nil),
            (1_200, "Plan the Q3 component audit — list components missing dark mode",
             "design-system", "draft", false, nil),
            (1_400, "Why is the cart badge not updating after adding an item?",
             "storefront", "sent", false, nil),
        ]

        let filler: [(String, String)] = [
            ("Add empty state to the order history page", "storefront"),
            ("Optimize product images with next/image", "storefront"),
            ("Add a promo code field to the cart summary", "storefront"),
            ("Debounce the header search input", "storefront"),
            ("Migrate the product page to server components", "storefront"),
            ("Add Apple Pay to the payment options", "storefront"),
            ("Tighten Lighthouse scores on the landing page", "storefront"),
            ("Fix the hydration warning on the cart drawer", "storefront"),
            ("Add structured logging with request IDs", "api-gateway"),
            ("Write a health check that verifies upstream connectivity", "api-gateway"),
            ("Profile the proxy hot path and cut allocations", "api-gateway"),
            ("Add graceful shutdown on SIGTERM", "api-gateway"),
            ("Cache upstream auth lookups for a minute", "api-gateway"),
            ("Add pull to refresh on the feed screen", "mobile-app"),
            ("Persist auth tokens in the secure store", "mobile-app"),
            ("Profile app startup and trim the bundle", "mobile-app"),
            ("Fix the keyboard avoiding view on the login screen", "mobile-app"),
            ("Add RSS feed generation", "blog"),
            ("Fix code block overflow on small screens", "blog"),
            ("Add reading time estimates to post headers", "blog"),
            ("Set up OG image generation for posts", "blog"),
            ("Add a Tooltip component with keyboard support", "design-system"),
            ("Document the color tokens in Storybook", "design-system"),
            ("Add size variants to the TextField component", "design-system"),
            ("Write visual regression tests for Button states", "design-system"),
        ]
        for pass in 0..<2 {
            for (i, item) in filler.enumerated() {
                let age = 1_600 + (pass * filler.count + i) * 710
                newestFirst.append((age, item.0, item.1, "sent", false, nil))
            }
        }

        var messages: [DemoWorld.HistoryMessage] = []
        for (i, e) in newestFirst.reversed().enumerated() {
            let at = nowMs - e.minutesAgo * 60_000
            messages.append(DemoWorld.HistoryMessage(
                id: "hm-\(i + 1)", text: e.text, timestamp: at, favorite: e.favorite,
                folder: e.folder, kind: e.kind, project: e.project, at: at, seq: i + 1))
        }
        world.historyMessages = messages
    }

    private func historyItemDict(_ m: DemoWorld.HistoryMessage) -> [String: Any] {
        var d: [String: Any] = [
            "id": m.id, "text": m.text, "images": [String: String](), "timestamp": m.timestamp,
            "favorite": m.favorite, "kind": m.kind, "project": m.project, "at": m.at, "seq": m.seq,
        ]
        if let folder = m.folder { d["folder"] = folder }
        return d
    }

    private func historyFolderDict(_ f: DemoWorld.HistoryFolder) -> [String: Any] {
        let count = Set(world.historyMessages.filter { $0.folder == f.id }.map(historyPrompt)).count
        return ["id": f.id, "name": f.name, "count": count]
    }
}
