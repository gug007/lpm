import SwiftUI

/// Says a new pull request will leave out what isn't committed, with the way to the
/// commit sheet. Nothing while everything is committed.
struct PrUncommittedNote: View {
    let count: Int
    let disabled: Bool
    let onCommit: () -> Void

    var body: some View {
        if count > 0 {
            Section {
                HStack(alignment: .firstTextBaseline, spacing: 10) {
                    Image(systemName: "doc").foregroundStyle(.orange).frame(width: 22)
                    VStack(alignment: .leading, spacing: 8) {
                        Text(Self.text(count)).font(.footnote).foregroundStyle(.secondary)
                            .fixedSize(horizontal: false, vertical: true)
                        Button(Self.button(count)) {
                            Haptics.tap()
                            onCommit()
                        }
                        .font(.footnote.weight(.semibold))
                        .buttonStyle(.borderless)
                        .disabled(disabled)
                    }
                }
                .padding(.vertical, 2)
            }
            .listRowBackground(Color(.secondarySystemGroupedBackground).overlay(Color.orange.opacity(0.12)))
        }
    }

    static func text(_ count: Int) -> String {
        count == 1
            ? "1 changed file isn't committed, so it won't be in this pull request."
            : "\(count) changed files aren't committed, so they won't be in this pull request."
    }

    static func button(_ count: Int) -> String { count == 1 ? "Commit it" : "Commit them" }
}
