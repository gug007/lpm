import SwiftUI
import UIKit

private let followBottomID = "following-bottom"
// What came before is asked for while this many screens are still above the
// reader, so a fast scroll back doesn't wait at the start for it.
private let aheadScreens: CGFloat = 3
// How long the content may still move after this view scrolls to the end itself.
private let ownScrollSpan: TimeInterval = 0.3
// How many frames a view in a row may take to be drawn and scrolled to.
private let withinFrames = 10

/// A vertical scroll view over live output that keeps the newest line in view
/// while the reader is at the end, and leaves them where they are once they
/// scroll back to read, so the next poll doesn't drag them down again.
struct FollowingScrollView<Content: View, Key: Equatable>: View {
    /// Changes whenever new output lands.
    let follow: Key
    /// What's sent and on its way, oldest first. One more takes the reader back to the
    /// end wherever they are.
    var sending: [String] = []
    /// What's listed, oldest first. Given, a button back to the end shows while the
    /// reader is away from it, with how many of these came in since they left.
    var entries: [String]?
    /// The newest of them, in a few words, for that button.
    var newest: String?
    /// What became of a prompt sent from up there, which that button says first.
    var sent: ConversationSentNote?
    /// To a video that got ready while the reader was away from the end.
    var ready: (() -> Void)?
    /// A view to open on rather than the end, put at the top. One less than a
    /// screen from the end leaves the end in view.
    var start: String?
    /// A view to bring to the top now, each time it's set again.
    var reveal: ConversationReveal?
    /// A row at the end to bring to the top for a reader who's at the end, each time it
    /// changes. One that fits under the bar leaves the end in view.
    var landing: String?
    /// A reader left on that row still counts as at the end for what comes next, until
    /// they scroll up.
    var keepsLanding = false
    /// Room left over a row brought to the top, for a bar drawn across it.
    var above: CGFloat = 0
    /// Changes when all that's listed is drawn another way: the end stays in view with
    /// no scroll to see.
    var drawnAs = ""
    /// Whether the end is on screen, each time that changes.
    var onSeesEnd: ((Bool) -> Void)?
    /// Given, it's called while the reader nears the start of `entries`, or all of it
    /// fits, and entries put in before the first keep the reader where they are.
    var onNearStart: (() -> Void)?
    @ViewBuilder let content: () -> Content

    @State private var atEnd = true
    @State private var viewportHeight: CGFloat = 0
    /// Where the content is in the scroll view. Read only off the body, so scrolling
    /// doesn't draw the view again.
    @State private var placed: CGRect?
    /// How tall the scroll view was then. Read only off the body.
    @State private var placedRoom: CGFloat = 0
    /// The end is on screen, and the reader got there.
    @State private var seesEnd = false
    /// The newest entry when the reader left the end.
    @State private var leftAt: String?
    /// On the way to the end or to `start`: passing by isn't the reader moving.
    @State private var heading: Heading?
    /// The first entry when the content was last placed.
    @State private var placedFirst: String?
    /// When this view last scrolled to the end itself. Read only off the body.
    @State private var pinnedAt = Date.distantPast
    /// On the row last landed on, short of the end, where `keepsLanding` holds the reader.
    @State private var landed = false
    /// When `drawnAs` last changed. Read only off the body.
    @State private var redrawnAt = Date.distantPast
    @State private var scroller = Scroller()

    private enum Heading { case end, start }

    private struct Placement: Equatable {
        let frame: CGRect
        let room: CGFloat
    }

