package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.pager.HorizontalPager
import androidx.compose.foundation.pager.rememberPagerState
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.data.conversation.ConversationImage
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.GlassCapsuleButton
import cx.lpm.mobile.core.designsystem.component.GlassIconButton
import cx.lpm.mobile.core.designsystem.component.LpmTopBar
import cx.lpm.mobile.core.designsystem.component.ModalSheet
import cx.lpm.mobile.core.designsystem.component.rememberModalSheetState
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.feature.terminal.R

/**
 * The [count] images [attached] to a prompt at full size on black, one at a time from
 * [first] on, to swipe through, pinch closer and share.
 */
@Composable
internal fun ConversationImageViewer(
    attached: PromptImages,
    count: Int,
    first: Int,
    onDismiss: () -> Unit,
    modifier: Modifier = Modifier
) {
    val sheet = rememberModalSheetState()
    val context = LocalContext.current
    val image = { index: Int -> attached.actions.image(attached.item, index) }
    // All but those that couldn't be read.
    val shown = (0 until count).filter { it == first || image(it) !is ConversationImage.Failed }
    val pager = rememberPagerState(initialPage = shown.indexOf(first)) { shown.size }
    val types = remember { mutableStateMapOf<Int, String>() }
    ModalSheet(
        onDismissRequest = onDismiss,
        modifier = modifier,
        state = sheet,
        contentInsets = WindowInsets(0)
    ) {
        Box(
            Modifier
                .fillMaxSize()
                .background(Color.Black)
                .clipToBounds()
        ) {
            HorizontalPager(state = pager, key = { shown.getOrElse(it) { -1 } }) { page ->
                val index = shown.getOrNull(page) ?: return@HorizontalPager
                ConversationImagePage(
                    state = image(index),
                    label = stringResource(R.string.conversation_image, index + 1),
                    onLoad = { attached.actions.onLoadImage(attached.item, index) },
                    onType = { types[index] = it },
                    modifier = Modifier.clipToBounds()
                )
            }
            val page = pager.currentPage.coerceIn(shown.indices)
            LpmTheme(darkTheme = true) {
                LpmTopBar(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(top = 16.dp),
                    windowInsets = WindowInsets(0),
                    leading = {
                        val bytes = (image(shown[page]) as? ConversationImage.Loaded)?.data
                        val type = types[shown[page]]
                        if (bytes != null && type != null) {
                            GlassIconButton(
                                icon = painterResource(DesignR.drawable.ic_ios_share),
                                contentDescription = stringResource(R.string.conversation_share),
                                onClick = { context.shareConversationImage(bytes, type) }
                            )
                        }
                    },
                    trailing = {
                        GlassCapsuleButton(
                            text = stringResource(R.string.conversation_done),
                            onClick = { sheet.dismiss(onDismiss) },
                            textStyle = LpmTheme.typography.headline
                        )
                    }
                ) {
                    if (shown.size > 1) {
                        Text(
                            text = stringResource(R.string.find_count, page + 1, shown.size),
                            style = LpmTheme.typography.headline,
                            color = Color.White,
                            maxLines = 1
                        )
                    } else {
                        Spacer(Modifier)
                    }
                }
            }
        }
    }
}
