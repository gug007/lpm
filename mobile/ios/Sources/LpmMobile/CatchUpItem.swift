import Foundation

/// An unread reply in Catch up, kept whole from when it was queued: reading goes on
/// behind the Lock Screen after the Mac's link has closed.
struct CatchUpItem: Identifiable, Equatable {
    let reply: AgentReply
    /// When the Mac stamped the finish, which an answer to it names.
    let ts: Int

    var id: String { "\(reply.id)\u{0}\(reply.at)" }

    /// The reply's sentences; empty while the phone has no text for it.
    var sentences: [SpeechSegment] { reply.text.map(SpeechText.segments) ?? [] }

    /// What the voice says first: whose reply it is, and how its turn ended when that's
    /// a problem or all there is to say.
    func opening(saysEnd: Bool) -> String {
        let whose = "\(reply.row.title), in \(reply.project)"
        if reply.row.state == .error { return whose + ", stopped with a problem." }
        return whose + (saysEnd ? ", finished." : ".")
    }

    /// "storefront · Claude Code · finished 8m ago"
    func detail(now: Date) -> String {
        let end = reply.row.state == .error ? "stopped with a problem" : "finished"
        return "\(reply.project) · \(reply.row.provider) · \(end) \(reply.ago(now: now))"
    }
}

extension AppModel {
    /// The unread replies as Messages lists them, newest first.
    func catchUpItems() -> [CatchUpItem] {
        agentReplies().filter(\.unread).map { reply in
            let project = projects.first { $0.name == reply.project }
            let entry = project?.statusEntries.first { $0.key == reply.row.id }
            return CatchUpItem(reply: reply, ts: entry?.timestamp ?? reply.at)
        }
    }

    /// The Mac whose agents take a reply from here: their own Mac, not one reached
    /// through another.
    var catchUpServer: String? {
        guard let record = activeRecord, record.via == nil,
              client?.hostFeatures.contains(LpmClient.answerAgentFeature) == true else { return nil }
        return record.serverId
    }

    /// Marks the replies heard in Catch up read, while they're still what their agents
    /// left. False while the Mac can't be told.
    func markCaughtUp(_ items: [CatchUpItem]) -> Bool {
        guard case .ready = connection, projectsLoaded, link.listAsOf == nil else { return false }
        let heard = Set(items.map(\.id))
        for item in catchUpItems() where heard.contains(item.id) && canMarkAgentSeen(item.reply.row) {
            markAgentsSeen(item.reply.row.keys, project: item.reply.project)
        }
        return true
    }
}
