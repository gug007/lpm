import Foundation

extension AppModel {
    /// Opens the scanner again on a start that allowing the camera caused, over the
    /// screen it was on: the first pairing screen has it already, "Add a machine"
    /// or pairing a saved computer again opens first.
    func reopenScanner() {
        guard let kept = ScannerReturn.take(), kept.adding != macs.isEmpty else { return }
        scannerReturn = kept
        guard kept.adding else { return }
        if let id = kept.repairMacId, macs.contains(where: { $0.localId == id }) {
            repairMac(id, reason: .chosen)
        } else {
            beginAddMac()
        }
    }
}
