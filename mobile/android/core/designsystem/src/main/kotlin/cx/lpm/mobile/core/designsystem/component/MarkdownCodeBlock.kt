package cx.lpm.mobile.core.designsystem.component

import android.content.ClipData
import androidx.compose.animation.animateContentSize
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.wrapContentHeight
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.selection.DisableSelection
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.ClipEntry
import androidx.compose.ui.platform.LocalClipboard
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.LinkAnnotation
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.text.withLink
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.ConversationFileLinks
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

/**
 * A fenced block of markdown under its header, always in sight (iOS `MarkdownCodeBlock`):
 * what it's written in and the [file] it shows, then Wrap for code with a long line, Run
 * in Terminal for a block of commands where [run] is given, Open for a file that [link]
 * names a place for (opened through [onLink]), and Copy. The paths its lines name that [link]
 * names a place for take a tap, and look as they did. A long one folds to its first lines
 * behind a fade that says how many it has. A diagram's code is drawn, with a button for
 * the code. As the desktop's code blocks have them. Code keeps its lines and scrolls
 * sideways unless the reader picked Wrap ([LocalCodeWrap]); a block of words ([wraps])
 * wraps, and one of plain text is tinted while [reading] aloud reads it.
 */
@Composable
fun MarkdownCodeBlock(
    code: String,
    language: String,
    wraps: Boolean,
    modifier: Modifier = Modifier,
    run: ((String) -> Unit)? = null,
    file: CodeFile? = null,
    link: ((String) -> String?)? = null,
    onLink: (String) -> Unit = {},
    reading: Boolean = false
) {
    val colors = LpmTheme.colors
    val lines = remember(code) { code.count { it == '\n' } + 1 }
    val drawer = LocalDiagramDrawer.current?.takeIf { isDiagram(language) }
    val drawing = drawer?.let { rememberDrawing(it, code) }
    val draws = drawer != null && (drawing == null || drawing.picture != null)
    var showsCode by rememberSaveable { mutableStateOf(false) }
    val wrap = LocalCodeWrap.current
    val offersWrap = remember(code) { MarkdownCodeInfo.offersWrap(code) }
    Column(
        modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(10.dp))
            .background(colors.secondarySystemBackground)
            .drawWithContent {
                drawContent()
                if (reading) drawRect(colors.tint.copy(alpha = SPEAKING_ALPHA))
            }
    ) {
        DisableSelection {
            CodeHeader(
                code,
                language,
                file,
                run,
                file?.let { link?.invoke(it.raw) },
                onLink
            ) {
                if (draws) {
                    val other = when {
                        showsCode -> R.string.markdown_code_diagram
                        else -> R.string.markdown_code_code
                    }
                    HeaderButton(stringResource(other)) { showsCode = !showsCode }
                }
                if (wrap != null && !wraps && !(draws && !showsCode) && offersWrap) {
                    HeaderButton(stringResource(R.string.markdown_code_wrap), selected = wrap.on) {
                        wrap.toggle()
                    }
                }
            }
        }
        Rule()
        if (draws && !showsCode) {
            MarkdownDiagram(drawing, lines)
        } else {
            CodeLines(code, lines, wraps || wrap?.on == true, link, onLink)
        }
    }
}

/** The block's own lines, a long one's folded, the files they name that [link] places links. */
@Composable
private fun ColumnScope.CodeLines(
    code: String,
    lines: Int,
    wraps: Boolean,
    link: ((String) -> String?)?,
    onLink: (String) -> Unit
) {
    val folds = lines > FOLD_LINES
    var whole by rememberSaveable { mutableStateOf(false) }
    val folded = folds && !whole
    val open by rememberUpdatedState(onLink)
    val text = remember(code, link) {
        if (link == null) return@remember AnnotatedString(code)
        buildAnnotatedString {
            var at = 0
            for (range in ConversationFileLinks.writtenInCode(code)) {
                val to = link(code.substring(range)) ?: continue
                append(code, at, range.first)
                withLink(LinkAnnotation.Clickable(to) { open(to) }) {
                    append(code.substring(range))
                }
                at = range.last + 1
            }
            append(code, at, code.length)
        }
    }
    Box(
        Modifier
            .fillMaxWidth()
            .animateContentSize()
            .then(if (folded) Modifier.heightIn(max = FOLDED_HEIGHT) else Modifier)
            .clipToBounds()
    ) {
        Text(
            text = text,
            style = LpmTheme.typography.footnote.copy(fontFamily = FontFamily.Monospace),
            softWrap = wraps,
            modifier = Modifier
                .fillMaxWidth()
                .wrapContentHeight(Alignment.Top, unbounded = true)
                .then(if (wraps) Modifier else Modifier.horizontalScroll(rememberScrollState()))
                .padding(10.dp)
        )
        if (folded) {
            val fill = LpmTheme.colors.secondarySystemBackground
            Box(
                Modifier
                    .align(Alignment.BottomCenter)
                    .fillMaxWidth()
                    .height(44.dp)
                    .background(Brush.verticalGradient(listOf(fill.copy(alpha = 0f), fill)))
            )
        }
    }
    if (folds) {
        Rule()
        DisableSelection { FoldButton(whole, lines) { whole = !whole } }
    }
}

