import UserNotifications

/// News in the Mac's own words: Monday's weekly recap, a limit reminder, Keep
/// awake letting go, a mail account that stopped listening, its disk getting full or
/// cleaned up, CI on a commit pushed from it, a command this phone asked about
/// ending, or a tab sent from it. A tap opens `target` on that Mac (the recap of the
/// week it names, Usage, the card that frees disk space, or the Mac's own page), the
/// project CI is about, with whose other notifications it's grouped, or the tab.
enum MacNoticeContent {
    private static let targets: Set = ["recap", "usage", "keepAwake", "ci", "generate", "signin", "share", "openTab", "tellWhen"]

    static func target(of payload: [String: Any]) -> String? {
        (payload["target"] as? String).flatMap { targets.contains($0) ? $0 : nil }
    }

    /// False when the payload lacks what its target needs, so nothing was filled in.
    static func fill(_ content: UNMutableNotificationContent, from payload: [String: Any], target: String) -> Bool {
        guard let title = payload["title"] as? String, !title.isEmpty else { return false }
        let project = payload["project"] as? String ?? ""
        if ["ci", "openTab", "tellWhen"].contains(target) && project.isEmpty { return false }
        let tab = payload["terminalId"] as? String ?? ""
        if target == "openTab" && tab.isEmpty { return false }
        content.title = title
        content.body = payload["body"] as? String ?? ""
        content.threadIdentifier = project.isEmpty ? target : project
        if !project.isEmpty { content.filterCriteria = project }
        var info = content.userInfo
        let opensTab = !tab.isEmpty && ["openTab", "tellWhen"].contains(target)
        info["target"] = opensTab ? "terminal" : target == "tellWhen" ? "project" : target
        if opensTab { info["terminalId"] = tab }
        if target == "tellWhen" { info["lpm.inApp"] = true }
        for key in ["week", "serverId", "project"] {
            if let value = payload[key] as? String, !value.isEmpty { info[key] = value }
        }
        for (key, value) in DiskNotice(payload: payload)?.userInfo ?? [:] { info[key] = value }
        content.userInfo = info
        return true
    }
}
