package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.foundation.background
import androidx.compose.foundation.gestures.animateScrollBy
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.text.selection.SelectionContainer
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.ModalSheet
import cx.lpm.mobile.core.designsystem.component.SearchField
import cx.lpm.mobile.core.designsystem.component.rememberModalSheetState
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.ConversationPart
import cx.lpm.mobile.core.ui.diff.DiffBlockKind
import cx.lpm.mobile.core.ui.diff.ParsedDiff
import cx.lpm.mobile.feature.terminal.R
import cx.lpm.mobile.feature.terminal.composer.SheetHeader
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

/**
 * A step's whole output, full screen: every line kept whole and scrolled sideways,
 * with find and copy. The conversation keeps its place behind it. A diff is parsed as it
 * opens, coloured as a file with extension [ext], and shows as lines until then. A
 * command's output ([tail]) opens at its end. One that came cut says so at that side, where
 * [rest] loads it; Copy reads it first.
 */
@Composable
internal fun ConversationOutputSheet(
    part: ConversationPart,
    ext: String,
    onDismiss: () -> Unit,
    modifier: Modifier = Modifier,
    tail: Boolean = false,
    rest: ConversationPartRest? = null
) {
    val load = rememberPartLoad()
    val diff = if (part.style == ConversationPart.Style.Diff) {
        rememberParsedDiff(part.text, ext)?.takeIf { it.blocks.isNotEmpty() }
    } else {
        null
    }
    val sheet = rememberModalSheetState()
    val copy = rememberCopy()
    var copied by remember { mutableStateOf(false) }
    var query by remember { mutableStateOf("") }
    var index by remember { mutableIntStateOf(0) }
    val lines = remember(part.text) { part.text.split("\n") }
    val matches = remember(diff, lines, query) {
        val units = diff?.blocks?.filter { it.kind == DiffBlockKind.Code }?.map { it.id to it.code }
            ?: lines.mapIndexed { line, text -> line to text }
        ConversationFind(query).matches(units)
    }
    val at = minOf(index, matches.size - 1)
    val find = ConversationFind(query, matches.getOrNull(at))
    LaunchedEffect(query) { index = 0 }
    ModalSheet(onDismissRequest = onDismiss, modifier = modifier, state = sheet) {
        SheetHeader(
            title = part.label.ifEmpty { stringResource(R.string.conversation_output) },
            leading = stringResource(
                if (copied) R.string.conversation_copied else R.string.conversation_copy
            ) to {
                load.copy(part, rest) {
                    copy(it)
                    copied = true
                }
            },
            trailing = stringResource(R.string.conversation_done) to { sheet.dismiss(onDismiss) }
        )
        SearchField(
            query = query,
            onQueryChange = { query = it },
            placeholder = stringResource(R.string.conversation_find),
            modifier = Modifier.padding(start = 16.dp, end = 16.dp, top = 12.dp, bottom = 8.dp)
        )
        val cut = Modifier.padding(horizontal = 16.dp, vertical = 6.dp)
        if (part.earlier > 0) ConversationPartCut(part, rest, load, cut)
        Box(Modifier.weight(1f).fillMaxWidth()) {
            if (diff != null) DiffOutput(diff, find) else LinesOutput(lines, find, tail)
        }
        if (part.earlier == 0) ConversationPartCut(part, rest, load, cut)
        ConversationPartAlert(load)
        if (query.isNotEmpty()) {
            FindBar(
                count = matches.size,
                at = at,
                onStep = { by ->
                    if (matches.isNotEmpty()) index = (at + by + matches.size) % matches.size
                }
            )
        }
    }
}

/** [text] parsed and coloured off the main thread, as Git review does; null until then. */
@Composable
private fun rememberParsedDiff(text: String, ext: String): ParsedDiff? {
    val parsed by produceState<ParsedDiff?>(null, text, ext) {
        value = withContext(Dispatchers.Default) { ParsedDiff.parse(text, ext) }
    }
    return parsed
}

