import PhotosUI
import SwiftUI
import UIKit
import UniformTypeIdentifiers

/// The note composer pinned under a chat transcript: a growing field, an attach
/// menu (Photos / Camera / Files), chips for what is queued, and Send.
///
/// Attachments ride inline with the note, so their bytes are prepared here —
/// images downscaled and JPEG-encoded off the main thread, files read off it — and
/// anything over the link's per-file ceiling is refused before it is sent. What is
/// written lives in the chat's `NoteDraft`, so it is still there after leaving the chat.
struct NotesComposer: View {
    @Environment(AppModel.self) private var model

    let project: String
    let chatId: String
    @Bindable var draft: NoteDraft

    @State private var photoItems: [PhotosPickerItem] = []
    @State private var showPhotos = false
    @State private var showCamera = false
    @State private var showFiles = false
    @State private var showTodos = false
    @FocusState private var focused: Bool

    private var notes: NotesStore { model.notes }
    private var chatKey: String { notes.key(project, chatId) }
    private var isSending: Bool { notes.sending.contains(chatKey) }
    private var isEncoding: Bool { draft.files.contains { $0.data == nil } }
    private var hasContent: Bool { !draft.isEmpty }
    private var cameraAvailable: Bool { UIImagePickerController.isSourceTypeAvailable(.camera) }

    private var dictation: DictationStore { model.dictation }
    private var dictationOwner: String { "note:" + chatKey }
    private var takeActive: Bool { dictation.isActive(dictationOwner) }
    private var stripShown: Bool { takeActive || dictation.failure(dictationOwner) != nil }
    private var heardWords: String { dictation.words(dictationOwner) }
    private var fieldHidden: Bool { stripShown && (!draft.hasText || !heardWords.isEmpty) }

    private func startDictation() {
        dictation.start(owner: dictationOwner, hint: DictationStore.hint(for: project)) { [draft] words in
            draft.text = draft.text.addingDictated(words)
        }
    }

    var body: some View {
        VStack(spacing: 0) {
            Divider().opacity(0.5)
            if !draft.files.isEmpty { chips }
            HStack(alignment: .bottom, spacing: 8) {
                leadingControl
                field
                trailingControls
            }
            .padding(.horizontal, 12)
            .padding(.vertical, 8)
        }
        .background(.bar)
        .onDisappear { dictation.abandon(dictationOwner) }
        .onChange(of: photoItems) { _, items in if !items.isEmpty { loadPhotos(items) } }
        .photosPicker(isPresented: $showPhotos, selection: $photoItems,
                      maxSelectionCount: 10, matching: .images, photoLibrary: .shared())
        .fileImporter(isPresented: $showFiles, allowedContentTypes: [.item],
                      allowsMultipleSelection: true) { result in
            if case .success(let urls) = result { addFiles(urls) }
        }
        .sheet(isPresented: $showCamera) {
            NoteCameraPicker { image in encodeOffMain(draft.reserve(name: "photo.jpg", mimeType: "image/jpeg"), image: image) }
                .ignoresSafeArea()
        }
        .composerToast($draft.toast) { shown in
            if shown.tap == .todos { showTodos = true }
        }
        .sheet(isPresented: $showTodos) { ProjectTodosSheet(project: project).environment(model) }
    }

    // MARK: pieces

    @ViewBuilder private var leadingControl: some View {
        if stripShown {
            DictationCancelButton(store: dictation, color: .secondary, label: takeActive ? "Cancel dictation" : "Dismiss",
                                  action: { dictation.cancel() })
                .frame(width: 34, height: 34)
        } else {
            attachMenu
        }
    }

    @ViewBuilder private var trailingControls: some View {
        if takeActive {
            DictationStopButton(store: dictation, glyph: .white)
                .frame(width: 34, height: 34)
        } else if !hasContent && !isSending {
            micCircle
        } else {
            HStack(spacing: DictationGhostMic.gapToSend) {
                if !stripShown && !isSending {
                    DictationGhostMic(color: .secondary, action: startDictation)
                        .frame(width: 34, height: 34)
                }
                sendButton
            }
        }
    }

