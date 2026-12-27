package cx.lpm.mobile.feature.projects.list

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.ExitTransition
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.foundation.ScrollState
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.Stable
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawWithCache
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.layout.LayoutCoordinates
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.model.AgentState
import cx.lpm.mobile.core.model.ProjectAgentRow
import cx.lpm.mobile.core.ui.agentLimitTint
import cx.lpm.mobile.core.ui.pulseAlpha
import cx.lpm.mobile.core.ui.sweepProgress
import cx.lpm.mobile.core.ui.tint
import cx.lpm.mobile.core.ui.workingSweep
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt

/** Each agent past an end of the list, most urgent first. */
@Immutable
internal data class AgentsOutOfView(
    val above: List<EdgeTone> = emptyList(),
    val below: List<EdgeTone> = emptyList()
) {
    /** Without those waiting past an end where a question is docked. */
    fun leavingOut(docked: AsksOutOfView) = AgentsOutOfView(
        if (docked.above.isEmpty()) above else above.filter { it != EdgeTone.NeedsYou },
        if (docked.below.isEmpty()) below else below.filter { it != EdgeTone.NeedsYou }
    )
}

/**
 * What the ends of the list speak up about, most urgent first. An agent its plan's limit
 * stopped is told apart from one that failed.
 */
enum class EdgeTone { NeedsYou, Error, Limit, Working }

private val AgentState.edgeTone: EdgeTone?
    get() = when (this) {
        AgentState.NeedsYou -> EdgeTone.NeedsYou
        AgentState.Error -> EdgeTone.Error
        AgentState.Working -> EdgeTone.Working
        AgentState.Done, AgentState.Idle -> null
    }

/**
 * What an agent's own line says, for its tab's other agents too: the ones still
 * going or waiting on someone. Finished agents stay out, as they do from a folded
 * folder on the desktop, and a row already looked at waits on nobody, however it
 * ended.
 */
internal val ProjectAgentRow.edgeStates: List<EdgeTone>
    get() {
        if (seen) return emptyList()
        val own = if (limit == null) state.edgeTone else EdgeTone.Limit
        return listOfNotNull(own) + shared.mapNotNull { it.edgeTone }
    }

/** One agent's piece of an end line, in pixels from the line's start. */
internal data class EdgePiece(val start: Float, val end: Float)

/**
 * Where each of [count] agents' pieces sits along a line [width] long: equal pieces
 * [gap] apart, three times that after every fifth so a long run still reads in
 * fives, on whole pixels so the gaps stay sharp. Pieces that no longer fit are left
 * off.
 */
internal fun edgeLinePieces(count: Int, width: Float, gap: Float): List<EdgePiece> {
    if (count <= 0) return emptyList()
    val wide = gap * 3
    val gaps = (count - 1) * gap + (count - 1) / 5 * (wide - gap)
    val unit = max((width - gaps) / count, gap)
    val pieces = mutableListOf<EdgePiece>()
    var position = 0f
    for (piece in 1..count) {
        val start = position.roundToInt().toFloat()
        if (start >= width) break
        position += unit
        pieces += EdgePiece(start, min(position.roundToInt().toFloat(), width))
        position += if (piece % 5 == 0) wide else gap
    }
    return pieces
}

/** Where a row sits in the list's scrolled column, in pixels. */
private data class RowSpan(val middle: Float, val height: Float) {
    val top get() = middle - height / 2
    val bottom get() = middle + height / 2
}

/** Where the list's agents sit in its scrolled column, and what each is doing. */
@Stable
class AgentEdgeRows {
    private val states = mutableStateMapOf<String, List<EdgeTone>>()
    private val spans = mutableStateMapOf<String, RowSpan>()

    /** The column that scrolls, which every row is measured against. */
    internal var content: LayoutCoordinates? = null

    internal fun setStates(key: String, agents: List<EdgeTone>) {
        if (agents.isEmpty()) states.remove(key) else states[key] = agents
    }

    internal fun place(key: String, row: LayoutCoordinates) {
        val column = content?.takeIf { it.isAttached } ?: return
        val box = column.localBoundingBoxOf(row, clipBounds = false)
        placeAt(key, box.center.y, box.height)
    }

    internal fun placeAt(key: String, middle: Float, height: Float = 0f) {
        val span = RowSpan(middle, height)
        if (spans[key] != span) spans[key] = span
    }

    internal fun middle(key: String): Float? = spans[key]?.middle

    internal fun remove(key: String) {
        states.remove(key)
        spans.remove(key)
    }

