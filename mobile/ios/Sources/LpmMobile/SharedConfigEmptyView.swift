import SwiftUI

/// In place of the editor while the project has no .lpm.yml.
struct SharedConfigEmptyView: View {
    /// Nil from a Mac that can't say what there is to copy, which hides the button.
    let start: SharedStart?
    let onCopy: (SharedSetup) -> Void
    let onStartEmpty: () -> Void

    var body: some View {
        ScrollView {
            VStack(spacing: 12) {
                Image(systemName: "person.2")
                    .font(.largeTitle)
                    .foregroundStyle(.secondary)
                    .accessibilityHidden(true)
                Text("Nothing is shared yet").font(.headline)
                Text("Put services, actions and profiles here and everyone who opens this project in lpm gets them. Saving creates .lpm.yml in the project folder.")
                    .font(.subheadline)
                    .foregroundStyle(.secondary)
                if let start {
                    Button {
                        if let setup = start.setup { onCopy(setup) }
                    } label: {
                        Label("Copy my setup", systemImage: "doc.on.doc")
                    }
                    .buttonStyle(.borderedProminent)
                    .disabled(start.setup == nil)
                    .padding(.top, 4)
                }
                Button("Start empty", action: onStartEmpty)
                    .buttonStyle(.bordered)
                if let start {
                    Text(start.setup == nil
                        ? "You have no services, actions or profiles of your own here to copy."
                        : "You review it first. Variables with values are left out.")
                        .font(.footnote)
                        .foregroundStyle(.secondary)
                }
            }
            .multilineTextAlignment(.center)
            .padding(32)
            .frame(maxWidth: .infinity)
        }
        .defaultScrollAnchor(.center)
    }
}
