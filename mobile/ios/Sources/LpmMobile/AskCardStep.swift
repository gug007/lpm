import SwiftUI

/// The step a question is about, as its conversation knows it, for the question's card to
/// show in place of what the screen says.
struct AskCardStep {
    /// What the agent wants, when the step says.
    var title: String?
    /// The file it's about.
    var path: String?
    /// Its parts; nil until they're read, the screen's words shown meanwhile.
    var content: AnyView?
    /// The lines its edit adds and removes.
    var counts: (added: Int, removed: Int)?
    /// Lines its parts fold away.
    var folded = 0
    /// A line of its change may run past the edge.
    var wraps = false
}
