// Shared emojis, stickers and GIFs, and the reactions on a post.
use super::*;
use base64::{engine::general_purpose::STANDARD_NO_PAD, Engine};

const MAX_ITEMS: usize = 400;
const MAX_REACTIONS: usize = 20;
const MAX_SIDE: u32 = 1024;

fn valid_key(key: &str) -> bool {
    !key.is_empty()
        && key.len() <= 28
        && key
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || "-_".contains(c))
}
// Width and height from the file header, so a tiny file cannot unpack into a huge picture.
fn dimensions(b: &[u8]) -> Option<(u32, u32)> {
    let le = |at: usize, n: usize| -> Option<u32> {
        let part = b.get(at..at + n)?;
        Some(part.iter().rev().fold(0, |v, x| v << 8 | u32::from(*x)))
    };
    if b.starts_with(b"GIF8") {
        return Some((le(6, 2)?, le(8, 2)?));
    }
    if b.starts_with(b"\x89PNG\r\n\x1a\n") {
        let be = |at: usize| Some(u32::from_be_bytes(b.get(at..at + 4)?.try_into().ok()?));
        return Some((be(16)?, be(20)?));
    }
    if !b.starts_with(b"RIFF") || b.get(8..12)? != b"WEBP" {
        return None;
    }
    match b.get(12..16)? {
        b"VP8X" => Some((le(24, 3)? + 1, le(27, 3)? + 1)),
        b"VP8L" => {
            let v = le(21, 4)?;
            Some(((v & 0x3fff) + 1, (v >> 14 & 0x3fff) + 1))
        }
        b"VP8 " => Some((le(26, 2)? & 0x3fff, le(28, 2)? & 0x3fff)),
        _ => None,
    }
}
// A JPEG has its size after a chain of parts of any length.
fn jpeg(b: &[u8]) -> Option<(u32, u32)> {
    let word = |at: usize| Some(u32::from(*b.get(at)?) << 8 | u32::from(*b.get(at + 1)?));
    let mut at = 2;
    loop {
        if *b.get(at)? != 0xff {
            return None;
        }
        match *b.get(at + 1)? {
            0xff => at += 1,
            0xc4 | 0xc8 | 0xcc => at += 2 + word(at + 2)?.max(2) as usize,
            0xc0..=0xcf => return Some((word(at + 7)?, word(at + 5)?)),
            0xd8..=0xda => return None,
            _ => at += 2 + word(at + 2)?.max(2) as usize,
        }
    }
}
// Whether a picture address holds a picture of at most this many pixels on each side.
pub(super) fn fits(src: &str, side: u32) -> bool {
    let data = src.split_once(";base64,").map_or("", |(_, d)| d);
    let data = data.trim_end_matches('=');
    let size = match start(data) {
        Some(b) if b.starts_with(b"\xff\xd8") => {
            STANDARD_NO_PAD.decode(data).ok().and_then(|b| jpeg(&b))
        }
        Some(b) => dimensions(&b),
        None => None,
    };
    size.is_some_and(|(w, h)| (1..=side).contains(&w) && (1..=side).contains(&h))
}
fn start(data: &str) -> Option<Vec<u8>> {
    STANDARD_NO_PAD
        .decode(data.get(..data.len().min(64) / 4 * 4)?)
        .ok()
}
fn picture(src: &str) -> bool {
    let Some((kind, data)) = src.split_once(";base64,") else {
        return false;
    };
    let clean = data.trim_end_matches('=');
    social::image(src)
        && clean
            .bytes()
            .all(|c| c.is_ascii_alphanumeric() || c == b'+' || c == b'/')
        && match start(clean).as_deref().and_then(dimensions) {
            Some((w, h)) => (1..=MAX_SIDE).contains(&w) && (1..=MAX_SIDE).contains(&h),
            // The dimensions of a JPEG are not at a fixed place. Clients do not show those.
            None => kind == "data:image/jpeg",
        }
}

