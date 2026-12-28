import SwiftUI

/// An answer's video, fetched from the Mac and played with what it says under it and its
/// chapters to go to.
struct AnswerVideoPlayer: View {
    @Environment(AppModel.self) private var model
    @Environment(\.dismiss) private var dismiss
    let project: String
    let video: AnswerVideo
    let onCompose: (String) -> Void
    let onAgain: () -> Void
    let onRemake: (VideoQuality) -> Void
    let onRemove: () -> Void
    @State private var fetch: FileFetch
    @State private var playback: AnswerVideoPlayback

    init(project: String, video: AnswerVideo, onCompose: @escaping (String) -> Void, onAgain: @escaping () -> Void,
         onRemake: @escaping (VideoQuality) -> Void, onRemove: @escaping () -> Void) {
        self.project = project
        self.video = video
        self.onCompose = onCompose
        self.onAgain = onAgain
        self.onRemake = onRemake
        self.onRemove = onRemove
        _fetch = State(initialValue: FileFetch(project: project, candidates: [video.media?.path ?? ""]))
        _playback = State(initialValue: AnswerVideoPlayback(video))
    }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 16) {
                    Color.black
                        .aspectRatio(video.media?.aspect ?? 16 / 9, contentMode: .fit)
                        .overlay { screen }
                        .clipShape(RoundedRectangle(cornerRadius: 14, style: .continuous))
                    if !video.lines.isEmpty {
                        // Room for the longest, so the chapters under it stay put.
                        Text(video.longestLine)
                            .hidden()
                            .frame(maxWidth: .infinity, alignment: .topLeading)
                            .overlay(alignment: .topLeading) { Text(playback.line ?? "") }
                            .font(.body)
                    }
                    if video.chapters.count > 1 { chapters }
                }
                .padding(16)
            }
            .navigationTitle(video.name)
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Close") { dismiss() } }
                ToolbarItem(placement: .primaryAction) { options }
            }
        }
        .task { if fetch.model == nil { fetch.start(model: model) } }
        .onDisappear {
            playback.stop()
            fetch.close()
        }
    }

    @ViewBuilder private var screen: some View {
        switch fetch.phase {
        case .ready(let url, _, _):
            MediaPlayerView(url: url, place: video.media?.path, playback: playback)
        case .loading:
            ZStack {
                if let poster = video.media?.poster {
                    ConversationMediaPictureView(project: project, path: poster, version: video.media?.version)
                    Color.black.opacity(0.35)
                }
                ProgressView().controlSize(.large).tint(.white)
            }
        case .failed(let error):
            VStack(spacing: 10) {
                Text(error).font(.subheadline).multilineTextAlignment(.center)
                Button("Try Again") { fetch.retry() }.buttonStyle(.bordered)
            }
            .foregroundStyle(.white)
            .padding(16)
        }
    }

    private var chapters: some View {
        VStack(alignment: .leading, spacing: 0) {
            ForEach(Array(video.chapters.enumerated()), id: \.offset) { i, chapter in
                if i > 0 { Divider().padding(.leading, 14) }
                Button { playback.seek(to: chapter.at) } label: {
                    HStack {
                        Text(chapter.text).fontWeight(playback.chapter == i ? .semibold : .regular)
                        Spacer(minLength: 12)
                        Text(AnswerVideo.clock(chapter.at)).monospacedDigit().foregroundStyle(.secondary)
                    }
                    .font(.subheadline)
                    .padding(.horizontal, 14)
                    .frame(minHeight: 44)
                    .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .accessibilityAddTraits(playback.chapter == i ? .isSelected : [])
            }
        }
        .background(Color.primary.opacity(0.06), in: RoundedRectangle(cornerRadius: 14, style: .continuous))
    }

    private var options: some View {
        Menu {
            Button {
                let question = video.ask(about: playback.second)
                dismiss()
                onCompose(question)
            } label: { Label("Ask About This Moment", systemImage: "text.bubble") }
            Divider()
            AnswerVideoMakeButtons(video: video) {
                dismiss()
                onAgain()
            } onRemake: {
                dismiss()
                onRemake($0)
            }
            Button(role: .destructive) {
                dismiss()
                onRemove()
            } label: { Label("Remove", systemImage: "trash") }
        } label: {
            Image(systemName: "ellipsis")
        }
        .accessibilityLabel("Video Options")
    }
}