@Composable
private fun DiffOutput(diff: ParsedDiff, find: ConversationFind) {
    val scroll = rememberScrollState()
    val tops = remember(diff) { mutableStateMapOf<Int, Float>() }
    BoxWithConstraints(Modifier.fillMaxSize()) {
        val height = constraints.maxHeight
        LaunchedEffect(find.current) {
            val top = find.current?.let { tops[it.unit] } ?: return@LaunchedEffect
            scroll.animateScrollTo((top - height / 2f).toInt().coerceAtLeast(0))
        }
        ConversationDiffView(
            parsed = diff,
            modifier = Modifier
                .verticalScroll(scroll)
                .padding(12.dp),
            find = find,
            onPlaced = { block, y -> tops[block] = y }
        )
    }
}

@Composable
private fun LinesOutput(lines: List<String>, find: ConversationFind, tail: Boolean) {
    val list = rememberLazyListState(
        initialFirstVisibleItemIndex = if (tail) lines.lastIndex else 0
    )
    val colors = LpmTheme.colors
    val current = find.current
    // The lines loaded before these leave the reader where they are.
    var count by remember { mutableIntStateOf(lines.size) }
    LaunchedEffect(lines) {
        val added = lines.size - count
        count = lines.size
        if (tail && added > 0) {
            list.scrollToItem(list.firstVisibleItemIndex + added, list.firstVisibleItemScrollOffset)
        }
    }
    LaunchedEffect(current) {
        val line = current?.unit ?: return@LaunchedEffect
        list.animateScrollToItem(line)
        list.animateScrollBy(-list.layoutInfo.viewportSize.height / 2f)
    }
    BoxWithConstraints(Modifier.fillMaxSize().horizontalScroll(rememberScrollState())) {
        SelectionContainer {
            LazyColumn(
                state = list,
                modifier = Modifier.widthIn(min = maxWidth),
                contentPadding = PaddingValues(12.dp)
            ) {
                itemsIndexed(lines) { line, text ->
                    val shown = text.ifEmpty { " " }
                    Text(
                        text = buildAnnotatedString {
                            append(shown)
                            find.marks(shown, line, colors.yellow).forEach {
                                addStyle(it.item, it.start, it.end)
                            }
                        },
                        style = LpmTheme.typography.footnote.copy(
                            fontFamily = FontFamily.Monospace
                        ),
                        color = colors.label,
                        softWrap = false
                    )
                }
            }
        }
    }
}

@Composable
private fun FindBar(count: Int, at: Int, onStep: (Int) -> Unit) {
    val colors = LpmTheme.colors
    Row(
        Modifier
            .fillMaxWidth()
            .padding(horizontal = 16.dp, vertical = 8.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Text(
            text = if (count == 0) {
                stringResource(R.string.conversation_no_matches)
            } else {
                stringResource(R.string.find_count, at + 1, count)
            },
            style = LpmTheme.typography.footnote,
            color = colors.label
        )
        Spacer(Modifier.weight(1f))
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            StepButton(
                DesignR.drawable.ic_keyboard_arrow_up,
                R.string.conversation_previous_match,
                enabled = count >= 2
            ) { onStep(-1) }
            StepButton(
                DesignR.drawable.ic_keyboard_arrow_down,
                R.string.conversation_next_match,
                enabled = count >= 2
            ) { onStep(1) }
        }
    }
}

@Composable
private fun StepButton(icon: Int, label: Int, enabled: Boolean, onClick: () -> Unit) {
    val colors = LpmTheme.colors
    IconButton(onClick = onClick, enabled = enabled, modifier = Modifier.size(36.dp)) {
        Icon(
            painterResource(icon),
            contentDescription = stringResource(label),
            tint = if (enabled) colors.label else colors.tertiaryLabel,
            modifier = Modifier
                .size(30.dp)
                .background(colors.label.copy(alpha = 0.1f), CircleShape)
                .padding(6.dp)
        )
    }
}
