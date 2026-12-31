import SwiftUI
import UIKit

extension UITextView {
    /// Text that selects but can't be typed in, as tall as its words and without padding.
    static func readOnly() -> UITextView {
        let view = UITextView(usingTextLayoutManager: true)
        view.isEditable = false
        view.isScrollEnabled = false
        view.backgroundColor = .clear
        view.textContainerInset = .zero
        view.textContainer.lineFragmentPadding = 0
        view.setContentCompressionResistancePriority(.defaultLow, for: .horizontal)
        return view
    }

    /// The proposed width, and the height the words take at it.
    func fitted(to proposal: ProposedViewSize) -> CGSize? {
        guard let width = proposal.width, width.isFinite else { return nil }
        let fit = sizeThatFits(CGSize(width: width, height: .greatestFiniteMagnitude))
        return CGSize(width: width, height: ceil(fit.height))
    }
}
