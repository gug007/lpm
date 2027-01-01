import SwiftUI

extension View {
    /// A past session's long-press menu, opening over where it stopped.
    @ViewBuilder
    func resumeSessionMenu(_ session: AgentSession, project: String, model: AppModel,
                           onOpen: @escaping () -> Void) -> some View {
        if model.canReadPastAnswers {
            contextMenu {
                Button(action: onOpen) {
                    Label(session.openIn == nil ? "Resume" : "Go to Tab",
                          systemImage: session.openIn == nil ? "arrow.counterclockwise" : "arrow.right")
                }
            } preview: {
                ResumeSessionPeek(session: session, project: project, model: model)
            }
        } else {
            self
        }
    }
}

/// A past session's name over its last answer. As tall before the answer is in,
/// as the menu keeps the size its preview opened with.
struct ResumeSessionPeek: View {
    let session: AgentSession
    let project: String
    let model: AppModel

    private var answer: PastAnswer? { model.agentLaunch.pastAnswers[session.key] }

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            Text(session.title)
                .font(.headline)
                .lineLimit(2)
            VStack(alignment: .leading, spacing: 3) {
                Text("Last answer")
                    .font(.footnote)
                    .foregroundStyle(.secondary)
                Text(answer?.text ?? "")
                    .font(.subheadline)
                    .foregroundStyle(isSaid ? .primary : .secondary)
                    .lineLimit(5, reservesSpace: true)
            }
        }
        .padding(16)
        .frame(width: 320, alignment: .leading)
        .task { await model.readPastAnswer(session, project: project) }
    }

    private var isSaid: Bool {
        if case .said = answer { return true }
        return false
    }
}
