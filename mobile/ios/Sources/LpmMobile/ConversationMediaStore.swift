import ImageIO
import UIKit

/// A picture an answer names, as the phone has it.
enum ConversationMediaPicture: Equatable {
    case loading
    case loaded(UIImage)
    /// Moved, deleted, or not to be read.
    case failed
}

/// The pictures answers name and videos' stills, pulled off the Mac a range at a
/// time (`fileChunk`) as their rows show, and scaled to what a row needs. Reached
/// as `model.conversations.media`.
@Observable @MainActor
final class ConversationMediaStore {
    @ObservationIgnored weak var model: AppModel?
    /// By `key`.
    private(set) var pictures: [String: ConversationMediaPicture] = [:]
    @ObservationIgnored private var fetches: [String: FileFetch] = [:]
    /// The pictures kept and the bytes each holds decoded, oldest first.
    @ObservationIgnored private var kept: [(key: String, bytes: Int)] = []

    /// Decoded pixels kept: a few screens' worth.
    private static let budget = 64 << 20
    /// Pixels on the long side: a full-width row at 3×.
    private nonisolated static let longSide: CGFloat = 1400

    func picture(project: String, path: String, version: Int?) -> ConversationMediaPicture? {
        pictures[Self.key(project, path, version)]
    }

    func load(project: String, path: String, version: Int?) {
        let key = Self.key(project, path, version)
        switch pictures[key] {
        case .loading, .loaded: return
        case .failed, nil: break
        }
        guard let model else { return }
        pictures[key] = .loading
        let fetch = FileFetch(project: project, candidates: [path])
        fetches[key] = fetch
        fetch.onDone = { [weak self] phase in
            guard let self, let fetch = self.fetches.removeValue(forKey: key) else { return }
            guard case .ready(let url, _, _) = phase else {
                fetch.close()
                self.pictures[key] = .failed
                return
            }
            Task {
                let image = await Task.detached { Self.scaled(url) }.value
                fetch.close()
                self.keep(key, image)
            }
        }
        fetch.start(model: model)
    }

    private func keep(_ key: String, _ image: UIImage?) {
        guard let image else {
            pictures[key] = .failed
            return
        }
        pictures[key] = .loaded(image)
        kept.removeAll { $0.key == key }
        kept.append((key, image.cgImage.map { $0.bytesPerRow * $0.height } ?? 0))
        var total = kept.reduce(0) { $0 + $1.bytes }
        while total > Self.budget, kept.count > 1 {
            let oldest = kept.removeFirst()
            total -= oldest.bytes
            pictures[oldest.key] = nil
        }
    }

    /// A file written again at the same path is another picture.
    static func key(_ project: String, _ path: String, _ version: Int?) -> String {
        [project, path, version.map(String.init) ?? ""].joined(separator: "\u{0}")
    }

    private nonisolated static func scaled(_ url: URL) -> UIImage? {
        guard let source = CGImageSourceCreateWithURL(url as CFURL, nil) else { return nil }
        let options: [CFString: Any] = [
            kCGImageSourceCreateThumbnailFromImageAlways: true,
            kCGImageSourceCreateThumbnailWithTransform: true,
            kCGImageSourceThumbnailMaxPixelSize: longSide,
        ]
        guard let image = CGImageSourceCreateThumbnailAtIndex(source, 0, options as CFDictionary) else { return nil }
        return UIImage(cgImage: image)
    }
}
