import SwiftUI

/// A chat's videos of its answers: what their buttons and strips read, the sheet that
/// asks how far one goes, and the player.
struct ConversationVideosLayer: ViewModifier {
    @Environment(AppModel.self) private var model
    @AppStorage(AnswerVideoDepth.storageKey) private var depth = AnswerVideoDepth.idea
    let source: AnswerSource
    let list: ConversationList
    let onCompose: (String) -> Void
    @State private var videos = ConversationVideos()

    func body(content: Content) -> some View {
        content
            .environment(videos)
            .onChange(of: list.videos, initial: true) { _, made in
                videos.made = made.map { Dictionary($0.map { ($0.item, $0) }, uniquingKeysWith: { $1 }) }
                videos.start = start
                videos.remove = remove
                // Taken away on another device while it's open here.
                if let watching = videos.watching, made?.contains(where: { $0.id == watching.id }) != true {
                    videos.watching = nil
                }
            }
            .onChange(of: list.videosOff, initial: true) { _, off in videos.off = off }
            .sheet(item: $videos.asking) { answer in
                AnswerVideoSheet(depth: depth) { picked in
                    depth = picked
                    start(answer.id, picked)
                }
            }
            .sheet(item: $videos.watching) { video in
                AnswerVideoPlayer(project: source.project, video: video, onCompose: onCompose,
                                  onAgain: { start(video.item, video.depth) }, onRemove: { remove(video) })
                    .environment(model)
            }
    }

    private func start(_ item: String, _ depth: AnswerVideoDepth) {
        change { await model.conversations.makeVideo(source, item: item, depth: depth) }
    }

    private func remove(_ video: AnswerVideo) {
        change { await model.conversations.removeVideo(source, video: video.id) }
    }

    private func change(_ run: @escaping () async -> String?) {
        Task { if let error = await run() { model.actionError = error } }
    }
}
