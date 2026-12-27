import AVFoundation

/// Starts a player where its video was left, and keeps where it gets to.
@MainActor
final class VideoPlaceKeeper {
    private let path: String
    private let player: AVPlayer
    private var observer: Any?

    init(_ path: String, _ player: AVPlayer) {
        self.path = path
        self.player = player
        let left = VideoPlaces.shared.place(path)
        if left > 0 { player.seek(to: CMTime(seconds: left, preferredTimescale: 600)) }
        let every = CMTime(seconds: 1, preferredTimescale: 600)
        observer = player.addPeriodicTimeObserver(forInterval: every, queue: .main) { [weak self] _ in
            MainActor.assumeIsolated { self?.keep(settled: false) }
        }
    }

    func stop() {
        guard let observer else { return }
        player.removeTimeObserver(observer)
        self.observer = nil
        keep(settled: true)
    }

    private func keep(settled: Bool) {
        // Until it has loaded it says it's at its start.
        guard let item = player.currentItem, item.status == .readyToPlay else { return }
        VideoPlaces.shared.keep(path, at: player.currentTime().seconds, of: item.duration.seconds, settled: settled)
    }
}
