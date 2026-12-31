import SwiftUI

/// An agent's `lpm generate` waiting for a yes, as the Mac's card shows it: what
/// it makes, from which prompt (editable before anything is spent), for how much
/// and where it goes. A missing key is typed in here and saved on the Mac.
struct GenerateRequestSheet: View {
    @Environment(AppModel.self) private var model
    @Environment(\.openURL) private var openURL
    let request: GenerateRequest

    @State private var prompt: String
    @State private var editing = false
    @State private var key = ""
    @FocusState private var keyFocused: Bool

    init(request: GenerateRequest) {
        self.request = request
        _prompt = State(initialValue: request.prompt)
    }

    private var store: GenerateStore { model.generate }
    private var busy: Bool { store.answering == request.id }
    private var macName: String { model.link.macLabel }

    private var subtitle: String {
        if request.needsKey != nil {
            let agent = request.agent.isEmpty ? "the agent" : request.agent
            return "\(request.who) is waiting. The key stays on \(macName), and \(agent) only gets the file back."
        }
        return model.generatePlace(request.project)
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                RequestSheetHeader(icon: request.needsKey != nil ? "key" : request.isSpeech ? "waveform" : "photo",
                                   title: request.title, subtitle: subtitle)
                if request.needsKey != nil { keyField }
                promptBox
                VStack(alignment: .leading, spacing: 6) {
                    Text(request.facts)
                        .font(.subheadline)
                        .foregroundStyle(.secondary)
                    Text(request.out)
                        .font(.footnote.monospaced())
                        .foregroundStyle(.secondary)
                        .lineLimit(2)
                        .truncationMode(.middle)
                    Text(request.overLimit ? "This goes past today's limit. \(request.today)" : request.today)
                        .font(.footnote)
                        .foregroundStyle(request.overLimit ? Color.orange : Color.secondary)
                }
                if let error = store.error {
                    Text(error).font(.footnote).foregroundStyle(.red)
                }
                buttons
            }
            .padding(20)
        }
        .onAppear { if request.needsKey != nil { keyFocused = true } }
    }

    private var keyField: some View {
        VStack(alignment: .leading, spacing: 8) {
            SecureField("Paste key", text: $key)
                .textContentType(.password)
                .autocorrectionDisabled()
                .textInputAutocapitalization(.never)
                .focused($keyFocused)
                .padding(12)
                .background(Color(.secondarySystemBackground), in: RoundedRectangle(cornerRadius: 12))
                .accessibilityLabel("\(request.keyLabel) API key")
            if let provider = request.needsKey, let url = GenerateRequest.getKeyURL[provider] {
                Button("Get a key") { openURL(url) }.font(.footnote)
            }
        }
    }

    private var promptBox: some View {
        HStack(alignment: .top, spacing: 12) {
            if let source = request.source { GenerateSourceThumb(request: request, source: source) }
            VStack(alignment: .leading, spacing: 8) {
                if editing {
                    TextField(request.isSpeech ? "Text to speak" : "Prompt", text: $prompt, axis: .vertical)
                        .lineLimit(3...8)
                } else {
                    Text(prompt).frame(maxWidth: .infinity, alignment: .leading)
                }
                if let source = request.source { GenerateSourceLine(source: source) }
                Button(editing ? "Done" : "Edit") { editing.toggle() }
                    .font(.footnote)
            }
        }
        .padding(14)
        .background(Color(.secondarySystemBackground), in: RoundedRectangle(cornerRadius: 12))
    }

    private var buttons: some View {
        VStack(spacing: 8) {
            Button {
                send(request.primaryDecision)
            } label: {
                Text(request.primaryLabel(place: model.projectLabel(request.project))).frame(maxWidth: .infinity, minHeight: 34)
            }
            .buttonStyle(.borderedProminent)
            .disabled(busy || (request.needsKey != nil && key.trimmingCharacters(in: .whitespaces).isEmpty))
            if request.allowsProject {
                Button {
                    send("once")
                } label: {
                    Text("Just this once").frame(maxWidth: .infinity, minHeight: 34)
                }
                .buttonStyle(.bordered)
                .disabled(busy)
            }
            if let dollars = request.raisesTo {
                Button {
                    send("raise")
                } label: {
                    Text("Allow up to $\(dollars) today").frame(maxWidth: .infinity, minHeight: 34)
                }
                .buttonStyle(.bordered)
                .disabled(busy)
            }
            Button(role: .destructive) {
                send("deny")
            } label: {
                Text(request.needsKey != nil ? "Cancel" : "Deny").frame(maxWidth: .infinity, minHeight: 34)
            }
            .disabled(busy)
        }
    }

    private func send(_ decision: String) {
        store.answer(request, decision: decision, prompt: prompt, key: key)
    }
}
