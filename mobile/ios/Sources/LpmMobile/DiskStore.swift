import Foundation

/// Freeing space on the live Mac while its disk is low. The Mac owns what may go;
/// this mirrors what it reports and asks it to start.
@Observable @MainActor
final class DiskStore {
    @ObservationIgnored weak var model: AppModel?

    private(set) var state: MacDisk?
    /// The words of the notification a Mac too old to be asked sent, once it was tapped.
    private(set) var notice: DiskNotice?
    private(set) var starting = false
    private(set) var error: String?
    var sheetOpen = false
    /// A tapped notification waits for the Mac to say how its disk is.
    @ObservationIgnored private var tapped: DiskNotice?

    // MARK: from the Mac

    func noteReady(features: Set<String>) {
        starting = false
        guard features.contains(LpmClient.diskCleanFeature) else {
            state = nil
            sheetOpen = false
            if let tapped { notice = tapped }
            tapped = nil
            return
        }
        notice = nil
        model?.client?.disk()
    }

    func apply(_ next: MacDisk) {
        state = next
        if tapped != nil {
            tapped = nil
            sheetOpen = next.low
        }
    }

    func answered(_ next: MacDisk?, error: String?) {
        starting = false
        self.error = error
        if let next { apply(next) }
    }

    func handleConnectionReset() { starting = false }

    // MARK: to the Mac

    func open() {
        error = nil
        sheetOpen = true
    }

    func clean() {
        error = nil
        starting = true
        model?.client?.diskClean()
    }

    /// The notification that the disk is low was tapped: the sheet once the Mac says
    /// it still is, or the notification's own words from an older one.
    func openTapped(_ notice: DiskNotice) {
        error = nil
        tapped = notice
        if let client = model?.client, model?.link.isReady == true { noteReady(features: client.hostFeatures) }
    }

    func closeNotice() { notice = nil }
}
