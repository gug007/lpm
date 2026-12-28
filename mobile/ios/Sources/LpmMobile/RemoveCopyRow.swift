import SwiftUI

struct RemoveCopyRow: View {
    let copy: CopyRemoval.Going
    let ticked: Bool
    let onToggle: () -> Void

    var body: some View {
        Button(action: onToggle) {
            HStack(alignment: .firstTextBaseline, spacing: 12) {
                Image(systemName: ticked ? "checkmark.circle.fill" : "circle")
                    .foregroundStyle(ticked ? Color.accentColor : Color.secondary)
                VStack(alignment: .leading, spacing: 2) {
                    Text(copy.project.label).foregroundStyle(ticked ? .primary : .secondary)
                    if copy.project.worktree {
                        Text("and its branch \(CopyRemoval.branch(of: copy.project))")
                            .font(.footnote)
                            .foregroundStyle(.secondary)
                    }
                    if !copy.checking, let note = CopyRemoval.rowNote(copy) {
                        Text(note).font(.footnote).foregroundStyle(.orange)
                    }
                    if let doing = CopyActivity(copy.project, now: Int(Date().timeIntervalSince1970 * 1000))?.label {
                        Text(doing).font(.footnote).foregroundStyle(.orange)
                    }
                }
                Spacer(minLength: 0)
            }
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityAddTraits(ticked ? .isSelected : [])
    }
}