/** What the block is written in and the file it shows, then what it offers, [extra] first. */
@Composable
private fun CodeHeader(
    code: String,
    language: String,
    file: CodeFile?,
    run: ((String) -> Unit)?,
    opens: String?,
    onLink: (String) -> Unit,
    extra: @Composable () -> Unit
) {
    val colors = LpmTheme.colors
    val mono = LpmTheme.typography.caption1.copy(fontFamily = FontFamily.Monospace)
    Row(
        Modifier
            .fillMaxWidth()
            .padding(start = 10.dp, end = 4.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(6.dp)
    ) {
        Text(
            text = language.ifEmpty { stringResource(R.string.markdown_code_plain) },
            style = mono,
            color = colors.secondaryLabel,
            maxLines = 1
        )
        if (file != null) {
            Text(
                text = file.label,
                style = mono,
                color = colors.label,
                maxLines = 1,
                overflow = TextOverflow.StartEllipsis,
                modifier = Modifier.weight(1f)
            )
        } else {
            Spacer(Modifier.weight(1f))
        }
        extra()
        val command = remember(run != null, code, language, file) {
            if (run != null) ShellCommand.offered(code, language, file) else ""
        }
        if (run != null && command.isNotEmpty()) {
            HeaderButton(stringResource(R.string.markdown_code_run)) { run(command) }
        }
        if (file != null && opens != null) {
            HeaderButton(
                stringResource(R.string.markdown_code_open),
                stringResource(R.string.markdown_code_open_file, file.label)
            ) { onLink(opens) }
        }
        CopyButton(code)
    }
}

/** A text button in the header; a toggle ([selected] given) is grey while off. */
@Composable
private fun HeaderButton(
    text: String,
    said: String = text,
    selected: Boolean? = null,
    onClick: () -> Unit
) {
    val haptics = LocalHapticFeedback.current
    Text(
        text = text,
        style = LpmTheme.typography.caption1.copy(fontWeight = FontWeight.Medium),
        color = if (selected == false) LpmTheme.colors.secondaryLabel else LpmTheme.colors.tint,
        maxLines = 1,
        modifier = Modifier
            .heightIn(min = 32.dp)
            .clickable(role = Role.Button) {
                haptics.performHapticFeedback(HapticFeedbackType.VirtualKey)
                onClick()
            }
            .semantics {
                contentDescription = said
                if (selected != null) this.selected = selected
            }
            .padding(horizontal = 6.dp)
            .wrapContentHeight()
    )
}

/** "Show All 40 Lines", or "Show Less" once they show. */
@Composable
private fun FoldButton(whole: Boolean, lines: Int, onToggle: () -> Unit) {
    val secondary = LpmTheme.colors.secondaryLabel
    Row(
        Modifier
            .fillMaxWidth()
            .heightIn(min = 32.dp)
            .clickable(role = Role.Button, onClick = onToggle)
            .padding(horizontal = 10.dp),
        horizontalArrangement = Arrangement.spacedBy(6.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Icon(
            painter = painterResource(
                if (whole) R.drawable.ic_keyboard_arrow_up else R.drawable.ic_keyboard_arrow_down
            ),
            contentDescription = null,
            tint = secondary,
            modifier = Modifier.size(16.dp)
        )
        Text(
            text = if (whole) {
                stringResource(R.string.markdown_code_show_less)
            } else {
                stringResource(R.string.markdown_code_show_all, lines.toString())
            },
            style = LpmTheme.typography.caption1.copy(fontWeight = FontWeight.Medium),
            color = secondary
        )
    }
}

@Composable
private fun Rule() {
    Spacer(
        Modifier
            .fillMaxWidth()
            .height(0.5.dp)
            .background(LpmTheme.colors.separator)
    )
}

@Composable
private fun CopyButton(code: String) {
    val colors = LpmTheme.colors
    val clipboard = LocalClipboard.current
    val haptics = LocalHapticFeedback.current
    val scope = rememberCoroutineScope()
    var copied by remember { mutableStateOf(false) }
    LaunchedEffect(copied) {
        if (copied) {
            delay(COPIED_MS)
            copied = false
        }
    }
    Box(
        Modifier
            .size(32.dp)
            .clickable(role = Role.Button) {
                scope.launch {
                    clipboard.setClipEntry(ClipEntry(ClipData.newPlainText("code", code)))
                }
                haptics.performHapticFeedback(HapticFeedbackType.Confirm)
                copied = true
            },
        contentAlignment = Alignment.Center
    ) {
        Icon(
            painter = painterResource(
                if (copied) R.drawable.ic_check else R.drawable.ic_content_copy
            ),
            contentDescription = stringResource(
                if (copied) R.string.markdown_code_copied else R.string.markdown_code_copy
            ),
            tint = if (copied) colors.green else colors.secondaryLabel,
            modifier = Modifier.size(14.dp)
        )
    }
}

private const val COPIED_MS = 1_500L

/** Past this many lines a block folds, to this height. */
private const val FOLD_LINES = 25
private val FOLDED_HEIGHT = 300.dp
