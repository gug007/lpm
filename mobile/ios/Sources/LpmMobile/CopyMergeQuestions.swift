import SwiftUI

/// Merging a copy into the project it was made from: the question, how it ended, and
/// what's next for the copy.
struct CopyMergeQuestions: ViewModifier {
    @Environment(AppModel.self) private var model
    @Environment(\.dismiss) private var dismiss
    let copy: Project
    @Binding var asking: Bool
    @State private var opensOriginal = false
    @State private var removing: [Project] = []

    private var merge: CopyMerge? { model.copyWork.merge(of: copy.name) }
    private var outcome: CopyMergeOutcome? { model.copyWork.outcomes[copy.name] }
    private var original: Project? { model.projects.first { $0.name == copy.parentName } }
    private var originalLabel: String { model.projectLabel(copy.parentName) }

    func body(content: Content) -> some View {
        content
            .alert("Merge into \(originalLabel)", isPresented: $asking, presenting: merge) { merge in
                if merge.open {
                    Button("OK", role: .cancel) {}
                } else {
                    Button("Cancel", role: .cancel) {}
                    Button("Merge") { model.copyWork.merge(copy.name) }
                }
            } message: { merge in
                Text(merge.question(original: originalLabel, item: copy.copyItem))
            }
            .alert(title, isPresented: ended, presenting: outcome) { outcome in
                if case .failed = outcome {} else if original != nil {
                    Button("Open \(originalLabel)") { opensOriginal = true }
                }
                if case .merged = outcome {
                    Button("Remove \(copy.copyItem)", role: .destructive) { removing = [copy] }
                }
                Button("Done", role: .cancel) {}
            } message: { outcome in
                switch outcome {
                case .merged(let stays): Text(stays ?? "")
                case .conflicts: Text("The merge stopped at conflicts. Resolve them in \(originalLabel)'s changes.")
                case .failed(let error): Text(error)
                }
            }
            .navigationDestination(isPresented: $opensOriginal) {
                if let original { ProjectDetail(project: original).environment(model) }
            }
            .modifier(RemoveCopiesQuestion(removing: $removing) { dismiss() })
    }

    private var title: String {
        switch outcome {
        case .conflicts: return "Conflicts in \(originalLabel)"
        case .failed: return "Couldn't merge into \(originalLabel)"
        case .merged, nil: return "Merged \(copy.label) into \(originalLabel)"
        }
    }

    private var ended: Binding<Bool> {
        Binding(get: { outcome != nil }, set: { if !$0 { model.copyWork.outcomes[copy.name] = nil } })
    }
}
