import AppIntents
import Foundation

/// A project Siri and Shortcuts can name: one the share sheet's directory lists,
/// on a Mac this phone reaches directly.
struct LpmProjectEntity: AppEntity {
    static let typeDisplayRepresentation: TypeDisplayRepresentation = "Project"
    static let defaultQuery = LpmProjectQuery()

    let serverId: String
    let name: String
    let title: String
    let mac: String

    var id: String { Self.id(serverId: serverId, name: name) }

    var displayRepresentation: DisplayRepresentation {
        DisplayRepresentation(title: "\(title)", subtitle: "\(mac)")
    }

    static func id(serverId: String, name: String) -> String { serverId + "\u{1F}" + name }

    static func all() -> [LpmProjectEntity] {
        ShareDirectory.load().macs.flatMap { mac in
            mac.projects.map { LpmProjectEntity(serverId: mac.serverId, name: $0.name, title: $0.title, mac: mac.name) }
        }
    }
}

struct LpmProjectQuery: EntityStringQuery {
    func entities(for identifiers: [String]) async throws -> [LpmProjectEntity] {
        let all = LpmProjectEntity.all()
        return identifiers.compactMap { id in all.first { $0.id == id } }
    }

    func suggestedEntities() async throws -> [LpmProjectEntity] {
        LpmProjectEntity.all()
    }

    func entities(matching string: String) async throws -> [LpmProjectEntity] {
        let words = string.trimmingCharacters(in: .whitespacesAndNewlines)
        return LpmProjectEntity.all().filter {
            $0.title.localizedCaseInsensitiveContains(words) || $0.name.localizedCaseInsensitiveContains(words)
        }
    }
}

/// A Mac this phone is paired with directly.
struct LpmMacEntity: AppEntity {
    static let typeDisplayRepresentation: TypeDisplayRepresentation = "Mac"
    static let defaultQuery = LpmMacQuery()

    let id: String
    let name: String

    var displayRepresentation: DisplayRepresentation { DisplayRepresentation(title: "\(name)") }

    static func all() -> [LpmMacEntity] {
        MacStore.loadRecords().compactMap { record in
            guard record.via == nil, let serverId = record.serverId else { return nil }
            return LpmMacEntity(id: serverId, name: record.displayName)
        }
    }
}

struct LpmMacQuery: EntityQuery {
    func entities(for identifiers: [String]) async throws -> [LpmMacEntity] {
        let all = LpmMacEntity.all()
        return identifiers.compactMap { id in all.first { $0.id == id } }
    }

    func suggestedEntities() async throws -> [LpmMacEntity] {
        LpmMacEntity.all()
    }
}