// Exactly one emoji: a flag, a keycap, or symbols joined into one picture.
fn emoji(text: &str) -> bool {
    const VARIANT: char = '\u{fe0f}';
    let c: Vec<char> = text.chars().take(17).collect();
    if c.is_empty() || c.len() > 16 {
        return false;
    }
    let region = |c: &char| ('\u{1f1e6}'..='\u{1f1ff}').contains(c);
    if region(&c[0]) {
        return c.len() == 2 && region(&c[1]);
    }
    if c[0].is_ascii_digit() || c[0] == '#' || c[0] == '*' {
        return c[1..] == [VARIANT, '\u{20e3}'];
    }
    let base = |c: char| {
        matches!(c as u32,
            0xa9 | 0xae | 0x203c | 0x2049 | 0x2122 | 0x2139 | 0x2194..=0x21aa | 0x2300..=0x23ff
            | 0x24c2 | 0x25aa..=0x25fe | 0x2600..=0x27bf | 0x2934 | 0x2935 | 0x2b05..=0x2b55
            | 0x3030 | 0x303d | 0x3297 | 0x3299 | 0x1f004..=0x1f1e5 | 0x1f200..=0x1faff)
    };
    let tone = |c: char| ('\u{1f3fb}'..='\u{1f3ff}').contains(&c);
    let tag = |c: char| ('\u{e0020}'..='\u{e007e}').contains(&c);
    let mut i = 0;
    loop {
        if !c.get(i).is_some_and(|c| base(*c)) {
            return false;
        }
        i += 1;
        if c.get(i).is_some_and(|c| tone(*c) || *c == VARIANT) {
            i += 1;
        }
        if i == 1 && c.get(i).is_some_and(|c| tag(*c)) {
            while c.get(i).is_some_and(|c| tag(*c)) {
                i += 1;
            }
            return c[i..] == ['\u{e007f}'];
        }
        match c.get(i) {
            None => return true,
            Some('\u{200d}') => i += 1,
            _ => return false,
        }
    }
}

// What was added, changed or (as null) removed.
pub(super) fn changes(old: &V, new: &V) -> V {
    let mut out = serde_json::Map::new();
    for key in old.as_object().into_iter().flatten().map(|(k, _)| k) {
        if new.get(key).is_none() {
            out.insert(key.clone(), V::Null);
        }
    }
    for (key, item) in new.as_object().into_iter().flatten() {
        if old.get(key) != Some(item) {
            out.insert(key.clone(), item.clone());
        }
    }
    V::Object(out)
}

// Turn a reaction on or off. False when it is not allowed.
pub(super) fn react(assets: &V, change: &mut V, value: &str, uid: &str) -> bool {
    if !change["reactions"].is_object() {
        change["reactions"] = json!({});
    }
    let Some(all) = change["reactions"].as_object_mut() else {
        return false;
    };
    all.retain(|_, who| {
        who.as_object()
            .is_some_and(|w| w.values().any(|v| *v == true))
    });
    if let Some(who) = all.get_mut(value).and_then(V::as_object_mut) {
        // Always possible, even after the emoji was deleted.
        if who.get(uid).is_some_and(|v| *v == true) {
            who.remove(uid);
            if !who.values().any(|v| *v == true) {
                all.remove(value);
            }
            return true;
        }
    }
    let own = value
        .strip_prefix(':')
        .and_then(|v| v.strip_suffix(':'))
        .is_some_and(|key| assets[key]["kind"] == "emoji");
    if !(own || emoji(value)) || (!all.contains_key(value) && all.len() >= MAX_REACTIONS) {
        return false;
    }
    all.entry(value).or_insert_with(|| json!({}))[uid] = json!(true);
    true
}

