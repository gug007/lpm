//! What a chat's frames carry beside its entries, each whole whenever it changes.
use crate::agent_conversation_pins::Pin;
use crate::answervideo::AnswerVideo;
use crate::videomaking::chat::ChatVideo;
use serde_json::{json, Value};

#[derive(Default, Clone, PartialEq)]
pub(crate) struct Extras {
    /// The session's pinned messages; none in a subagent's conversation.
    pub(crate) pins: Option<Vec<Pin>>,
    /// The videos made of its answers; none where none can be made.
    pub(crate) videos: Option<Vec<AnswerVideo>>,
    /// The videos its own agent makes.
    pub(crate) agent_videos: Vec<ChatVideo>,
}

impl Extras {
    /// Has `frame` say what changed since a reader was sent `was`.
    pub(crate) fn say_changes(&self, was: &Self, frame: &mut Value) {
        if self.pins != was.pins {
            frame["pins"] = json!(self.pins);
        }
        if self.videos != was.videos {
            frame["videos"] = json!(self.videos);
        }
        if self.agent_videos != was.agent_videos {
            frame["agentVideos"] = json!(self.agent_videos);
        }
    }
}