    var body: some View {
        ScrollViewReader { proxy in
            ScrollView {
                VStack(spacing: 0) {
                    content().environment(\.readerToggles, ReaderToggles(list: scroller))
                    Color.clear.frame(height: 1).id(followBottomID)
                }
                .background(ScrollerFinder(scroller: scroller))
                // Only scrolling moves the content's top, so only scrolling
                // decides where the reader is; new output just grows the content
                // and can't count as them leaving the end.
                .onGeometryChange(for: Placement.self) {
                    Placement(frame: $0.frame(in: .scrollView), room: $0.bounds(of: .scrollView)?.height ?? 0)
                } action: { now in
                    let frame = now.frame
                    let old = placed
                    placed = frame
                    // A screen getting taller or shorter moves the content by itself.
                    if placedRoom != now.room, follows { pinnedAt = .now }
                    placedRoom = now.room
                    defer { settle() }
                    let first = entries?.first
                    if onNearStart != nil, first != placedFirst, placedFirst != nil, let old {
                        scroller.pushed(by: frame.height - old.height)
                        // On its way to a row, there's no place to keep.
                        if !follows, heading == nil { keepPlace(endAt: old.maxY, proxy) }
                    }
                    placedFirst = first
                    nearStart(frame, moved: old.map { $0.minY != frame.minY } ?? false)
                    if pastEnd(frame) { DispatchQueue.main.async { endIfPast(proxy) } }
                    // An entry that grows once it's drawn (a diff loading, a step opened)
                    // keeps the end in view while the reader is at it. What the reader opened
                    // can grow in the middle of a scroll to the end.
                    if let old, frame.height > old.height, frame.minY == old.minY || scroller.opens(),
                       follows, !landed, heading == nil {
                        DispatchQueue.main.async {
                            guard follows, !landed, heading == nil, !readerScrolls, !staysWithOpened() else { return }
                            pin(proxy, animated: Date.now.timeIntervalSince(redrawnAt) > ownScrollSpan)
                        }
                    }
                    if let old, heading == nil, Scroller.endReturns(frame, from: old, room: viewportHeight) {
                        atEnd = true
                    }
                    // Turning the phone reflows the content and moves it too.
                    guard let old, frame.minY != old.minY, frame.width == old.width,
                          viewportHeight > 0 else { return }
                    let end = nearEnd(frame)
                    if heading == .end {
                        if end { heading = nil }
                        return
                    }
                    // Only the reader going back up leaves the end: the screen getting
                    // taller or shorter moves the content too, and so does a scroll of
                    // this view's own while the rows it passes learn their heights.
                    if end { atEnd = true } else if frame.minY > old.minY, !ownScroll {
                        atEnd = false
                        landed = false
                    }
                }
            }
            .onGeometryChange(for: CGSize.self) { $0.size } action: { size in
                viewportHeight = size.height
                guard follows, !landed else { return }
                DispatchQueue.main.async { if follows, !landed { pin(proxy, animated: false) } }
            }
            .overlay(alignment: .bottom) {
                if entries != nil, !atEnd, heading == nil {
                    JumpToEndButton(count: unseen, newest: newest, sent: sent, ready: ready) { toEnd(proxy) }
                        .padding(.horizontal, 24)
                        .padding(.bottom, 10)
                        .transition(.opacity.combined(with: .scale(scale: 0.85)))
                }
            }
            .animation(.easeOut(duration: 0.15), value: atEnd)
            .onAppear {
                if let start { open(at: start, proxy) } else { pin(proxy, animated: false) }
            }
            .onChange(of: start) { _, id in
                if let id { open(at: id, proxy) }
            }
            .onChange(of: reveal) { _, asked in
                if let asked { open(at: asked.id, within: asked.within, down: asked.at, proxy) }
            }
            .onChange(of: landing) { _, row in
                guard let row, follows, !readerScrolls else { return }
                let top = ConversationReveal.top(of: row)
                open(at: top.id, within: top.within, proxy)
                landed = keepsLanding
            }
            .onChange(of: drawnAs) { _, _ in
                redrawnAt = .now
                if follows { pin(proxy, animated: false) }
            }
            .onChange(of: follow) { _, _ in
                scroller.landed()
                guard follows else { return }
                // Laying it out can move the content before the scroll below does, which
                // isn't the reader leaving the end.
                pinnedAt = .now
                // Once the new output is laid out: a lazy stack sizes a row only after
                // it's there, so the end isn't where it will be until then.
                DispatchQueue.main.async {
                    guard follows, !readerScrolls else { return }
                    pin(proxy, animated: true)
                }
            }
            .onChange(of: sending) { was, now in
                if let sent = now.last, !was.contains(sent) { toEnd(proxy) }
            }
            .onChange(of: atEnd) { _, now in leftAt = now ? nil : entries?.last }
            .onChange(of: seesEnd, initial: true) { _, now in onSeesEnd?(now) }
        }
    }

    /// New output keeps the end in view.
    private var follows: Bool { atEnd && heading != .start }

    private func nearEnd(_ frame: CGRect) -> Bool {
        Scroller.nearEnd(frame, room: viewportHeight)
    }

    /// Going to the end would take what the reader just opened off the top, so they stay
    /// where they tapped it.
    private func staysWithOpened() -> Bool {
        guard let placed, scroller.leaves(placed, room: viewportHeight, above: above) else { return false }
        scroller.rest()
        atEnd = nearEnd(placed)
        return true
    }

    /// How far the content is scrolled beyond its end: less than nothing short of it.
    private func beyondEnd(_ frame: CGRect) -> CGFloat {
        -frame.minY - max(0, frame.height - viewportHeight)
    }

    /// Scrolled beyond the end, as content that shrinks once its rows are measured
    /// leaves it: the screen shows nothing below what's left.
    private func pastEnd(_ frame: CGRect) -> Bool {
        viewportHeight > 0 && beyondEnd(frame) > 1
    }

    private func endIfPast(_ proxy: ScrollViewProxy) {
        guard heading == nil, !readerScrolls, let placed, pastEnd(placed) else { return }
        pin(proxy, animated: false)
    }

    /// The reader has the content in hand, or it's still moving from their flick.
    private var readerScrolls: Bool {
        scroller.view.map { $0.isDragging || $0.isDecelerating } ?? false
    }

    /// The content moving now is this view's own scroll to the end on its way.
    private var ownScroll: Bool {
        Date.now.timeIntervalSince(pinnedAt) < ownScrollSpan && !readerScrolls
    }

