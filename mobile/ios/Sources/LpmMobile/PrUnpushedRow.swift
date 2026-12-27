import SwiftUI

/// On the merge section: the commits a merge would leave out, and pushing them, after a
/// pull when origin has commits of its own.
struct PrUnpushedRow: View {
    @Environment(AppModel.self) private var model
    let project: String
    let ahead: Int
    let behind: Int

    private var busy: Bool { model.git.pushing.contains(project) || model.git.pulling.contains(project) }
    private var verb: String { behind > 0 ? "Sync" : "Push" }

    var body: some View {
        HStack(spacing: 10) {
            Image(systemName: "exclamationmark.triangle").foregroundStyle(.orange).frame(width: 22)
            Text("\(ahead == 1 ? "1 commit" : "\(ahead) commits") not pushed yet won't be merged")
                .font(.subheadline)
                .foregroundStyle(.orange)
                .fixedSize(horizontal: false, vertical: true)
            Spacer(minLength: 8)
            Button(action: push) {
                ZStack {
                    Text(verb).opacity(busy ? 0 : 1)
                    if busy { ProgressView().controlSize(.small) }
                }
            }
            .buttonStyle(.bordered)
            .buttonBorderShape(.capsule)
            .controlSize(.small)
            .disabled(busy || model.macAway)
        }
        .padding(.vertical, 2)
    }

    private func push() {
        Haptics.tap()
        AppLock.shared.confirm("Push \(model.projectLabel(project))") {
            if behind > 0 { model.git.pushAgain(project, .pullFirst) } else { model.git.push(project) }
        }
    }
}
