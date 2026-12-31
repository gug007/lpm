import Foundation

/// The Mac's disk while it's low on space (`disk` in PROTOCOL.md): what is free,
/// what comes back by itself once it's freed, and how freeing it goes.
struct MacDisk: Equatable {
    struct Group: Equatable {
        let name: String
        let bytes: Int64
    }

    struct ComesBack: Equatable {
        let bytes: Int64
        /// The biggest first.
        let groups: [Group]
    }

    struct Cleaning: Equatable {
        let freed: Int64
        let of: Int64
        /// What goes now: "web · target".
        let name: String

        var fraction: Double { of > 0 ? min(1, Double(freed) / Double(of)) : 0 }
        var line: String { "\(MacDisk.size(freed)) of \(MacDisk.size(of))" }
    }

    struct Cleaned: Equatable {
        let freed: Int64
        let problem: String?
    }

    var low: Bool
    var free: Int64?
    /// Nil until the Mac has added it up; no bytes when it isn't worth it.
    var comesBack: ComesBack?
    var cleaning: Cleaning?
    /// The last one started from a phone.
    var cleaned: Cleaned?

    init(_ o: [String: Any]) {
        func bytes(_ o: [String: Any], _ key: String) -> Int64? { (o[key] as? NSNumber)?.int64Value }
        low = o["low"] as? Bool ?? false
        free = bytes(o, "free")
        comesBack = (o["comesBack"] as? [String: Any]).map { found in
            ComesBack(bytes: bytes(found, "bytes") ?? 0,
                      groups: (found["groups"] as? [[String: Any]] ?? []).compactMap { group in
                          guard let name = group["name"] as? String, let size = bytes(group, "bytes") else { return nil }
                          return Group(name: name, bytes: size)
                      })
        }
        cleaning = (o["cleaning"] as? [String: Any]).map {
            Cleaning(freed: bytes($0, "freed") ?? 0, of: bytes($0, "of") ?? 0, name: $0["name"] as? String ?? "")
        }
        cleaned = (o["cleaned"] as? [String: Any]).map {
            Cleaned(freed: bytes($0, "freed") ?? 0, problem: $0["problem"] as? String)
        }
    }

    static func lowTitle(_ macName: String) -> String {
        "\(macName.prefix(1).uppercased())\(macName.dropFirst()) is low on disk space"
    }

    /// "14.2 GB is free. What comes back by itself makes room for 37.2 GB more."
    func line(noun: String) -> String {
        let more: String
        if let cleaning {
            more = "Freed \(cleaning.line) so far."
        } else if let comesBack {
            more = comesBack.bytes > 0
                ? "What comes back by itself makes room for \(Self.size(comesBack.bytes)) more."
                : "Open Disk space on the \(noun) to choose what else can go."
        } else {
            more = "Adding up what comes back by itself…"
        }
        return [free.map { "\(Self.size($0)) is free." }, more].compactMap { $0 }.joined(separator: " ")
    }

    /// The card's button; nil when there is nothing to free from here.
    var button: String? {
        if cleaning != nil { return "Show Progress…" }
        guard let bytes = comesBack?.bytes, bytes > 0 else { return nil }
        return "Free \(Self.size(bytes))…"
    }

    /// As the Mac's Disk space page says it: "14.2 GB", "2 GB", "250 MB".
    static func size(_ bytes: Int64) -> String {
        let gb = Double(bytes) / 1e9
        if gb >= 99.95 { return String(format: "%.0f GB", locale: Locale(identifier: "en_US_POSIX"), gb) }
        if gb >= 0.9995 {
            return String(format: "%.1f GB", locale: Locale(identifier: "en_US_POSIX"), gb)
                .replacingOccurrences(of: ".0 ", with: " ")
        }
        return "\(bytes / 1_000_000) MB"
    }
}