impl Room {
    // Apply an upload, rename or removal to the next state. Returns the activity entry, if any.
    pub(super) fn artwork(&self, uid: &str, m: &V, next: &mut V) -> Result<Option<V>, &str> {
        let (key, val) = (field(m, "key"), field(m, "value"));
        let rank = self.rank_of(uid);
        if rank < admin::rank("Member") {
            return Err("Your role cannot change shared emojis");
        }
        let name = &self.members[uid].user["name"];
        let assets = next["assets"]
            .as_object_mut()
            .ok_or("Shared emojis are unavailable")?;
        if field(m, "type") == "asset" {
            if !valid_key(key) || !matches!(field(m, "kind"), "emoji" | "sticker" | "gif") {
                return Err("That emoji name is not valid");
            }
            if !picture(val) {
                return Err("That picture cannot be shared");
            }
            if assets.contains_key(key) {
                return Err("That emoji name is already used");
            }
            if assets.len() >= MAX_ITEMS {
                return Err("This server has the maximum number of emojis");
            }
            assets.insert(
                key.into(),
                json!({"kind":m["kind"],"src":val,"by":uid,"name":name,"time":admin::now()}),
            );
            return Ok(None);
        }
        let item = assets.get(key).ok_or("That emoji no longer exists")?;
        let mine = item["by"] == uid;
        if !mine && rank < admin::rank("Moderator") {
            return Err("You can only change emojis you added");
        }
        let owner = field(item, "name").to_owned();
        if field(m, "type") == "assetDelete" {
            assets.remove(key);
            return Ok((!mine).then(|| self.audited(uid, "emoji.delete", "emoji", key, &owner)));
        }
        if !valid_key(val) {
            return Err("That emoji name is not valid");
        }
        if assets.contains_key(val) {
            return Err("That emoji name is already used");
        }
        if let Some(item) = assets.remove(key) {
            assets.insert(val.into(), item);
        }
        // Reactions keep their picture.
        let (old, new) = (format!(":{key}:"), format!(":{val}:"));
        for change in next["changes"].as_object_mut().into_iter().flatten() {
            if let Some(all) = change.1.get_mut("reactions").and_then(V::as_object_mut) {
                if let Some(who) = all.remove(&old) {
                    all.insert(new.clone(), who);
                }
            }
        }
        Ok((!mine).then(|| self.audited(uid, "emoji.rename", "emoji", key, val)))
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn accepts_single_emojis_only() {
        for good in [
            "👍",
            "❤️",
            "❤",
            "🇩🇰",
            "1️⃣",
            "#️⃣",
            "👩🏽‍💻",
            "👨‍👩‍👧‍👦",
            "🏳️‍🌈",
            "🏴󠁧󠁢󠁷󠁬󠁳󠁿",
            "👍🏿",
            "©️",
            "🫡",
            "❤️‍🔥",
            "🧑🏻‍❤️‍💋‍🧑🏿",
            "⚡",
            "↩️",
            "⭐",
            "🀄",
        ] {
            assert!(emoji(good), "{good}");
        }
        for bad in [
            "",
            "a",
            "1",
            "👍👍",
            "👍a",
            "🇩",
            "🇩🇰🇩🇰",
            "‍",
            "👍‍",
            "\u{fe0f}",
            "<b>",
            ":x:",
            "👍 ",
            "👍\n",
            "🏴󠁧󠁢",
        ] {
            assert!(!emoji(bad), "{bad:?}");
        }
        assert!(!emoji(&vec!["👩"; 9].join("\u{200d}")));
    }
    #[test]
    fn bounds_reactions() {
        let mut change = json!({});
        let assets = json!({"cat":{"kind":"emoji"},"big":{"kind":"sticker"}});
        assert!(react(&assets, &mut change, ":cat:", "a"));
        assert!(!react(&assets, &mut change, ":big:", "a"));
        assert!(!react(&assets, &mut change, ":dog:", "a"));
        for n in 0..19 {
            let v = char::from_u32(0x1f600 + n).unwrap().to_string();
            assert!(react(&assets, &mut change, &v, "a"));
        }
        assert!(!react(&assets, &mut change, "🔥", "a"));
        assert!(react(&assets, &mut change, "😀", "b"));
        // Removing works without the emoji, and makes room.
        assert!(react(&json!({}), &mut change, ":cat:", "a"));
        assert!(change["reactions"].get(":cat:").is_none());
        assert!(react(&assets, &mut change, "🔥", "a"));
    }
}
