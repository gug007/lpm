import Observation
import UIKit

/// A site's icon and how it reads against the list.
struct SiteIcon {
    let image: UIImage
    let tone: IconTone?
}

/// Each site's icon for the About links on project rows, asked of the Mac once
/// per site a connection: the Mac fetches it from the site and keeps it.
@Observable @MainActor
final class LinkIconStore {
    @ObservationIgnored weak var model: AppModel?
    private var client: LpmClient? { model?.client }

    private(set) var icons: [String: SiteIcon] = [:]
    @ObservationIgnored private var asked = Set<String>()
    /// Sites the Mac has answered for, with an icon or without: a reconnect
    /// doesn't ask for them again.
    @ObservationIgnored private var answered = Set<String>()

    var available: Bool { client?.hostFeatures.contains(LpmClient.linkIconFeature) == true }

    func icon(for link: AboutLink) -> SiteIcon? {
        link.site.flatMap { icons[$0] }
    }

    func request(_ link: AboutLink) {
        guard available, let site = link.site, asked.insert(site).inserted else { return }
        client?.requestLinkIcon(url: link.url)
    }

    func apply(url: String, icon: String?) {
        guard let site = AboutLinks.iconSite(url) else { return }
        answered.insert(site)
        guard let icon, let comma = icon.firstIndex(of: ","), icon[..<comma].hasSuffix(";base64"),
              let data = Data(base64Encoded: String(icon[icon.index(after: comma)...])),
              let image = UIImage(data: data) else { return }
        icons[site] = SiteIcon(image: image, tone: IconTone.measure(image))
    }

    func handleConnectionReset() {
        asked = answered
    }
}