    /** A row counts as gone once less than half of it shows. */
    internal fun outOfView(scroll: Int, viewport: Int): AgentsOutOfView {
        val above = mutableListOf<EdgeTone>()
        val below = mutableListOf<EdgeTone>()
        for ((key, agents) in states) {
            val middle = spans[key]?.middle ?: continue
            when {
                middle < scroll -> above += agents
                middle > scroll + viewport -> below += agents
            }
        }
        above.sort()
        below.sort()
        return AgentsOutOfView(above, below)
    }

    /**
     * Which end each ask's row is past. One counts as gone once any of it is cut off,
     * since the answers sit at its bottom; one too tall to ever show whole, once its
     * middle has left.
     */
    internal fun asksOutOfView(asks: List<ProjectAsk>, scroll: Int, viewport: Int): AsksOutOfView {
        val above = mutableSetOf<String>()
        val below = mutableSetOf<String>()
        for (ask in asks) {
            val span = spans[ask.row] ?: continue
            val tall = span.height > viewport
            when {
                (if (tall) span.middle else span.top + CUT_SLACK) < scroll -> above += ask.id

                (if (tall) span.middle else span.bottom - CUT_SLACK) > scroll + viewport ->
                    below += ask.id
            }
        }
        return AsksOutOfView(above, below)
    }
}

/** Rows land on fractions of a pixel. */
private const val CUT_SLACK = 1f

/** Reports [content]'s place in the list, standing for the agents in [states]. */
@Composable
internal fun AgentEdgeRow(
    rows: AgentEdgeRows,
    key: String,
    states: List<EdgeTone>,
    content: @Composable () -> Unit
) {
    DisposableEffect(rows, key) { onDispose { rows.remove(key) } }
    DisposableEffect(rows, key, states) {
        rows.setStates(key, states)
        onDispose { }
    }
    Box(Modifier.onGloballyPositioned { rows.place(key, it) }) { content() }
}

/**
 * A line along whichever end of the list has agents past it, a piece for each but those
 * waiting where one of the [asks] is docked, which speaks for them. The last [covered]
 * pixels of the list are under the bottom bar, where no row can be read.
 */
@Composable
internal fun AgentEdgeLines(
    rows: AgentEdgeRows,
    scroll: ScrollState,
    modifier: Modifier = Modifier,
    covered: Int = 0,
    asks: List<ProjectAsk> = emptyList()
) {
    val listed by rememberUpdatedState(asks)
    val edges by remember(rows, scroll, covered) {
        derivedStateOf {
            val viewport = scroll.viewportSize - covered
            val docked = rows.asksOutOfView(listed, scroll.value, viewport)
            rows.outOfView(scroll.value, viewport).leavingOut(docked)
        }
    }
    Box(modifier.fillMaxSize()) {
        AgentEdgeLine(edges.above, Modifier.align(Alignment.TopCenter))
        AgentEdgeLine(edges.below, Modifier.align(Alignment.BottomCenter))
    }
}

@Composable
private fun AgentEdgeLine(states: List<EdgeTone>, modifier: Modifier = Modifier) {
    AnimatedVisibility(
        visible = states.isNotEmpty(),
        modifier = modifier.fillMaxWidth(),
        enter = fadeIn(tween(LINE_FADE_MS)),
        exit = ExitTransition.None
    ) {
        Box(
            Modifier
                .fillMaxWidth()
                .height(LINE_HEIGHT)
        ) {
            for (tone in states.distinct()) key(tone) { AgentEdgeRun(tone, states) }
        }
    }
}

/** [state]'s pieces of a line split for each agent in [states], drawn as one so they sweep and pulse together. */
@Composable
private fun AgentEdgeRun(state: EdgeTone, states: List<EdgeTone>) {
    val tone = when (state) {
        EdgeTone.Working -> Modifier.workingSweep(sweepProgress())

        EdgeTone.NeedsYou -> {
            val alpha = pulseAlpha()
            Modifier.graphicsLayer { this.alpha = alpha() }
        }

        else -> Modifier
    }
    val color = when (state) {
        EdgeTone.NeedsYou -> AgentState.NeedsYou.tint
        EdgeTone.Error -> AgentState.Error.tint
        EdgeTone.Limit -> agentLimitTint
        EdgeTone.Working -> Color.White
    }
    Spacer(
        tone
            .fillMaxSize()
            .drawWithCache {
                val pieces = edgeLinePieces(
                    states.size,
                    size.width,
                    PIECE_GAP.roundToPx().toFloat()
                )
                    .filterIndexed { index, _ -> states[index] == state }
                onDrawBehind {
                    for (piece in pieces) {
                        drawRect(
                            color,
                            Offset(piece.start, 0f),
                            Size(piece.end - piece.start, size.height)
                        )
                    }
                }
            }
    )
}

private const val LINE_FADE_MS = 160
private val LINE_HEIGHT = 2.dp
private val PIECE_GAP = 2.dp
