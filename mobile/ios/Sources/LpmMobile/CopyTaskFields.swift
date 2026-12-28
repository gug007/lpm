import SwiftUI

/// What the new copies' agents are asked: one task for all, or one for each copy.
struct CopyTaskFields: View {
    @Binding var options: DuplicateOptions
    let offersEach: Bool

    var body: some View {
        if offersEach {
            Picker("Task", selection: Binding(get: { options.promptEach }, set: { options.setPromptEach($0) })) {
                Text("Same task").tag(false)
                Text("One each").tag(true)
            }
            .pickerStyle(.segmented)
        }
        if offersEach, options.promptEach {
            ForEach(Array(options.prompts.indices), id: \.self) { i in
                VStack(alignment: .leading, spacing: 4) {
                    Text(name(i)).font(.footnote).foregroundStyle(.secondary)
                    TextField("Task for copy \(i + 1)", text: $options.prompts[i], axis: .vertical)
                        .lineLimit(1...4)
                }
            }
        } else {
            TextField("Prompt for an AI agent (optional)", text: $options.prompt, axis: .vertical)
                .lineLimit(1...4)
        }
    }

    private func name(_ i: Int) -> String {
        let label = options.labels.indices.contains(i) ? options.labels[i].trimmingCharacters(in: .whitespacesAndNewlines) : ""
        return label.isEmpty ? "Copy \(i + 1)" : label
    }
}

extension DuplicateOptions {
    /// What was written for one copy stays its own; the shared task starts the first.
    mutating func setPromptEach(_ each: Bool) {
        if each, !promptEach, let first = prompts.first, first.isEmpty { prompts[0] = prompt }
        promptEach = each
    }
}

extension AppModel {
    var canPromptEachCopy: Bool { client?.hostFeatures.contains(LpmClient.copyPromptsFeature) == true }
}
