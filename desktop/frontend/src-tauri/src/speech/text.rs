// Long text split into pieces a voice takes in one request: on paragraphs,
// then sentences, then hard cuts, so a seam lands where a speaker would pause.
// Pieces are measured in bytes, the unit Google's limits use and the stricter
// of the two for OpenAI's.

pub(crate) fn chunk(text: &str, max_bytes: usize) -> Vec<String> {
    let mut out: Vec<String> = Vec::new();
    let mut current = String::new();
    for para in text.split("\n\n") {
        for piece in split_sentences(para) {
            let piece = piece.trim();
            if piece.is_empty() {
                continue;
            }
            if !current.is_empty() && current.len() + 1 + piece.len() > max_bytes {
                out.push(std::mem::take(&mut current));
            }
            if piece.len() > max_bytes {
                out.extend(hard_split(piece, max_bytes));
                continue;
            }
            if !current.is_empty() {
                current.push(' ');
            }
            current.push_str(piece);
        }
    }
    if !current.trim().is_empty() {
        out.push(current);
    }
    out
}

fn split_sentences(text: &str) -> Vec<String> {
    let mut out = Vec::new();
    let mut current = String::new();
    for ch in text.chars() {
        current.push(ch);
        if matches!(ch, '.' | '!' | '?' | '\n' | '。' | '！' | '？') && current.trim().len() > 1
        {
            out.push(std::mem::take(&mut current));
        }
    }
    if !current.trim().is_empty() {
        out.push(current);
    }
    out
}

fn hard_split(text: &str, max_bytes: usize) -> Vec<String> {
    let mut out = Vec::new();
    let mut current = String::new();
    for ch in text.chars() {
        if current.len() + ch.len_utf8() > max_bytes {
            out.push(std::mem::take(&mut current));
        }
        current.push(ch);
    }
    if !current.is_empty() {
        out.push(current);
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn chunks_stay_under_the_cap() {
        let text = "Sentence one. ".repeat(2000);
        for c in chunk(&text, 4000) {
            assert!(c.len() <= 4000, "chunk too long");
        }
    }

    #[test]
    fn short_text_is_one_chunk() {
        assert_eq!(chunk("Two sentences. Right here.", 4000).len(), 1);
    }

    #[test]
    fn a_single_oversized_sentence_is_hard_split() {
        let text = "x".repeat(4000 * 2 + 10);
        let chunks = chunk(&text, 4000);
        assert!(chunks.len() >= 3);
        assert!(chunks.iter().all(|c| c.len() <= 4000));
    }

    #[test]
    fn multibyte_text_is_cut_on_characters_within_the_byte_cap() {
        let text = "日本語の文章".repeat(500);
        let chunks = chunk(&text, 1000);
        assert!(chunks.iter().all(|c| c.len() <= 1000));
        assert_eq!(chunks.concat(), text);
    }
}
