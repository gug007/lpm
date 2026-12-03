package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.clickableNoIndication
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.ConversationMedia
import cx.lpm.mobile.feature.terminal.R

/**
 * A picture an answer names, filling the box it's given: a soft pulse while it comes
 * off the Mac, and a quiet note once the file is gone. Given [opens], a tap opens
 * that file.
 */
@Composable
internal fun ConversationMediaPictureView(
    path: String,
    actions: ConversationActions,
    modifier: Modifier = Modifier,
    small: Boolean = false,
    opens: ConversationMedia? = null
) {
    LaunchedEffect(path) { actions.onLoadPicture(path) }
    val state = actions.picture(path)
    val colors = LpmTheme.colors
    val opening = opens?.let { media ->
        val label = stringResource(R.string.conversation_media_full_screen, media.name)
        Modifier
            .clickableNoIndication({ actions.onOpenPath(media.path) })
            .clearAndSetSemantics { contentDescription = label }
    }
    Box(
        modifier
            .then(opening ?: Modifier)
            .clipToBounds()
            .background(colors.label.copy(alpha = 0.08f)),
        contentAlignment = Alignment.Center
    ) {
        when (state) {
            is ConversationMediaPicture.Loaded -> Image(
                bitmap = state.image.bitmap,
                contentDescription = null,
                contentScale = ContentScale.Crop,
                modifier = Modifier.fillMaxSize()
            )

            ConversationMediaPicture.Failed -> Column(
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.spacedBy(4.dp)
            ) {
                Icon(
                    painter = painterResource(DesignR.drawable.ic_image),
                    contentDescription = null,
                    tint = colors.secondaryLabel,
                    modifier = Modifier.size(20.dp)
                )
                if (!small) {
                    Text(
                        text = stringResource(R.string.conversation_media_gone),
                        style = LpmTheme.typography.caption1,
                        color = colors.secondaryLabel
                    )
                }
            }

            ConversationMediaPicture.Loading, null -> {
                val pulse by rememberInfiniteTransition(label = "pulse").animateFloat(
                    initialValue = 0f,
                    targetValue = 0.06f,
                    animationSpec = infiniteRepeatable(tween(900), RepeatMode.Reverse),
                    label = "pulse"
                )
                Box(Modifier.fillMaxSize().background(colors.label.copy(alpha = pulse)))
            }
        }
    }
}
