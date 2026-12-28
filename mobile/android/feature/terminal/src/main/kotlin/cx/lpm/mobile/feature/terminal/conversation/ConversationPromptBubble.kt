package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsPressedAsState
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.wrapContentHeight
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.graphics.BlendMode
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.CompositingStrategy
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.OpenedIsHere
import cx.lpm.mobile.core.designsystem.component.TouchTarget
import cx.lpm.mobile.core.designsystem.component.clickableTarget
import cx.lpm.mobile.core.designsystem.component.rememberReaderToggle
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.VideoRequest
import cx.lpm.mobile.feature.terminal.R
import kotlin.math.roundToInt

private const val FOLDED_LINES = 12

/** Where the fold's fade starts, down the folded words. */
private const val FADE_FROM = 0.82f

/**
 * A prompt's bubble: its pictures whole, then its words, which fade out past twelve
 * lines with how many more there are, or none counted when [text] is only its start. One
 * that [failed] to reach the agent is tinted red.
 */
@Composable
internal fun ConversationPromptBubble(
    text: String,
    modifier: Modifier = Modifier,
    images: Int = 0,
    attached: PromptImages? = null,
    links: ConversationPromptLinks = ConversationPromptLinks(),
    cut: CutPrompt? = null,
    failed: Boolean = false
) {
    var expanded by rememberSaveable { mutableStateOf(false) }
    val unread = cut != null && cut.whole == null
    if (unread && (expanded || cut.closed != null)) {
        LaunchedEffect(expanded) { cut.read(!expanded) }
    }
    OpenedIsHere(expanded && !unread)
    val written = cut?.whole ?: cut?.closed ?: text
    // One that asks for a video says so in a line of its own, not by the command that does.
    val video = remember(written) { VideoRequest.read(written) }
    val shown = video?.about ?: written
    var height by remember(shown) { mutableIntStateOf(0) }
    val colors = LpmTheme.colors
    val density = LocalDensity.current
    val linePx = with(density) { LpmTheme.typography.callout.lineHeight.toPx() }
    // Lines past the fold; none when it fits, or when folding would hide one line.
    val over = (height / linePx).roundToInt() - FOLDED_LINES
    val hidden = if (over >= 2) over else 0
    val folded = hidden > 0 && !expanded
    val shape = RoundedCornerShape(18.dp)
    val fill = if (failed) colors.red.copy(alpha = 0.1f) else colors.label.copy(alpha = 0.1f)
    val stroke = if (failed) {
        Modifier.border(1.dp, colors.red.copy(alpha = 0.35f), shape)
    } else {
        Modifier
    }
    Column(
        modifier
            .background(fill, shape)
            .then(stroke)
            .padding(horizontal = 14.dp, vertical = 10.dp),
        verticalArrangement = Arrangement.spacedBy(6.dp)
    ) {
        if (images > 0) Attached(images, attached)
        video?.let { VideoRequestLabel(it.quality) }
        if (shown.isNotEmpty()) {
            val fold = if (folded) {
                val max = with(density) { (linePx * FOLDED_LINES).toDp() }
                Modifier.heightIn(max = max).clipToBounds().fadeOut()
            } else {
                Modifier
            }
            ConversationPromptBody(
                text = shown,
                modifier = fold
                    .wrapContentHeight(Alignment.Top, unbounded = true)
                    .onSizeChanged { height = it.height },
                links = links
            )
        }
        if (hidden > 0) ShowLines(hidden.takeIf { !unread }, expanded) { expanded = !expanded }
    }
}

private fun Modifier.fadeOut(): Modifier = this
    .graphicsLayer { compositingStrategy = CompositingStrategy.Offscreen }
    .drawWithContent {
        drawContent()
        drawRect(
            Brush.verticalGradient(
                0f to Color.Black,
                FADE_FROM to Color.Black,
                1f to Color.Transparent
            ),
            blendMode = BlendMode.DstIn
        )
    }

@Composable
private fun ShowLines(hidden: Int?, expanded: Boolean, onToggle: () -> Unit) {
    val color = LpmTheme.colors.secondaryLabel
    val target = remember { TouchTarget() }
    val interaction = remember { MutableInteractionSource() }
    val pressed by interaction.collectIsPressedAsState()
    val toggle = rememberReaderToggle(foot = true)
    Row(
        toggle.place
            .clickableTarget(target, interaction, enabled = true, Role.Button, onClick = {
                toggle(opens = !expanded)
                onToggle()
            })
            .alpha(if (pressed) 0.3f else 1f),
        horizontalArrangement = Arrangement.spacedBy(2.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Text(
            text = when {
                expanded -> stringResource(R.string.conversation_show_less)
                hidden == null -> stringResource(R.string.conversation_show_more)
                else -> stringResource(R.string.conversation_show_more_lines, "$hidden")
            },
            style = LpmTheme.typography.footnote.copy(fontWeight = FontWeight.SemiBold),
            color = color
        )
        Icon(
            painter = painterResource(
                if (expanded) {
                    DesignR.drawable.ic_keyboard_arrow_up
                } else {
                    DesignR.drawable.ic_keyboard_arrow_down
                }
            ),
            contentDescription = null,
            tint = color,
            modifier = Modifier.size(16.dp)
        )
    }
}

@Composable
private fun Attached(images: Int, attached: PromptImages?) {
    if (attached != null && attached.actions.showsImages) {
        var opened by remember { mutableStateOf<Int?>(null) }
        Row(
            Modifier.horizontalScroll(rememberScrollState()),
            horizontalArrangement = Arrangement.spacedBy(6.dp),
            verticalAlignment = Alignment.Bottom
        ) {
            repeat(images) { index ->
                ConversationImageThumb(
                    state = attached.actions.image(attached.item, index),
                    index = index,
                    onLoad = { attached.actions.onLoadImage(attached.item, index) },
                    onOpen = { opened = index }
                )
            }
        }
        opened?.let { index ->
            ConversationImageViewer(attached, images, index, onDismiss = { opened = null })
        }
    } else {
        Row(
            horizontalArrangement = Arrangement.spacedBy(6.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Icon(
                painter = painterResource(DesignR.drawable.ic_image),
                contentDescription = null,
                tint = LpmTheme.colors.secondaryLabel,
                modifier = Modifier.size(16.dp)
            )
            Text(
                text = pluralStringResource(R.plurals.conversation_images, images, images),
                style = LpmTheme.typography.footnote,
                color = LpmTheme.colors.secondaryLabel
            )
        }
    }
}
