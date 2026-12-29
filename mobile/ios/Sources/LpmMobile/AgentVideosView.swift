import SwiftUI

/// The videos the chat's agent makes for one prompt, at the end of what came of it: one
/// as large as a video in a reply, several side by side where there's room.
struct AgentVideosView: View {
    let place: AgentVideoPlace
    let actions: ConversationRowActions

    var body: some View {
        let several = place.ids.count > 1
        LazyVGrid(columns: several ? [GridItem(.adaptive(minimum: 260), spacing: 10)] : [GridItem(.flexible())],
                  spacing: 12) {
            ForEach(place.ids, id: \.self) { id in
                AgentVideoFigure(id: id, since: place.since, several: several, actions: actions)
            }
        }
    }
}