    private func pin(_ proxy: ScrollViewProxy, animated: Bool) {
        pinnedAt = .now
        landed = false
        if animated {
            withAnimation(.easeOut(duration: 0.15)) { proxy.scrollTo(followBottomID, anchor: .bottom) }
        } else {
            proxy.scrollTo(followBottomID, anchor: .bottom)
        }
        // The rows it passed learned their heights on the way, and a scroll asked for
        // while another moves doesn't take, so the end may not be where it stopped.
        DispatchQueue.main.asyncAfter(deadline: .now() + ownScrollSpan) {
            guard follows, !landed, heading == nil, !readerScrolls, let placed, abs(beyondEnd(placed)) > 1,
                  !staysWithOpened() else { return }
            pinnedAt = .now
            proxy.scrollTo(followBottomID, anchor: .bottom)
        }
    }

    private func nearStart(_ frame: CGRect, moved: Bool) {
        guard let onNearStart, heading == nil, viewportHeight > 0 else { return }
        if frame.height <= viewportHeight || (moved && frame.minY > -viewportHeight * aheadScreens) {
            onNearStart()
        }
    }

    /// Puts the end back `endAt` down from the top of the screen, as it was before
    /// entries went in above. The end marker is a point tall, so the anchor that lines
    /// it up there is that distance over the screen's height less the marker's.
    private func keepPlace(endAt: CGFloat, _ proxy: ScrollViewProxy) {
        guard viewportHeight > 1 else { return }
        proxy.scrollTo(followBottomID, anchor: UnitPoint(x: 0.5, y: (endAt - 1) / (viewportHeight - 1)))
    }

    private func settle() {
        let now = heading == nil && placed.map(nearEnd) == true
        if seesEnd != now { seesEnd = now }
    }

    private var unseen: Int {
        guard let entries, let leftAt, let at = entries.lastIndex(of: leftAt) else { return 0 }
        return entries.count - 1 - at
    }

    private func toEnd(_ proxy: ScrollViewProxy) {
        scroller.letGo()
        landed = false
        heading = .end
        atEnd = true
        settle()
        withAnimation(.easeOut(duration: 0.2)) { proxy.scrollTo(followBottomID, anchor: .bottom) }
        // A lazy stack learns its rows' heights on the way, so the end may have moved.
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.35) {
            guard heading == .end else { return }
            heading = nil
            proxy.scrollTo(followBottomID, anchor: .bottom)
            settle()
        }
    }

    /// To a row, or to the marker `within` it, a point tall.
    private func open(at id: String, within: String? = nil, down: CGFloat? = nil, _ proxy: ScrollViewProxy) {
        heading = .start
        settle()
        DispatchQueue.main.async {
            proxy.scrollTo(id, anchor: .top)
            if let within { return open(within: within, down: down ?? above, proxy) }
            DispatchQueue.main.async {
                leaveAbove()
                land(proxy)
            }
        }
    }

    /// Only a drawn view can be scrolled to, and its row is drawn a frame or more after
    /// the list gets there, so it's asked for until the list has settled on it. The
    /// anchor lines it up `down` from the top, as in `keepPlace`.
    private func open(within id: String, down: CGFloat, _ proxy: ScrollViewProxy) {
        Task {
            for _ in 0..<withinFrames where heading == .start && !readerScrolls {
                proxy.scrollTo(id, anchor: UnitPoint(x: 0.5, y: down / max(viewportHeight - 1, 1)))
                try? await Task.sleep(for: .milliseconds(16))
            }
            land(proxy)
        }
    }

    private func land(_ proxy: ScrollViewProxy) {
        guard heading == .start else { return }
        heading = nil
        if let placed { atEnd = nearEnd(placed) || landed }
        settle()
        endIfPast(proxy)
    }

    /// Move the row just brought to the top `above` further down, short of the start.
    /// Stopped by the end, it didn't reach the top, and moving it would leave the end.
    private func leaveAbove() {
        guard heading == .start, above > 0, let view = scroller.view else { return }
        let insets = view.adjustedContentInset
        let most = view.contentSize.height + insets.bottom - view.bounds.height
        guard view.contentOffset.y < most - 1 else { return }
        view.contentOffset.y = max(-insets.top, view.contentOffset.y - above)
    }
}

/// A view to bring into a scroll view; asking for the same one again is another ask.
struct ConversationReveal: Equatable {
    let id: String
    /// A marker in it to go to, a point tall.
    let within: String?
    /// How far down the screen that goes, or over its top when less than nothing; nil is
    /// right under the bar.
    let at: CGFloat?
    private let ask = UUID()

    init(_ id: String, within: String? = nil, at: CGFloat? = nil) {
        self.id = id
        self.within = within
        self.at = at
    }

    /// The top of a row, right under the bar. It's gone to until the list has settled, as
    /// a list that learns its rows' heights on the way can stop with the top off screen.
    static func top(of row: String) -> ConversationReveal {
        ConversationReveal(row, within: conversationRowTop(row))
    }
}
