// What the restart an update ends in would do to the work on this computer, so
// the Update button can say whether now is a good time before anyone presses it.
// Agents in terminals the host runs carry on (termkeep.rs). Work in a terminal
// lpm runs itself stops, and so does a background action, which runs inside lpm.
use crate::rt::AppHandle;
use serde::Serialize;

#[derive(Serialize, Clone, Debug, Default, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Impact {
    /// Agents mid-turn, working or waiting for an answer, that carry on.
    pub keeps: usize,
    /// Projects where the restart would stop agents mid-turn, or programs
    /// that aren't agents, in terminals lpm runs itself.
    pub stops: Vec<Stop>,
    /// Background actions running, which end with lpm.
    pub waits: Vec<Wait>,
    /// New terminals start in the host, so whatever stops is in older ones.
    pub hosting: bool,
}

#[derive(Serialize, Clone, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Stop {
    pub project: String,
    pub name: String,
    pub agents: usize,
    pub terminals: usize,
}

#[derive(Serialize, Clone, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Wait {
    pub project: String,
    pub name: String,
    /// The action's name in the project's config; windows show its label.
    pub action: String,
}

pub fn impact(app: &AppHandle) -> Impact {
    let (places, kept) = crate::updatebusy::look(app, true);
    let mut impact = Impact {
        keeps: kept.len(),
        hosting: crate::termkeep::hosting(),
        ..Impact::default()
    };
    for place in places {
        let name = crate::config::project_display_name(&place.project);
        impact
            .waits
            .extend(place.actions.into_iter().map(|action| Wait {
                project: place.project.clone(),
                name: name.clone(),
                action,
            }));
        if place.agents + place.terminals > 0 {
            impact.stops.push(Stop {
                project: place.project,
                name,
                agents: place.agents,
                terminals: place.terminals,
            });
        }
    }
    impact
}

#[tauri::command(async)]
pub fn update_impact(app: AppHandle) -> Impact {
    impact(&app)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn stop(agents: usize, terminals: usize) -> Stop {
        Stop {
            project: "api".into(),
            name: "api".into(),
            agents,
            terminals,
        }
    }

    #[test]
    fn reads_as_camel_case() {
        let impact = Impact {
            keeps: 2,
            stops: vec![stop(1, 0)],
            waits: vec![Wait {
                project: "web".into(),
                name: "web".into(),
                action: "test".into(),
            }],
            hosting: true,
        };
        let json = serde_json::to_value(&impact).unwrap();
        assert_eq!(json["keeps"], 2);
        assert_eq!(json["stops"][0]["terminals"], 0);
        assert_eq!(json["waits"][0]["action"], "test");
        assert_eq!(json["hosting"], true);
    }
}
