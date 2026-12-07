import SwiftUI

/// Edit Keys: which keys the terminal's key bar shows and in what order, commands of
/// the reader's own, and the replies a chat's bar offers. Kept on the phone for every
/// terminal (KeyBarLayout.swift). From Settings it's pushed; from the key bar it's a
/// sheet (`KeyBarEditorSheet`).
struct KeyBarEditor: View {
    @AppStorage(KeyBarPrefs.keysKey) private var keysRaw = ""
    @AppStorage(KeyBarPrefs.repliesKey) private var repliesRaw = ""
    @State private var addingCommand = false
    @State private var commandText = ""
    @State private var commandLabel = ""
    @State private var addingReply = false
    @State private var replyText = ""

    private func editKeys(_ change: (inout [KeyBarKey]) -> Void) {
        var next = KeyBarPrefs.keys(keysRaw)
        change(&next)
        keysRaw = KeyBarPrefs.raw(next)
    }

    private func editReplies(_ change: (inout [String]) -> Void) {
        var next = KeyBarPrefs.replies(repliesRaw)
        change(&next)
        repliesRaw = KeyBarPrefs.raw(replies: next)
    }

    var body: some View {
        let keys = KeyBarPrefs.keys(keysRaw)
        let replies = KeyBarPrefs.replies(repliesRaw)
        let missing = KeyBarKey.Kind.builtIn.filter { kind in !keys.contains { $0.kind == kind } }
        List {
            Section {
                ForEach(keys) { KeyBarEditorRow(key: $0) }
                    .onDelete { offsets in editKeys { $0.remove(atOffsets: offsets) } }
                    .onMove { from, to in editKeys { $0.move(fromOffsets: from, toOffset: to) } }
                Menu {
                    ForEach(missing, id: \.self) { kind in
                        Button(kind.spoken) { add(.builtIn(kind)) }
                    }
                    if !missing.isEmpty { Divider() }
                    Button("Command…") {
                        commandText = ""
                        commandLabel = ""
                        addingCommand = true
                    }
                } label: {
                    addLabel("Add a key or command")
                }
            } header: {
                Text("Terminal keys")
            } footer: {
                Text("Tap ctrl, then another key, to send them together. A command types its text and runs it.")
            }

            Section {
                ForEach(Array(replies.enumerated()), id: \.offset) { _, text in
                    Text(text).lineLimit(1)
                }
                .onDelete { offsets in editReplies { $0.remove(atOffsets: offsets) } }
                .onMove { from, to in editReplies { $0.move(fromOffsets: from, toOffset: to) } }
                Button {
                    replyText = ""
                    addingReply = true
                } label: {
                    addLabel("Add a reply")
                }
            } header: {
                Text("Chat replies")
            } footer: {
                Text("While a tab shows its chat, these sit beside the keys and each one sends as a message.")
            }

            Section {
                Button("Reset to Default") {
                    keysRaw = ""
                    repliesRaw = ""
                }
                .disabled(keysRaw.isEmpty && repliesRaw.isEmpty)
            }
        }
        .environment(\.editMode, .constant(.active))
        .navigationTitle("Edit Keys")
        .navigationBarTitleDisplayMode(.inline)
        .alert("Add Command", isPresented: $addingCommand) {
            TextField("Command", text: $commandText)
                .textInputAutocapitalization(.never)
                .autocorrectionDisabled()
            TextField("Label (optional)", text: $commandLabel)
            Button("Cancel", role: .cancel) {}
            Button("Add") {
                let text = commandText.trimmingCharacters(in: .whitespacesAndNewlines)
                let label = commandLabel.trimmingCharacters(in: .whitespacesAndNewlines)
                if !text.isEmpty { add(.command(text, label: label)) }
            }
        } message: {
            Text("Its key types the command and runs it.")
        }
        .alert("Add Reply", isPresented: $addingReply) {
            TextField("Reply", text: $replyText)
            Button("Cancel", role: .cancel) {}
            Button("Add") {
                let text = replyText.trimmingCharacters(in: .whitespacesAndNewlines)
                if !text.isEmpty { editReplies { replies in if !replies.contains(text) { replies.append(text) } } }
            }
        }
    }

    /// A key added goes first, where the bar shows it without a scroll.
    private func add(_ key: KeyBarKey) {
        editKeys { keys in keys = [key] + keys.filter { $0.id != key.id } }
    }

    private func addLabel(_ title: String) -> some View {
        Label(title, systemImage: "plus.circle")
    }
}

/// A key as the bar draws its cap, and what it does.
private struct KeyBarEditorRow: View {
    let key: KeyBarKey

    var body: some View {
        HStack(spacing: 12) {
            Group {
                if let symbol = key.kind.symbol {
                    Image(systemName: symbol)
                        .font(.system(size: 13, weight: .semibold))
                        .frame(width: 38, height: 30)
                } else {
                    Text(key.cap)
                        .font(.system(size: 13, weight: .medium, design: .rounded))
                        .lineLimit(1)
                        .fixedSize()
                        .frame(minWidth: 34)
                        .padding(.vertical, 6)
                        .padding(.horizontal, 9)
                }
            }
            .background(Color(.tertiarySystemFill), in: RoundedRectangle(cornerRadius: 8, style: .continuous))
            Spacer(minLength: 8)
            Text(key.detail)
                .foregroundStyle(.secondary)
                .lineLimit(1)
        }
        .alignmentGuide(.listRowSeparatorLeading) { _ in 0 }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(key.spoken)
        .accessibilityValue(key.detail == key.spoken ? "" : key.detail)
    }
}

/// Edit Keys over the terminal, from holding a key on its bar.
struct KeyBarEditorSheet: View {
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        NavigationStack {
            KeyBarEditor()
                .toolbar {
                    ToolbarItem(placement: .confirmationAction) {
                        Button("Done") { dismiss() }
                            .fontWeight(.semibold)
                    }
                }
        }
    }
}
