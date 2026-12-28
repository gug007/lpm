import SwiftUI

/// An MCP server's form, filled in here as in the terminal: a field is picked to
/// work on, and then takes its words, its pick from a list or its yes or no.
/// Words written go to the terminal when Set sends them, or before whatever is
/// done next; Accept sends the form, Decline turns it down. The desktop's
/// ConversationAskMcpForm.
struct ConversationAskMcpForm: View {
    @Environment(AppModel.self) private var model
    let read: AgentDialogRead
    let form: McpForm
    /// Closes the message's line.
    let end: ConversationAskEnd

    /// The words in the current text field, as the terminal has them until written over.
    @State private var text = ""
    /// The field picked here, whose text field takes the keyboard once it is current.
    @State private var focusOn: String?
    @State private var saysCutOff = false
    @FocusState private var focused: Bool

    private var store: AgentDialogStore { model.agentDialogs }
    private var answered: Bool { store.isAnswered(read) }
    private var error: String? { store.errors[read.terminalId] }
    private var busy: Bool { store.acting.contains(read.terminalId) || answered }
    /// The words written in the current text field, while they're not sent.
    private var typed: String? {
        guard let current = form.current, current.kind == .text, text != current.written else { return nil }
        return text
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            if saysCutOff, let cutOff = read.dialog?.cutOff { ConversationAskFolded(cutOff: cutOff) }
            VStack(alignment: .leading, spacing: 2) {
                HStack(alignment: .firstTextBaseline, spacing: 8) {
                    Text(form.message)
                        .font(.subheadline.weight(.semibold))
                        .fixedSize(horizontal: false, vertical: true)
                    Spacer(minLength: 0)
                    end
                }
                Text("From the \(form.server) MCP server")
                    .font(.caption)
                    .foregroundStyle(.secondary)
            }
            if let url = form.url {
                VStack(alignment: .leading, spacing: 4) {
                    Text(url.joined(separator: "\n"))
                        .font(.caption.monospaced())
                        .textSelection(.enabled)
                        .padding(.horizontal, 10)
                        .padding(.vertical, 6)
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .background(Color.primary.opacity(0.05), in: RoundedRectangle(cornerRadius: 8, style: .continuous))
                    Text("Accept opens it in your Mac's browser.")
                        .font(.caption)
                        .foregroundStyle(.secondary)
                }
            }
            if form.above > 0 {
                more("\(form.above) more above") { act(.field(-1)) }
            }
            ForEach(Array(form.fields.enumerated()), id: \.element.label) { index, field in
                row(field, at: index)
            }
            if form.below > 0 {
                more("\(form.below) more below") { act(.field(form.fields.count)) }
            }
            HStack(spacing: 8) {
                button("Accept", main: true) { act(.accept) }
                button("Decline") { act(.decline) }
            }
            if !answered, error == nil {
                AgentRemindLater(read: read, question: form.message)
            }
            if let error {
                Label(error, systemImage: "exclamationmark.circle")
                    .font(.footnote)
                    .foregroundStyle(.red)
                    .fixedSize(horizontal: false, vertical: true)
            } else if answered {
                Label("Sent", systemImage: "checkmark")
                    .font(.footnote)
                    .foregroundStyle(.secondary)
            }
        }
        .disabled(busy)
        .padding(12)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Color.primary.opacity(0.04), in: RoundedRectangle(cornerRadius: 14, style: .continuous))
        .overlay {
            RoundedRectangle(cornerRadius: 14, style: .continuous)
                .strokeBorder(Color.orange.opacity(0.32))
        }
        .accessibilityElement(children: .contain)
        .onChange(of: "\(form.current?.label ?? "")\u{0}\(form.current?.value ?? "")", initial: true) {
            text = form.current?.written ?? ""
        }
        .waitsForRoom(read.dialog, shows: $saysCutOff)
    }

    private func act(_ action: McpFormAction) {
        let pending = typed.map(McpFormAction.text)
        if case .text = action {
            store.act(action, on: read)
        } else {
            store.act(action, on: read, first: pending)
        }
    }

    private func set() {
        if let typed { act(.text(typed)) }
    }

    private func row(_ field: McpFormField, at index: Int) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            Button {
                guard !field.current else { return }
                focusOn = field.label
                act(.field(index))
            } label: {
                HStack(alignment: .firstTextBaseline, spacing: 8) {
                    HStack(spacing: 0) {
                        Text(field.label)
                        if field.required { Text(" *").foregroundStyle(.orange) }
                    }
                    .font(.subheadline.weight(.medium))
                    .foregroundStyle(.primary)
                    Text(field.value.isEmpty ? "Not set" : field.value)
                        .font(.subheadline)
                        .foregroundStyle(field.value.isEmpty ? .tertiary : .secondary)
                        .lineLimit(1)
                    Spacer(minLength: 0)
                }
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .accessibilityValue(field.value.isEmpty ? "Not set" : field.value)
            .accessibilityHint(field.current ? "" : "Fills in this field")
            if let description = field.description {
                Text(description)
                    .font(.caption)
                    .foregroundStyle(.secondary)
                    .fixedSize(horizontal: false, vertical: true)
            }
            if field.current {
                controls(field)
            }
            if let error = field.error {
                Text(error)
                    .font(.caption)
                    .foregroundStyle(.red)
                    .fixedSize(horizontal: false, vertical: true)
            }
        }
        .padding(.horizontal, 10)
        .padding(.vertical, 9)
        .frame(maxWidth: .infinity, minHeight: 44, alignment: .leading)
        .background(Color.primary.opacity(field.current ? 0.06 : 0.025),
                    in: RoundedRectangle(cornerRadius: 10, style: .continuous))
        .overlay {
            RoundedRectangle(cornerRadius: 10, style: .continuous)
                .strokeBorder(field.current ? Color.orange.opacity(0.55) : Color.primary.opacity(0.12))
        }
    }

    @ViewBuilder
    private func controls(_ field: McpFormField) -> some View {
        if field.kind == .text {
            HStack(spacing: 6) {
                TextField("Type something", text: $text)
                    .font(.subheadline)
                    .submitLabel(.done)
                    .autocorrectionDisabled()
                    .textInputAutocapitalization(.never)
                    .focused($focused)
                    .plainPunctuation(focused: focused)
                    .accessibilityLabel(field.label)
                    .onSubmit { set() }
                    .padding(.horizontal, 10)
                    .frame(minHeight: 36)
                    .background(Color.primary.opacity(0.05), in: RoundedRectangle(cornerRadius: 8, style: .continuous))
                    .overlay {
                        RoundedRectangle(cornerRadius: 8, style: .continuous)
                            .strokeBorder(Color.orange.opacity(0.45))
                    }
                    .onAppear {
                        guard focusOn == field.label else { return }
                        focusOn = nil
                        focused = true
                    }
                button("Set") { set() }
                if field.cut { button("Clear", quiet: true) { act(.text("")) } }
            }
            if field.cut {
                Text("Too long to show in full. Write it again to change it.")
                    .font(.caption)
                    .foregroundStyle(.secondary)
                    .fixedSize(horizontal: false, vertical: true)
            }
        } else if let choices = field.choices {
            if field.choicesAbove > 0 {
                more("\(field.choicesAbove) more above") { act(.more(-1)) }
            }
            FlowLayout(spacing: 6, centered: true) {
                ForEach(Array(choices.enumerated()), id: \.offset) { index, choice in
                    let mark = field.many ? (choice.picked ? "checkmark.square.fill" : "square")
                        : (choice.picked ? "largecircle.fill.circle" : "circle")
                    button(choice.label, symbol: mark, picked: choice.picked) { act(.choose(index)) }
                        .accessibilityAddTraits(choice.picked ? .isSelected : [])
                }
                if field.many {
                    button("Done", quiet: true) { act(.close) }
                }
            }
            if field.choicesBelow > 0 {
                more("\(field.choicesBelow) more below") { act(.more(1)) }
            }
        } else if field.kind == .list {
            HStack(spacing: 6) {
                button("Choose…") { act(.open) }
                if !field.value.isEmpty { button("Clear", quiet: true) { act(.unset) } }
            }
        } else if field.kind == .toggle {
            HStack(spacing: 6) {
                ForEach([true, false], id: \.self) { yes in
                    let answer = yes ? "Yes" : "No"
                    button(answer, picked: field.value == answer) { act(.toggle(yes)) }
                        .accessibilityAddTraits(field.value == answer ? .isSelected : [])
                }
                if !field.value.isEmpty { button("Clear", quiet: true) { act(.unset) } }
            }
        }
    }

    private func more(_ title: String, action: @escaping () -> Void) -> some View {
        Button(title, action: action)
            .font(.caption)
            .foregroundStyle(.secondary)
            .buttonStyle(.plain)
    }

    private func button(_ title: String, symbol: String? = nil, main: Bool = false, picked: Bool = false,
                        quiet: Bool = false, action: @escaping () -> Void) -> some View {
        let amber = main || picked
        return Button(action: action) {
            HStack(spacing: 5) {
                if let symbol { Image(systemName: symbol).font(.caption) }
                Text(title)
            }
            .font(.footnote.weight(.medium))
            .foregroundStyle(amber ? Color.orange : quiet ? Color.secondary : Color.primary)
            .padding(.horizontal, 12)
            .frame(minHeight: 32)
            .background(amber ? Color.orange.opacity(0.2) : quiet ? Color.clear : Color.primary.opacity(0.07),
                        in: RoundedRectangle(cornerRadius: 7, style: .continuous))
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
    }
}
