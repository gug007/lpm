import SwiftUI

/// The projects a sentence could have meant, a tap each, and the rest behind Other….
struct TalkCandidates: View {
    @Environment(AppModel.self) private var model
    let candidates: [String]
    let part: Int?

    static let shown = 3

    private var talk: TalkStore { model.talk }

    var body: some View {
        FlowLayout(spacing: 6) {
            ForEach(candidates.prefix(Self.shown), id: \.self) { name in
                Button(talk.projectTitle(name)) {
                    Haptics.tap()
                    talk.edit(part) { $0.project = name }
                }
            }
            TalkProjectMenu(project: "", candidates: candidates, part: part) {
                Text("Other…")
            }
            .menuStyle(.button)
        }
        .buttonStyle(.bordered)
        .controlSize(.small)
        .padding(.top, 4)
    }
}

/// Every project, the ones the sentence could mean first, to pick the plan's from.
struct TalkProjectMenu<Label: View>: View {
    @Environment(AppModel.self) private var model
    let project: String
    let candidates: [String]
    let part: Int?
    @ViewBuilder let label: Label

    private var talk: TalkStore { model.talk }

    var body: some View {
        Menu {
            Picker("Project", selection: Binding(get: { project }, set: { name in
                talk.edit(part) { $0.project = name }
            })) {
                ForEach(talk.projectChoices(candidates)) { Text(talk.projectTitle($0)).tag($0.name) }
            }
        } label: {
            label
        }
    }
}
