import Foundation

/// What a chat's answers know of their videos, and how to ask for one. Read by the
/// buttons and figures alone, so a video on its way doesn't draw the answers again.
@Observable @MainActor
final class ConversationVideos {
    /// By the answer's entry; nil where none can be made.
    var made: [String: AnswerVideo]?
    /// The videos the agent itself makes, by id.
    var agent: [String: AgentVideo] = [:]
    /// Why none can be made, where the Mac says.
    var off: String?
    /// The answer whose depth is being picked.
    var asking: Answer?
    /// The video open in the player.
    var watching: AnswerVideo?
    @ObservationIgnored var start: (_ item: String, _ depth: AnswerVideoDepth, _ quality: VideoQuality?) -> Void = { _, _, _ in }
    /// Makes a finished one again at another quality, its script and voice kept.
    @ObservationIgnored var remake: (_ video: AnswerVideo, _ quality: VideoQuality) -> Void = { _, _ in }
    /// Takes away a video, or word of one that didn't finish, by its id.
    @ObservationIgnored var remove: (_ id: String) -> Void = { _ in }

    struct Answer: Identifiable { let id: String }

    /// The button shows, dimmed where there's a reason none can be made.
    var offered: Bool { made != nil || off != nil }
}
