// The one HTTP client every voice is asked through, and reading what a
// provider says when it refuses.
use std::sync::OnceLock;
use std::time::Duration;

// One client for every request, so a reading asked for a few sentences at a
// time reuses its connection rather than shaking hands again for each.
pub(crate) fn client() -> Result<&'static reqwest::blocking::Client, String> {
    static CLIENT: OnceLock<reqwest::blocking::Client> = OnceLock::new();
    if let Some(client) = CLIENT.get() {
        return Ok(client);
    }
    let built = reqwest::blocking::Client::builder()
        .timeout(Duration::from_secs(180))
        .user_agent("lpm")
        .build()
        .map_err(|e| e.to_string())?;
    Ok(CLIENT.get_or_init(|| built))
}

/// The message in an OpenAI or Google error body, else its start.
pub(crate) fn summarize_error(body: &str) -> String {
    serde_json::from_str::<serde_json::Value>(body)
        .ok()
        .and_then(|v| {
            let error = v.get("error")?;
            error
                .get("message")
                .and_then(|m| m.as_str())
                .or_else(|| error.as_str())
                .map(str::to_string)
        })
        .unwrap_or_else(|| body.chars().take(200).collect())
}

/// POST `body` as JSON and return the answer's bytes, or the provider's own
/// words when it refuses.
pub(crate) fn post(
    url: &str,
    headers: &[(&str, &str)],
    body: &serde_json::Value,
    who: &str,
) -> Result<Vec<u8>, String> {
    send(json_post(url, body)?, headers, who)
}

/// `post` for an answer that may take longer than the client's own timeout.
pub(crate) fn post_waiting(
    url: &str,
    headers: &[(&str, &str)],
    body: &serde_json::Value,
    who: &str,
    wait: Duration,
) -> Result<Vec<u8>, String> {
    send(json_post(url, body)?.timeout(wait), headers, who)
}

pub(crate) fn get(url: &str, headers: &[(&str, &str)], who: &str) -> Result<Vec<u8>, String> {
    send(client()?.get(url), headers, who)
}

/// GET `url` and hand back the status and body, whatever they are. An error is
/// no answer within `wait`.
pub(crate) fn ask(
    url: &str,
    headers: &[(&str, &str)],
    wait: Duration,
) -> Result<(u16, String), String> {
    let mut req = client()?.get(url).timeout(wait);
    for (name, value) in headers {
        req = req.header(*name, *value);
    }
    let resp = req.send().map_err(|e| e.to_string())?;
    let status = resp.status().as_u16();
    Ok((status, resp.text().map_err(|e| e.to_string())?))
}

// Serialized by hand: reqwest is built without its `json` feature.
fn json_post(
    url: &str,
    body: &serde_json::Value,
) -> Result<reqwest::blocking::RequestBuilder, String> {
    Ok(client()?
        .post(url)
        .header("content-type", "application/json")
        .body(serde_json::to_string(body).map_err(|e| e.to_string())?))
}

fn send(
    mut req: reqwest::blocking::RequestBuilder,
    headers: &[(&str, &str)],
    who: &str,
) -> Result<Vec<u8>, String> {
    for (name, value) in headers {
        req = req.header(*name, *value);
    }
    let resp = req
        .send()
        .map_err(|e| format!("{who} request failed: {e}"))?;
    let status = resp.status();
    let bytes = resp
        .bytes()
        .map_err(|e| format!("read {who}'s answer: {e}"))?;
    if !status.is_success() {
        let text = String::from_utf8_lossy(&bytes);
        return Err(format!(
            "{who} returned {}: {}",
            status.as_u16(),
            summarize_error(&text)
        ));
    }
    Ok(Vec::from(bytes))
}

pub(crate) fn json(bytes: &[u8], who: &str) -> Result<serde_json::Value, String> {
    serde_json::from_slice(bytes).map_err(|_| format!("{who} sent an answer lpm can't read"))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn errors_read_as_the_providers_message() {
        assert_eq!(
            summarize_error(r#"{"error":{"message":"Incorrect API key","type":"x"}}"#),
            "Incorrect API key"
        );
        assert_eq!(
            summarize_error(
                r#"{"error":{"code":403,"message":"API not enabled","status":"PERMISSION_DENIED"}}"#
            ),
            "API not enabled"
        );
        assert_eq!(summarize_error("Bad Gateway"), "Bad Gateway");
    }
}