    private var micCircle: some View {
        Button(action: startDictation) {
            Image(systemName: "mic.circle.fill")
                .font(.system(size: 27))
                .foregroundStyle(.primary)
                .frame(width: 34, height: 34)
        }
        .buttonStyle(.plain)
        .accessibilityLabel("Dictate")
    }

    private var attachMenu: some View {
        Menu {
            Button { showPhotos = true } label: {
                Label("Photo Library", systemImage: "photo.on.rectangle")
            }
            if cameraAvailable {
                Button { showCamera = true } label: { Label("Take Photo", systemImage: "camera") }
            }
            Button { showFiles = true } label: { Label("Choose Files", systemImage: "doc") }
        } label: {
            Image(systemName: "plus")
                .font(.system(size: 19, weight: .medium))
                .foregroundStyle(.secondary)
                .frame(width: 34, height: 34)
                .contentShape(Rectangle())
        }
        .accessibilityLabel("Attach")
    }

    private var field: some View {
        VStack(alignment: .leading, spacing: 4) {
            TextField("Write a note…", text: $draft.text, axis: .vertical)
                .font(.body)
                .lineLimit(1...6)
                .focused($focused)
                .hardwareReturnSends(focus: $focused, send: send)
                .frame(height: fieldHidden ? 0 : nil)
                .opacity(fieldHidden ? 0 : 1)
            if !heardWords.isEmpty {
                DictationPreview(text: draft.text.addingDictated(heardWords), maxHeight: 132)
            }
            if stripShown {
                DictationStrip(store: dictation, owner: dictationOwner, ink: .primary, onRetry: startDictation)
                    .frame(height: 22)
            }
        }
            .padding(.horizontal, 12)
            .padding(.vertical, 8)
            .background(Color(.secondarySystemBackground))
            .clipShape(RoundedRectangle(cornerRadius: 18, style: .continuous))
    }

    private var sendButton: some View {
        Button(action: send) {
            if isSending {
                ProgressView().controlSize(.small).frame(width: 34, height: 34)
            } else {
                Image(systemName: "arrow.up.circle.fill")
                    .font(.system(size: 27))
                    .foregroundStyle(hasContent ? SwiftUI.Color.primary : SwiftUI.Color.secondary.opacity(0.5))
                    .frame(width: 34, height: 34)
            }
        }
        .buttonStyle(.plain)
        .disabled(!hasContent || isSending || isEncoding)
        .accessibilityLabel("Send")
    }

    private var chips: some View {
        ScrollView(.horizontal, showsIndicators: false) {
            HStack(spacing: 8) {
                ForEach(draft.files) { item in
                    NotePendingChip(item: item) { draft.drop(item.id) }
                }
            }
            .padding(.horizontal, 12)
            .padding(.vertical, 8)
        }
    }

    // MARK: actions

    private func send() {
        guard hasContent, !takeActive, !isSending else { return }
        Haptics.tap()
        notes.addNote(project, chatId: chatId, text: draft.text, attachments: draft.beginSending())
        dictation.noteSent()
    }

    private func loadPhotos(_ items: [PhotosPickerItem]) {
        // Reserve the chips up front so a multi-photo pick keeps its selection
        // order, however the loads below finish.
        let draft = draft
        let ids = items.map { _ in draft.reserve(name: "photo.jpg", mimeType: "image/jpeg") }
        for (item, id) in zip(items, ids) {
            Task {
                let data = try? await item.loadTransferable(type: Data.self)
                let image = data.flatMap { UIImage(data: $0) }
                await MainActor.run {
                    guard let image else { draft.drop(id); return }
                    encodeOffMain(id, image: image)
                }
            }
        }
        photoItems = []
    }

    private func addFiles(_ urls: [URL]) {
        let draft = draft
        for url in urls {
            let name = url.lastPathComponent
            let mime = UTType(filenameExtension: url.pathExtension)?.preferredMIMEType ?? "application/octet-stream"
            let id = draft.reserve(name: name, mimeType: mime)
            DispatchQueue.global(qos: .userInitiated).async {
                let scoped = url.startAccessingSecurityScopedResource()
                let data = try? Data(contentsOf: url)
                if scoped { url.stopAccessingSecurityScopedResource() }
                DispatchQueue.main.async {
                    guard let data else { draft.drop(id); return }
                    draft.fill(id, data: data, thumbnail: nil)
                }
            }
        }
    }

