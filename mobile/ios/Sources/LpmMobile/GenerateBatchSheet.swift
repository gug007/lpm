import SwiftUI

/// Everything one agent waits for in one project, answered at once, as the Mac's
/// card shows it: each prompt with its file and its own Edit, and the cost of all.
struct GenerateBatchSheet: View {
    @Environment(AppModel.self) private var model
    let requests: [GenerateRequest]
    @State private var prompts: [String: String] = [:]
    @State private var editing: String?

    private var store: GenerateStore { model.generate }
    private var busy: Bool { store.answering != nil }
    private var batch: GenerateBatch { GenerateBatch(requests: requests) }
    private var project: String { requests.first?.project ?? "" }
    private var allowsProject: Bool { requests.first?.allowsProject ?? false }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                RequestSheetHeader(icon: requests.allSatisfy(\.isSpeech) ? "waveform" : "photo",
                                   title: batch.title, subtitle: model.generatePlace(project))
                rows
                VStack(alignment: .leading, spacing: 6) {
                    Text((batch.shared + [batch.cost]).joined(separator: " · "))
                        .font(.subheadline)
                        .foregroundStyle(.secondary)
                    Text(requests.first?.today ?? "").font(.footnote).foregroundStyle(.secondary)
                }
                if let error = store.error {
                    Text(error).font(.footnote).foregroundStyle(.red)
                }
                buttons
            }
            .padding(20)
        }
    }

    private var rows: some View {
        VStack(spacing: 0) {
            ForEach(requests) { request in
                if request.id != requests.first?.id { Divider().padding(.leading, 14) }
                GenerateBatchRow(
                    request: request,
                    facts: batch.own(request),
                    prompt: Binding { prompts[request.id] ?? request.prompt } set: { prompts[request.id] = $0 },
                    editing: Binding { editing == request.id } set: { editing = $0 ? request.id : nil },
                    busy: busy,
                    onLeaveOut: { store.answer(request, decision: "deny") }
                )
            }
        }
        .background(Color(.secondarySystemBackground), in: RoundedRectangle(cornerRadius: 12))
    }

    private var buttons: some View {
        VStack(spacing: 8) {
            Button {
                store.answer(allowsProject ? batch.projectAnswers(prompts: prompts) : batch.answers("once", prompts: prompts))
            } label: {
                Text(allowsProject ? "Allow in \(model.projectLabel(project))" : "Allow these \(requests.count)")
                    .frame(maxWidth: .infinity, minHeight: 34)
            }
            .buttonStyle(.borderedProminent)
            if allowsProject {
                Button {
                    store.answer(batch.answers("once", prompts: prompts))
                } label: {
                    Text("Just these \(requests.count)").frame(maxWidth: .infinity, minHeight: 34)
                }
                .buttonStyle(.bordered)
            }
            Button(role: .destructive) {
                store.answer(batch.answers("deny", prompts: [:]))
            } label: {
                Text("Deny all").frame(maxWidth: .infinity, minHeight: 34)
            }
        }
        .disabled(busy)
    }
}
