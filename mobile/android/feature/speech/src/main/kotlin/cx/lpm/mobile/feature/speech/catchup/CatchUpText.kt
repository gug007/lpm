package cx.lpm.mobile.feature.speech.catchup

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.layout.onPlaced
import androidx.compose.ui.layout.positionInParent
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.feature.speech.R
import cx.lpm.mobile.feature.speech.text.SpeechSegment

/**
 * The reply as the voice says it (iOS `CatchUpText`), the sentence it's on dark and kept in
 * view.
 */
@Composable
internal fun CatchUpText(
    item: CatchUpItem,
    sentence: Int?,
    deviceNoun: String,
    modifier: Modifier = Modifier
) = key(item.id) {
    val blocks = remember(item) { item.sentences.blocks() }
    val at = sentence?.let { i -> blocks.indexOfFirst { block -> block.any { it.id == i } } }
    val scroll = rememberScrollState()
    val places = remember { mutableStateMapOf<Int, ClosedFloatingPointRange<Float>>() }
    LaunchedEffect(at) {
        val place = places[at] ?: return@LaunchedEffect
        val middle = (place.start + place.endInclusive) / 2
        scroll.animateScrollTo((middle - scroll.viewportSize / 2f).toInt())
    }
    Column(
        modifier
            .fillMaxWidth()
            .verticalScroll(scroll)
            .padding(vertical = 4.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp)
    ) {
        if (blocks.isEmpty()) {
            Text(
                text = stringResource(R.string.catch_up_no_text, deviceNoun),
                style = LpmTheme.typography.body,
                color = LpmTheme.colors.secondaryLabel
            )
        }
        blocks.forEachIndexed { i, block ->
            Block(
                block,
                sentence,
                Modifier.onPlaced {
                    val top = it.positionInParent().y
                    places[i] = top..(top + it.size.height)
                }
            )
        }
    }
}

@Composable
private fun Block(block: List<SpeechSegment>, sentence: Int?, modifier: Modifier = Modifier) {
    val spoken = SpanStyle(color = LpmTheme.colors.label)
    Text(
        text = buildAnnotatedString {
            block.forEachIndexed { i, part ->
                if (i > 0) append(' ')
                if (part.id ==
                    sentence
                ) {
                    withStyle(spoken) { append(part.text) }
                } else {
                    append(part.text)
                }
            }
        },
        style = LpmTheme.typography.title3,
        color = LpmTheme.colors.secondaryLabel,
        modifier = modifier
    )
}

/** The sentences of each paragraph, heading or list item. */
private fun List<SpeechSegment>.blocks(): List<List<SpeechSegment>> =
    fold(mutableListOf<MutableList<SpeechSegment>>()) { blocks, sentence ->
        val last = blocks.lastOrNull()
        if (last != null && last.last().blockId == sentence.blockId) {
            last += sentence
        } else {
            blocks += mutableListOf(sentence)
        }
        blocks
    }
