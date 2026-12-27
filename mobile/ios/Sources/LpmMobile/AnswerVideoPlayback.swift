import AVFoundation

/// Where an answer's video is: what's said under it, and going to a chapter.
@Observable @MainActor
final class AnswerVideoPlayback {
    private(set) var line: String?
    private(set) var chapter: Int?
    @ObservationIgnored private let video: AnswerVideo
    /// Where it was left last time.
    @ObservationIgnored private let start: Double
    @ObservationIgnored private weak var player: AVPlayer?
    @ObservationIgnored private var observer: Any?

    init(_ video: AnswerVideo) {
        self.video = video
        start = VideoPlaces.shared.place(video.media?.path ?? "")
        show(start)
    }

    /// The second it's at.
    var second: Double { player?.currentTime().seconds.finite ?? start }

    func follow(_ player: AVPlayer) {
        self.player = player
        let every = CMTime(seconds: 0.25, preferredTimescale: 600)
        observer = player.addPeriodicTimeObserver(forInterval: every, queue: .main) { [weak self] time in
            MainActor.assumeIsolated { self?.show(time.seconds) }
        }
    }

    func stop() {
        if let observer { player?.removeTimeObserver(observer) }
        observer = nil
        player?.pause()
    }

    func seek(to second: Double) {
        player?.seek(to: CMTime(seconds: second, preferredTimescale: 600), toleranceBefore: .zero, toleranceAfter: .zero)
        player?.play()
        show(second)
    }

    private func show(_ second: Double) {
        let line = video.line(at: second)
        if line != self.line { self.line = line }
        let chapter = video.chapters.lastIndex { $0.at <= second }
        if chapter != self.chapter { self.chapter = chapter }
    }
}

private extension Double {
    var finite: Double { isFinite ? self : 0 }
}
