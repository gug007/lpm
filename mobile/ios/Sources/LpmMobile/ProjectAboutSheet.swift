import SwiftUI

/// A project's About: read with its links, or edited. The row's link icons open
/// it to read; the menu's About… opens it to edit.
struct ProjectAboutSheet: View {
    @Environment(AppModel.self) private var model
    @Environment(\.dismiss) private var dismiss
    @Environment(\.openURL) private var openURL
    let project: Project
    @State private var editing: Bool
    @State private var draft: String

    init(project: Project, editing: Bool) {
        self.project = project
        _editing = State(initialValue: editing)
        _draft = State(initialValue: project.about)
    }

    private var current: Project { model.projects.first { $0.name == project.name } ?? project }
    private var links: [AboutLink] { AboutLinks.links(in: current.about) }
    private var hasWords: Bool {
        var rest = current.about
        for link in links { rest = rest.replacingOccurrences(of: link.url, with: "") }
        return !rest.trimmingCharacters(in: .whitespacesAndNewlines.union(.punctuationCharacters)).isEmpty
    }

    var body: some View {
        NavigationStack {
            Form {
                if editing {
                    Section {
                        AboutField(text: $draft, maxLines: 12, autoFocus: true)
                    } footer: {
                        Text("What it's for. Links in it show as icons beside its name.")
                    }
                } else {
                    if hasWords {
                        Section {
                            Text(AboutLinks.attributed(current.about))
                                .textSelection(.enabled)
                        }
                    }
                    if !links.isEmpty {
                        Section("Links") {
                            ForEach(links) { link in
                                Button {
                                    if let url = URL(string: link.url) { openURL(url) }
                                } label: {
                                    HStack(spacing: 10) {
                                        LinkIconView(link: link, size: 18)
                                        Text(link.name).foregroundStyle(.primary).lineLimit(1)
                                        Spacer()
                                        if link.name != link.host {
                                            Text(link.host).font(.caption).foregroundStyle(.secondary).lineLimit(1)
                                        }
                                    }
                                    .contentShape(Rectangle())
                                }
                                .buttonStyle(.plain)
                            }
                        }
                    }
                }
            }
            .navigationTitle(editing ? "About" : current.label)
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                if editing {
                    ToolbarItem(placement: .cancellationAction) {
                        Button("Cancel") { dismiss() }
                    }
                    ToolbarItem(placement: .confirmationAction) {
                        Button("Save") {
                            model.setProjectAbout(current, about: draft)
                            dismiss()
                        }
                        .fontWeight(.semibold)
                        .disabled(draft.trimmingCharacters(in: .whitespacesAndNewlines) == current.about)
                    }
                } else {
                    ToolbarItem(placement: .cancellationAction) {
                        Button("Done") { dismiss() }
                    }
                    if model.canEditAbout {
                        ToolbarItem(placement: .confirmationAction) {
                            Button("Edit") {
                                draft = current.about
                                editing = true
                            }
                        }
                    }
                }
            }
        }
        // Typing opens the keyboard, which would lift a half-height sheet under the finger.
        .presentationDetents(editing ? [.large] : [.medium, .large])
    }
}

/// A project's About links on its row: up to three site icons, then "+N".
/// A tap shows the About with every link.
struct ProjectLinkIcons: View {
    @Environment(AppModel.self) private var model
    let project: Project
    @State private var showing = false

    private var links: [AboutLink] { AboutLinks.links(in: project.about) }

    var body: some View {
        let links = self.links
        if !links.isEmpty {
            let shown = links.prefix(AboutLinks.shownOnRow)
            Button { showing = true } label: {
                HStack(spacing: 4) {
                    ForEach(Array(shown)) { link in LinkIconView(link: link, size: 14) }
                    if links.count > shown.count {
                        Text("+\(links.count - shown.count)")
                            .font(.caption)
                            .monospacedDigit()
                            .foregroundStyle(.secondary)
                    }
                }
                .padding(.vertical, 4)
                .contentShape(Rectangle())
            }
            .buttonStyle(.borderless)
            .accessibilityLabel(links.count == 1 ? "1 link" : "\(links.count) links")
            .sheet(isPresented: $showing) {
                ProjectAboutSheet(project: project, editing: false).environment(model)
            }
        }
    }
}
