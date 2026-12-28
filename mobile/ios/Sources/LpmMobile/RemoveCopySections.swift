import SwiftUI

/// What removing one copy deletes, and the work that exists only in it.
struct RemoveCopySections: View {
    let going: CopyRemoval.Going
    let onReview: () -> Void

    var body: some View {
        let work = CopyRemoval.lost(with: going)
        Section {
            Text(CopyRemoval.deletes(going.project, keepsBranch: going.keepsBranch))
            if let cleanup = CopyRemoval.cleanupNote([going.cleanup]) {
                Text(cleanup).font(.subheadline).foregroundStyle(.secondary)
            }
            CopyActivityLine(copy: going.project)
        }
        if going.checking {
            Section { CheckingCopiesLine() }
        } else if going.isUnknown {
            Section {
                Label("Couldn't check for unsaved work.", systemImage: "exclamationmark.triangle")
                    .foregroundStyle(.orange)
            }
        }
        if !going.checking, !work.isEmpty {
            Section(going.isUnknown ? "Last seen here" : "Work that exists only here") {
                ForEach(work, id: \.text) { CopyWorkRow(work: $0) }
                if work.contains(where: \.reviewable) {
                    Button("Review Changes", action: onReview)
                }
            }
        }
        if !going.checking, let note = CopyRemoval.pullRequestNote(going) {
            Section { Text(note).font(.subheadline).foregroundStyle(.secondary) }
        }
    }
}
