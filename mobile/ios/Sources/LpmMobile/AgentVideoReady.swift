import Foundation

/// A video of the agent's that got ready while the reader was further up, until they get
/// to the end or go to it: what the button back to the end says first.
struct AgentVideoReady: Equatable {
    private var making: Set<String> = []
    private var ready: String?

    mutating func read(_ videos: [AgentVideo], seesEnd: Bool) {
        for video in videos {
            if video.stage == .making {
                making.insert(video.id)
            } else if making.remove(video.id) != nil, video.stage == .ready, !seesEnd {
                ready = video.id
            }
        }
        if !videos.contains(where: { $0.id == ready && $0.stage == .ready }) { ready = nil }
    }

    mutating func seen() { ready = nil }

    /// The row it's in; nil with none to say, or once a reply shows it.
    func row(in rows: [ConversationRow]) -> String? {
        guard let ready else { return nil }
        return rows.first { if case .videos(let place) = $0 { place.ids.contains(ready) } else { false } }?.id
    }
}
