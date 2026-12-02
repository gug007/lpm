package cx.lpm.mobile.feature.projects.about

import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.selection.SelectionContainer
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.LinkAnnotation
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.TextLinkStyles
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.component.GlassCapsuleButton
import cx.lpm.mobile.core.designsystem.component.ListDefaults
import cx.lpm.mobile.core.designsystem.component.ListHeaderStyle
import cx.lpm.mobile.core.designsystem.component.ListRow
import cx.lpm.mobile.core.designsystem.component.ListSection
import cx.lpm.mobile.core.designsystem.component.LpmTopBar
import cx.lpm.mobile.core.designsystem.component.ModalSheet
import cx.lpm.mobile.core.designsystem.component.markdownInline
import cx.lpm.mobile.core.designsystem.component.rememberModalSheetState
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.AboutLink
import cx.lpm.mobile.core.model.AboutLinks
import cx.lpm.mobile.core.model.Project
import cx.lpm.mobile.core.model.trimmingWhitespace
import cx.lpm.mobile.feature.projects.R
import kotlinx.coroutines.launch

/**
 * A project's About (iOS `ProjectAboutSheet`): read with its links, or edited. The
 * row's link icons open it to read; the menu's About… opens it to edit. [onSave] is
 * null when the Mac can't keep an About, which leaves Edit out.
 */
@Composable
fun ProjectAboutSheet(
    project: Project,
    editing: Boolean,
    onSave: ((String) -> Unit)?,
    onDismiss: () -> Unit,
    modifier: Modifier = Modifier
) {
    var isEditing by rememberSaveable { mutableStateOf(editing && onSave != null) }
    var draft by rememberSaveable { mutableStateOf(project.about) }
    val links = remember(project.about) { AboutLinks.linksIn(project.about) }
    // Read at half height like iOS; typing needs the whole screen above the keyboard.
    val sheet = rememberModalSheetState(medium = !editing)
    val scope = rememberCoroutineScope()
    ModalSheet(onDismissRequest = onDismiss, modifier = modifier, state = sheet) {
        LpmTopBar(
            title = if (isEditing) stringResource(R.string.about_title) else project.label,
            modifier = Modifier.padding(top = 16.dp),
            windowInsets = WindowInsets(0),
            leading = {
                GlassCapsuleButton(
                    text = stringResource(if (isEditing) R.string.cancel else R.string.about_done),
                    onClick = { sheet.dismiss(onDismiss) },
                    textStyle = LpmTheme.typography.body
                )
            },
            trailing = {
                when {
                    isEditing && onSave != null -> GlassCapsuleButton(
                        text = stringResource(R.string.save),
                        onClick = {
                            onSave(draft)
                            sheet.dismiss(onDismiss)
                        },
                        enabled = draft.trimmingWhitespace() != project.about,
                        textStyle = LpmTheme.typography.headline
                    )

                    onSave != null -> GlassCapsuleButton(
                        text = stringResource(R.string.about_edit),
                        onClick = {
                            draft = project.about
                            isEditing = true
                            scope.launch { sheet.expand() }
                        },
                        textStyle = LpmTheme.typography.body
                    )
                }
            }
        )
        Column(
            Modifier
                .fillMaxWidth()
                .imePadding()
                .verticalScroll(rememberScrollState())
                .padding(top = ListDefaults.ContentTopPadding)
        ) {
            if (isEditing) {
                ListSection(footer = stringResource(R.string.about_edit_footer)) {
                    AboutFieldRow(draft, { draft = it }, maxLines = 12, autoFocus = true)
                }
            } else {
                if (hasWords(project.about, links)) {
                    ListSection {
                        ListRow {
                            SelectionContainer(Modifier.weight(1f)) {
                                Text(
                                    text = linked(project.about, links),
                                    style = LpmTheme.typography.body,
                                    color = LpmTheme.colors.label
                                )
                            }
                        }
                    }
                }
                if (links.isNotEmpty()) {
                    ListSection(
                        header = stringResource(R.string.about_links),
                        headerStyle = ListHeaderStyle.Title
                    ) {
                        links.forEach { LinkRow(it) }
                    }
                }
            }
        }
    }
}

@Composable
private fun LinkRow(link: AboutLink) {
    val uri = LocalUriHandler.current
    ListRow(
        onClick = { runCatching { uri.openUri(link.url) } },
        leading = { LinkIconView(link, size = 18.dp) },
        trailing = {
            if (link.name != link.host) {
                Text(
                    text = link.host,
                    style = LpmTheme.typography.caption1,
                    color = LpmTheme.colors.secondaryLabel,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
            }
        }
    ) {
        Text(
            text = link.name,
            style = LpmTheme.typography.body,
            color = LpmTheme.colors.label,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
            modifier = Modifier.weight(1f)
        )
    }
}

/** Something besides the links themselves: words worth a section of their own. */
private fun hasWords(about: String, links: List<AboutLink>): Boolean {
    var rest = about
    for (link in links) rest = rest.replace(link.url, "")
    return rest.any { it.isLetterOrDigit() }
}

/** The About in Markdown, with each bare link tappable too. */
@Composable
private fun linked(about: String, links: List<AboutLink>): AnnotatedString {
    val tint = LpmTheme.colors.tint
    return remember(about, links, tint) {
        val link = SpanStyle(color = tint)
        val text =
            markdownInline(about, SpanStyle(fontFamily = FontFamily.Monospace, color = tint), link)
        val named = text.getLinkAnnotations(0, text.length)
        AnnotatedString.Builder(text).apply {
            for (l in links) {
                var at = text.text.indexOf(l.url)
                while (at >= 0) {
                    val end = at + l.url.length
                    if (named.none { it.start < end && at < it.end }) {
                        addLink(LinkAnnotation.Url(l.url, TextLinkStyles(link)), at, end)
                    }
                    at = text.text.indexOf(l.url, end)
                }
            }
        }.toAnnotatedString()
    }
}
