/// The reply to bring to its first line as the turn it ends is over, for a reader who
/// followed the turn. The desktop's useConversationScroll.ts.
@MainActor
final class ConversationReplyLanding {
    /// What the last turn that's over ended on; nil until the chat is loaded.
    private var ended: String?
    private var landing: String?

    /// `last` is the chat's newest entry, and `reply` the row it's in when it's an answer.
    /// The entries the chat opens on aren't landing.
    func read(last: String?, reply: String?, live: Bool, loaded: Bool) -> String? {
        guard loaded else { return landing }
        guard let ended else {
            self.ended = last ?? ""
            return nil
        }
        if !live, ended != last {
            self.ended = last ?? ""
            landing = reply
        }
        return landing
    }
}
