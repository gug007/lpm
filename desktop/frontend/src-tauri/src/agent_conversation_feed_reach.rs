//! What a feed's reader should have, and how far back that's read: to the entries it
//! still holds from before the list, and to the prompt of a turn that was gone back
//! over.
use super::{fill, fork, newest, running, Feed, FRAME_BUDGET};
use crate::agent_conversation::{Body, Item, Reader};
use crate::agent_conversation_kept::Kept;
use crate::agent_conversation_rewound as rewound;
use crate::agent_session_titles::AgentProvider;
use std::sync::Arc;

#[derive(Default)]
pub(super) struct Entries {
    /// The ones it holds from before the list; None when nothing that can change
    /// one was read.
    pub(super) older: Option<Vec<Item>>,
    pub(super) items: Vec<Item>,
    /// There are earlier ones.
    pub(super) more: bool,
}

impl Feed {
    /// Something was read that can change any entry.
    pub(super) fn changed(&mut self) {
        self.dirty = true;
        self.whole = true;
    }

    /// The reader has everything that was read.
    pub(super) fn settled(&mut self) {
        self.dirty = false;
        self.whole = false;
    }

    /// Whether the command that runs, if one does, is in the list rather than
    /// before it.
    pub(super) fn runs_in_list(&self) -> Option<bool> {
        let reader = self.reader.as_ref()?;
        if reader.transcript().provider != AgentProvider::Claude {
            return None;
        }
        let at = running(reader.items())?;
        let before = self.back.is_some()
            && reader.items()[at + 1..]
                .iter()
                .any(|item| Some(&item.id) == self.first.as_ref());
        Some(!before)
    }

    pub(super) fn entries(&mut self) -> Entries {
        let Some(reader) = &self.reader else {
            return Entries::default();
        };
        let read = reader.items();
        let place = |id: &Option<String>, items: &[Item]| {
            let id = id.as_ref()?;
            items.iter().position(|item| item.id == *id)
        };
        let whole = self.whole || self.back.is_none();
        // An entry that stays has no taken-back prompt over it, so what's before
        // the oldest one to look at needn't be gone through.
        let from = if self.regone {
            0
        } else {
            let back = self.back.as_ref().filter(|_| whole).cloned();
            let oldest = place(&back, read).or_else(|| place(&self.first, read));
            oldest.unwrap_or(0)
        };
        self.regone = false;
        // Only the session's own prompts are taken back.
        let session = self.session.as_ref().filter(|_| self.agent.is_none());
        let kept = rewound::kept(session, &read[from..]);
        let mut items: &[Item] = &kept;
        if let Some(until) = self.until {
            items = fork::before(items, until);
        }
        let list =
            place(&self.first, items).unwrap_or_else(|| newest(items, self.limit, FRAME_BUDGET));
        let start = place(&self.back, items)
            .filter(|back| whole && *back < list)
            .unwrap_or(list);
        self.first = items.get(list).map(|item| item.id.clone());
        let mut older = items[start..].to_vec();
        let transcript = reader.transcript();
        if transcript.provider == AgentProvider::Claude {
            if let Some(at) = running(&older) {
                let tail = crate::agent_command_tail::tail(&transcript.path, older[at].at);
                if let Body::Tool(call) = &mut older[at].body {
                    call.tail = tail;
                }
            }
        }
        fill(
            transcript,
            session,
            &mut self.subagents,
            &mut self.media,
            &mut older,
            &[],
        );
        if whole {
            self.subagents.keep(&older);
            self.media.keep(&older);
        }
        let items = older.split_off(list - start);
        Entries {
            older: whole.then_some(older),
            items,
            more: from + start > 0 || reader.partial(),
        }
    }

    /// Reads the whole conversation when what's read starts inside a turn that was
    /// gone back over: only that turn's prompt says what to leave out.
    pub(super) fn reach_rewound(&mut self) {
        let session = self.session.as_ref().filter(|_| self.agent.is_none());
        let Some(reader) = self.reader.as_ref().filter(|reader| reader.partial()) else {
            return;
        };
        if !rewound::may_start_inside(session, reader.items()) {
            return;
        }
        let Ok(whole) = Reader::open_whole(reader.transcript().clone()) else {
            return;
        };
        if rewound::starts_inside(session, whole.items(), reader.items()) {
            self.reader = Some(whole);
        }
    }

    /// The reader still holds entries from before its list: they're kept current
    /// from now on, and those that changed since go out with the next frame.
    pub(crate) fn keep(&mut self, kept: &Kept) {
        let oldest = self.back.as_ref().or(self.first.as_ref());
        if oldest != Some(&kept.before) || !self.reaches(kept) {
            return;
        }
        let back = self.back.replace(kept.from.clone());
        self.regone = true;
        self.changed();
        let older = self.entries().older.unwrap_or_default();
        let whole = older.first().is_some_and(|item| item.id == kept.from);
        let known = self.sent.as_mut().filter(|_| whole);
        match known {
            Some(sent) if older.len() >= sent.older.len() => {
                let mut held = kept.held(&older[..older.len() - sent.older.len()]);
                held.extend_from_slice(&sent.older);
                sent.older = Arc::new(held);
            }
            _ => self.back = back,
        }
    }

    /// Whether what's read holds the first entry of `kept`, reading further back
    /// for it when it has to.
    fn reaches(&mut self, kept: &Kept) -> bool {
        let Some(reader) = &self.reader else {
            return false;
        };
        let reaches = |reader: &Reader| reader.items().iter().any(|item| item.id == kept.from);
        if reaches(reader) {
            return true;
        }
        if !reader.partial() {
            return false;
        }
        let transcript = reader.transcript();
        let want = reader.items().len() + kept.marks.len();
        let further = Reader::open(transcript.clone(), want)
            .ok()
            .filter(reaches)
            .or_else(|| Reader::open_whole(transcript.clone()).ok().filter(reaches));
        let found = further.is_some();
        if found {
            self.reader = further;
        }
        found
    }
}
