import SwiftUI

/// The sentence the plan or answer came from, as it was heard or typed, and the
/// changes said to the plan since; for a change that couldn't be made, only what was
/// said as the change. Change keeps the plan and asks what to change.
struct TalkHeard: View {
    @Environment(AppModel.self) private var model
    var offersChange = false

    private var talk: TalkStore { model.talk }

    var body: some View {
        HStack(alignment: .top, spacing: 8) {
            VStack(alignment: .leading, spacing: 2) {
                Text(talk.changing ? "Change: “\(talk.text)”" : "“\(talk.text)”")
                    .font(.callout)
                if !talk.changing {
                    ForEach(Array(talk.changes.enumerated()), id: \.offset) { _, change in
                        Text("Changed: “\(change)”")
                            .font(.footnote)
                            .foregroundStyle(.secondary)
                    }
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .fixedSize(horizontal: false, vertical: true)
            if offersChange {
                Button {
                    talk.sayChange()
                } label: {
                    Label("Change", systemImage: "wand.and.stars")
                        .font(.subheadline)
                        .frame(minHeight: 28)
                }
                .accessibilityLabel("Say what to change")
            }
        }
        .padding(.vertical, 10)
        .padding(.horizontal, 12)
        .background(Color(.secondarySystemBackground), in: RoundedRectangle(cornerRadius: 12))
    }
}