    private func encodeOffMain(_ id: UUID, image: UIImage) {
        let draft = draft
        DispatchQueue.global(qos: .userInitiated).async {
            let encoded = encodeNoteImage(image)
            DispatchQueue.main.async {
                guard let encoded else { draft.drop(id); return }
                draft.fill(id, data: encoded.data, thumbnail: encoded.thumbnail)
            }
        }
    }
}

private struct NotePendingChip: View {
    let item: PendingNoteAttachment
    let onRemove: () -> Void

    var body: some View {
        ZStack(alignment: .topTrailing) {
            HStack(spacing: 8) {
                thumbnail
                VStack(alignment: .leading, spacing: 2) {
                    Text(item.name)
                        .font(.system(size: 12, weight: .medium))
                        .lineLimit(1)
                        .truncationMode(.middle)
                    if item.data == nil {
                        Text("Preparing…").font(.system(size: 10)).foregroundStyle(.secondary)
                    }
                }
                Spacer(minLength: 0)
            }
            .padding(.horizontal, 8)
            .frame(width: 150, height: 54)
            .background(Color(.secondarySystemBackground))
            .clipShape(RoundedRectangle(cornerRadius: 12, style: .continuous))

            Button(action: onRemove) {
                Image(systemName: "xmark.circle.fill")
                    .font(.system(size: 17))
                    .symbolRenderingMode(.palette)
                    .foregroundStyle(SwiftUI.Color.white, SwiftUI.Color.black.opacity(0.55))
            }
            .buttonStyle(.plain)
            .offset(x: 5, y: -5)
            .accessibilityLabel("Remove")
        }
    }

    @ViewBuilder private var thumbnail: some View {
        if let image = item.thumbnail {
            Image(uiImage: image)
                .resizable()
                .aspectRatio(contentMode: .fill)
                .frame(width: 36, height: 36)
                .clipShape(RoundedRectangle(cornerRadius: 8, style: .continuous))
        } else if item.data == nil {
            ProgressView().controlSize(.small).frame(width: 36, height: 36)
        } else {
            Image(systemName: "doc.fill")
                .font(.system(size: 18))
                .foregroundStyle(.secondary)
                .frame(width: 36, height: 36)
        }
    }
}

/// A camera capture sheet (SwiftUI has no native camera picker), feeding the shot
/// straight into the queued attachments.
private struct NoteCameraPicker: UIViewControllerRepresentable {
    let onImage: (UIImage) -> Void
    @Environment(\.dismiss) private var dismiss

    func makeUIViewController(context: Context) -> UIImagePickerController {
        let picker = UIImagePickerController()
        picker.sourceType = .camera
        picker.delegate = context.coordinator
        return picker
    }
    func updateUIViewController(_ picker: UIImagePickerController, context: Context) {}
    func makeCoordinator() -> Coordinator { Coordinator(self) }

    final class Coordinator: NSObject, UIImagePickerControllerDelegate, UINavigationControllerDelegate {
        let parent: NoteCameraPicker
        init(_ parent: NoteCameraPicker) { self.parent = parent }

        func imagePickerController(_ picker: UIImagePickerController,
                                   didFinishPickingMediaWithInfo info: [UIImagePickerController.InfoKey: Any]) {
            if let image = info[.originalImage] as? UIImage { parent.onImage(image) }
            parent.dismiss()
        }
        func imagePickerControllerDidCancel(_ picker: UIImagePickerController) { parent.dismiss() }
    }
}

/// Downscale + JPEG-encode + build a thumbnail — pure CPU work, run off the main
/// thread. Mirrors the terminal composer's upload encoding.
private func encodeNoteImage(_ image: UIImage) -> (data: Data, thumbnail: UIImage)? {
    guard let data = image.downscaledForUpload(maxDimension: 2048)
        .jpegData(compressionQuality: 0.7) else { return nil }
    return (data, image.downscaledForUpload(maxDimension: 240))
}
