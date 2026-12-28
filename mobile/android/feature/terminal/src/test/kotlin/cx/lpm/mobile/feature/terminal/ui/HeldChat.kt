package cx.lpm.mobile.feature.terminal.ui

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyListState
import androidx.compose.foundation.lazy.items
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.layout.positionInRoot
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.component.OpenedIsHere
import cx.lpm.mobile.core.designsystem.component.rememberReaderToggle
import cx.lpm.mobile.feature.terminal.conversation.ConversationFollow
import cx.lpm.mobile.feature.terminal.conversation.HoldableRow
import cx.lpm.mobile.feature.terminal.conversation.holdsRows
import cx.lpm.mobile.feature.terminal.conversation.rememberConversationFollow
import kotlinx.coroutines.CoroutineScope

/**
 * A chat 400 dp tall, laid out from the end up as `ConversationScreen` is, of rows that are a
 * line of 100 dp and what's under it. [placed] are the places each line was drawn at.
 */
internal class HeldChat(rows: Int = 10, private val above: Dp = 0.dp) {
    class Row(val id: String) {
        /** What the line opens to, and what it has under it now. */
        var opensTo by mutableStateOf(0.dp)
        var under by mutableStateOf(0.dp)

        /** What it opens to is read only then, and here. */
        var isHere by mutableStateOf(false)

        /** What the line shows and hides is over it. */
        var foot by mutableStateOf(0.dp)

        /** Rows of their own it puts in under it. */
        var opensRows = emptyList<Row>()
    }

    val list = LazyListState()

    /** From the newest up. */
    val rows = mutableStateListOf<Row>().apply { addAll((0 until rows).map { Row("$it") }) }

    /** What's under the rows, as the status is. */
    var status by mutableStateOf(0.dp)
    val placed = mutableMapOf<String, MutableList<Int>>()
    lateinit var follow: ConversationFollow
    lateinit var scope: CoroutineScope

    fun row(id: Int) = rows.first { it.id == "$id" }

    @Composable
    internal fun Content() {
        scope = rememberCoroutineScope()
        follow = rememberConversationFollow(list, 1.dp, above)
        val held = remember(follow) {
            follow.heldRow { key ->
                rows.indexOfFirst { it.id == key }.takeIf { it >= 0 }
                    ?.let { it + if (status > 0.dp) 2 else 1 }
            }
        }
        LaunchedEffect(follow) { follow.watch(held) }
        LazyColumn(
            Modifier.size(200.dp, 400.dp).holdsRows(held).testTag("list"),
            state = list,
            reverseLayout = true,
            verticalArrangement = Arrangement.spacedBy(0.dp, Alignment.Top)
        ) {
            item(key = "end") { Spacer(Modifier.height(1.dp)) }
            if (status > 0.dp) item(key = "status") { Spacer(Modifier.height(status)) }
            items(rows, key = { it.id }, contentType = { "row" }) { row ->
                HoldableRow(held, row.id) { Line(row) }
            }
        }
    }

    @Composable
    private fun Line(row: Row) = Column {
        val density = LocalDensity.current
        val toggle = rememberReaderToggle()
        val foot = rememberReaderToggle(foot = true)
        OpenedIsHere(row.isHere)
        Box(
            Modifier
                .then(toggle.place)
                .testTag("line ${row.id}")
                .onGloballyPositioned {
                    val y = with(density) { it.positionInRoot().y.toDp() }
                    placed.getOrPut(row.id) { mutableListOf() }.add(y.value.toInt())
                }
                .fillMaxWidth()
                .height(100.dp)
                .clickable {
                    if (row.opensTo == 0.dp && row.opensRows.isEmpty()) return@clickable
                    val opened = row.opensRows.any { it in rows }
                    val opens = row.under == 0.dp && !opened
                    toggle(opens)
                    row.under = if (opens) row.opensTo else 0.dp
                    if (opened) {
                        rows.removeAll(row.opensRows)
                    } else {
                        rows.addAll(rows.indexOf(row), row.opensRows)
                    }
                }
        )
        Spacer(Modifier.height(row.under))
        if (row.foot > 0.dp) {
            Spacer(Modifier.height(row.foot))
            Box(
                Modifier
                    .then(foot.place)
                    .testTag("foot ${row.id}")
                    .fillMaxWidth()
                    .height(40.dp)
                    .clickable {
                        val opens = row.foot != row.opensTo
                        foot(opens)
                        row.foot = if (opens) row.opensTo else 20.dp
                    }
            )
        }
    }
}
