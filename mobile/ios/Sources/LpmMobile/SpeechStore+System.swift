import AVFoundation
import MediaPlayer

/// Where reading meets the rest of the phone: the audio session, interruptions and
/// unplugged headphones, and the lock screen's controls and Now Playing.
extension SpeechStore {
    // MARK: audio session

    /// `.playback` keeps reading with the screen locked and ignores the ringer
    /// switch; `.spokenAudio` is what tells the system this is speech, so other
    /// audio pauses rather than ducking under it. Activated only while reading, so
    /// merely opening the app never interrupts the user's music.
    func activateSession() {
        let session = AVAudioSession.sharedInstance()
        try? session.setCategory(.playback, mode: .spokenAudio, options: [])
        try? session.setActive(true)
    }

    func deactivateSession() {
        try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation)
    }

    /// Headphones, whose button plays and pauses.
    var hasHeadphones: Bool {
        let worn: Set<AVAudioSession.Port> = [.headphones, .bluetoothA2DP, .bluetoothHFP, .bluetoothLE, .usbAudio]
        return AVAudioSession.sharedInstance().currentRoute.outputs.contains { worn.contains($0.portType) }
    }

    func observeInterruptions() {
        let center = NotificationCenter.default
        center.addObserver(forName: AVAudioSession.interruptionNotification,
                           object: nil, queue: .main) { [weak self] note in
            MainActor.assumeIsolated { self?.handleInterruption(note) }
        }
        center.addObserver(forName: AVAudioSession.routeChangeNotification,
                           object: nil, queue: .main) { [weak self] note in
            MainActor.assumeIsolated { self?.handleRouteChange(note) }
        }
    }

    private func handleInterruption(_ note: Notification) {
        guard let raw = note.userInfo?[AVAudioSessionInterruptionTypeKey] as? UInt,
              let type = AVAudioSession.InterruptionType(rawValue: raw) else { return }
        switch type {
        case .began:
            pause()
            run?.speechInterrupted()
        case .ended:
            let options = (note.userInfo?[AVAudioSessionInterruptionOptionKey] as? UInt).map {
                AVAudioSession.InterruptionOptions(rawValue: $0)
            }
            if options?.contains(.shouldResume) == true { resume() }
        @unknown default:
            break
        }
    }

    /// Headphones pulled out: pause instead of blasting the result from the
    /// speaker.
    private func handleRouteChange(_ note: Notification) {
        guard let raw = note.userInfo?[AVAudioSessionRouteChangeReasonKey] as? UInt,
              AVAudioSession.RouteChangeReason(rawValue: raw) == .oldDeviceUnavailable else { return }
        pause()
        run?.speechInterrupted()
    }

    // MARK: lock screen

    func configureRemoteCommands() {
        let center = MPRemoteCommandCenter.shared()
        center.playCommand.addTarget { [weak self] _ in
            if let run = self?.run { return run.remote(.play) ? .success : .commandFailed }
            guard let self, self.mode == .paused else { return .commandFailed }
            self.resume()
            return .success
        }
        center.pauseCommand.addTarget { [weak self] _ in
            if let run = self?.run { return run.remote(.pause) ? .success : .commandFailed }
            guard let self, self.mode == .speaking else { return .commandFailed }
            self.pause()
            return .success
        }
        center.togglePlayPauseCommand.addTarget { [weak self] _ in
            if let run = self?.run { return run.remote(.toggle) ? .success : .commandFailed }
            guard let self, self.isActive else { return .commandFailed }
            self.togglePause()
            return .success
        }
        center.stopCommand.addTarget { [weak self] _ in
            if let run = self?.run { return run.remote(.stop) ? .success : .commandFailed }
            guard let self, self.isActive else { return .commandFailed }
            self.stop()
            return .success
        }
        center.nextTrackCommand.addTarget { [weak self] _ in
            if let run = self?.run { return run.remote(.next) ? .success : .commandFailed }
            guard let self, self.isActive else { return .commandFailed }
            self.skip(1)
            return .success
        }
        center.previousTrackCommand.addTarget { [weak self] _ in
            if let run = self?.run { return run.remote(.previous) ? .success : .commandFailed }
            guard let self, self.isActive else { return .commandFailed }
            self.skip(-1)
            return .success
        }
    }

    /// No duration is knowable up front, so the lock screen is told this is a live
    /// stream — otherwise it renders a scrubber that can't be honored.
    func updateNowPlaying() {
        showNowPlaying(title: title, subtitle: subtitle, playing: mode == .speaking)
    }

    func showNowPlaying(title: String, subtitle: String, playing: Bool) {
        MPNowPlayingInfoCenter.default().nowPlayingInfo = [
            MPMediaItemPropertyTitle: title,
            MPMediaItemPropertyArtist: subtitle,
            MPNowPlayingInfoPropertyIsLiveStream: true,
            MPNowPlayingInfoPropertyPlaybackRate: playing ? 1.0 : 0.0,
        ]
    }

    func clearNowPlaying() {
        MPNowPlayingInfoCenter.default().nowPlayingInfo = nil
    }
}
