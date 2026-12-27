import Foundation

/// Where each video was left, by its path on the Mac, so it goes on from there next time.
/// The desktop's conversation/videoPlace.ts.
@Observable @MainActor
final class VideoPlaces {
    static let shared = VideoPlaces()

    private struct Place: Codable {
        let path: String
        let at: Double
    }

    private static let key = "conversation.videoPlaces"
    private static let kept = 100
    /// This close to its start or end, in seconds, a video isn't partway.
    private static let edge = 3.0
    /// How often a playing one is written down, in seconds of it.
    private static let every = 5.0

    /// The latest last.
    private var places: [Place]
    @ObservationIgnored private let defaults: UserDefaults

    init(defaults: UserDefaults = .standard) {
        self.defaults = defaults
        places = defaults.data(forKey: Self.key).flatMap { try? JSONDecoder().decode([Place].self, from: $0) } ?? []
    }

    /// The second `path` was left at; 0 when it isn't partway.
    func place(_ path: String) -> Double { places.last { $0.path == path }?.at ?? 0 }

    /// Keeps where `path` has got to of its `length`. `settled` when it won't say more.
    func keep(_ path: String, at: Double, of length: Double, settled: Bool = false) {
        guard at.isFinite, length.isFinite, length > 0 else { return }
        let was = place(path)
        let partway = at >= Self.edge && length - at >= Self.edge
        if partway ? at == was || (!settled && was > 0 && abs(at - was) < Self.every) : was == 0 { return }
        places.removeAll { $0.path == path }
        if partway { places.append(Place(path: path, at: at)) }
        places = places.suffix(Self.kept)
        defaults.set(try? JSONEncoder().encode(places), forKey: Self.key)
    }
}
