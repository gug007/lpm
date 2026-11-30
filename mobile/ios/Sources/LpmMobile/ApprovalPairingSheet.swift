import SwiftUI

/// The waiting UI for approve-on-Mac pairing: the user tapped a nearby Mac, and
/// now confirms on the Mac itself. Shows the shared match code, waits for the
/// Allow tap, and reports a decline / timeout — always offering a fall back to
/// typing the pairing code instead.
struct ApprovalPairingSheet: View {
    @Environment(AppModel.self) private var model
    let macName: String
    let onCancel: () -> Void
    let onRetry: () -> Void
    let onEnterCode: () -> Void

    // The content's own height: a fixed `.medium` detent is half the screen,
    // which clips the waiting and failure states on a small iPhone.
    @State private var contentHeight: CGFloat = 0

    /// The name kept on one line: wrapped text would break it at a hyphen.
    private var macLabel: String {
        guard !macName.isEmpty else { return "your computer" }
        return macName.replacingOccurrences(of: "-", with: "\u{2011}")
            .replacingOccurrences(of: " ", with: "\u{00A0}")
    }

    var body: some View {
        VStack(spacing: 24) {
            switch model.approvalPairing {
            case .waiting(let code):
                waiting(code)
            case .denied(let reason, let message):
                switch reason {
                case "busy":
                    failure(icon: "hourglass", title: "Computer is busy",
                            message: "\(macLabel) is busy with another pairing request. Try again in a moment.")
                case LpmClient.badAddressReason:
                    failure(icon: "exclamationmark.triangle", title: "Address not usable",
                            message: "This \(ThisDevice.noun) can't connect to the address found for \(macLabel). Enter the pairing details from your computer instead.")
                default:
                    failure(icon: "hand.raised.slash", title: "Pairing declined",
                            message: message ?? "Pairing was declined on the computer.")
                }
            case .timedOut:
                failure(icon: "clock.badge.xmark", title: "No answer",
                        message: "No answer from \(macLabel). Make sure lpm is open on your computer.")
            case .requesting, .none:
                requesting
            }
        }
        .frame(maxWidth: .infinity)
        .padding(28)
        .fixedSize(horizontal: false, vertical: true)
        .onGeometryChange(for: CGFloat.self) { $0.size.height } action: { contentHeight = $0 }
        .frame(maxHeight: .infinity, alignment: .top)
        .presentationDetents(contentHeight > 0 ? [.height(contentHeight)] : [.medium])
        .interactiveDismissDisabled()
    }

    private var requesting: some View {
        VStack(spacing: 18) {
            ProgressView().controlSize(.large)
            Text("Contacting \(macLabel)…")
                .font(.headline)
                .multilineTextAlignment(.center)
            enterCodeButton
        }
    }

    private func waiting(_ code: String) -> some View {
        VStack(spacing: 20) {
            Image(systemName: "checkmark.shield")
                .font(.system(size: 40, weight: .semibold))
                .symbolRenderingMode(.hierarchical)
                .foregroundStyle(.blue)

            VStack(spacing: 6) {
                Text("Confirm on your computer")
                    .font(.title3.weight(.bold))
                Text("Approve this \(ThisDevice.noun) in the lpm window on \(macLabel), and check the code matches.")
                    .font(.callout)
                    .foregroundStyle(.secondary)
                    .multilineTextAlignment(.center)
                    .fixedSize(horizontal: false, vertical: true)
            }

            Text(grouped(code))
                .font(.system(size: 46, weight: .bold, design: .rounded))
                .monospacedDigit()
                .kerning(2)
                .padding(.vertical, 12)
                .frame(maxWidth: .infinity)
                .background(
                    Color(uiColor: .secondarySystemGroupedBackground),
                    in: RoundedRectangle(cornerRadius: 18, style: .continuous)
                )

            HStack(spacing: 8) {
                ProgressView().controlSize(.small)
                Text("Waiting for approval…")
                    .font(.subheadline)
                    .foregroundStyle(.secondary)
            }

            VStack(spacing: 6) {
                Button(role: .cancel, action: onCancel) {
                    Text("Cancel").frame(maxWidth: .infinity, minHeight: 44)
                }
                .buttonStyle(.bordered)
                .buttonBorderShape(.roundedRectangle(radius: 12))
                enterCodeButton
            }
        }
    }

    private func failure(icon: String, title: String, message: String) -> some View {
        VStack(spacing: 18) {
            Image(systemName: icon)
                .font(.system(size: 38, weight: .semibold))
                .symbolRenderingMode(.hierarchical)
                .foregroundStyle(.orange)

            VStack(spacing: 6) {
                Text(title).font(.title3.weight(.bold))
                Text(message)
                    .font(.callout)
                    .foregroundStyle(.secondary)
                    .multilineTextAlignment(.center)
                    .fixedSize(horizontal: false, vertical: true)
            }

            VStack(spacing: 6) {
                Button(action: onRetry) {
                    Text("Try Again").frame(maxWidth: .infinity, minHeight: 46)
                }
                .buttonStyle(.borderedProminent)
                .buttonBorderShape(.roundedRectangle(radius: 12))

                Button(action: onCancel) {
                    Text("Cancel").frame(maxWidth: .infinity, minHeight: 44)
                }
                .buttonStyle(.bordered)
                .buttonBorderShape(.roundedRectangle(radius: 12))

                enterCodeButton
            }
        }
    }

    private var enterCodeButton: some View {
        Button("Enter code instead", action: onEnterCode)
            .font(.subheadline)
            .padding(.top, 2)
    }

    /// Group a 4-digit match code as "12 34" for legibility; any other length is
    /// shown verbatim.
    private func grouped(_ code: String) -> String {
        guard code.count == 4 else { return code }
        let mid = code.index(code.startIndex, offsetBy: 2)
        return code[..<mid] + " " + code[mid...]
    }
}
