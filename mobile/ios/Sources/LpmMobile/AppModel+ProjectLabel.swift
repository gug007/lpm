import Foundation

extension AppModel {
    /// A project the Mac names by its id, as the projects list shows it: a copy by
    /// its own label. One that isn't listed keeps its id.
    func projectLabel(_ name: String) -> String {
        guard let label = projects.first(where: { $0.name == name })?.label, !label.isEmpty else { return name }
        return label
    }

    /// Where a waiting `lpm generate` comes from: "Web shop on Studio Mac · 2 more waiting".
    func generatePlace(_ project: String) -> String {
        let place = project.isEmpty ? link.macLabel : "\(projectLabel(project)) on \(link.macLabel)"
        return generate.waiting > 0 ? "\(place) · \(generate.waiting) more waiting" : place
    }
}
