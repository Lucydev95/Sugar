// Polls in text channels. The post holds the question, this file holds the votes.
use super::*;
const LIMIT: usize = 300;
const MINE: usize = 30;

// The text of these posts only describes their content, so it cannot be edited.
pub(super) fn fixed(post: &V) -> bool {
    post["poll"].is_object() || post["voice"].is_object()
}
fn closed(p: &V) -> bool {
    p["closed"] == true || p["ends"].as_u64().is_some_and(|t| t <= admin::now())
}
impl Room {
    pub(super) fn poll(&mut self, uid: &str, m: &V) {
        let result = match field(m, "op") {
            op @ ("create" | "vote" | "close") => {
                self.extra.slow_down(uid).and_then(|()| match op {
                    "create" => self.create_poll(uid, m),
                    "vote" => self.vote(uid, m),
                    _ => self.close_poll(uid, m),
                })
            }
            "get" => {
                let key = admin::post_key(m);
                let mut polls = json!({});
                polls[&key] = self.poll_state(&key, uid).unwrap_or(V::Null);
                self.tell(
                    uid,
                    json!({"type":"polls","now":admin::now(),"polls":polls}),
                );
                Ok(())
            }
            _ => Ok(()),
        };
        if let Err(e) = result {
            self.refuse(uid, &e.to_string());
        }
    }
    fn create_poll(&mut self, uid: &str, m: &V) -> Result<()> {
        let question = field(m, "question");
        let options: Vec<&str> = m["options"]
            .as_array()
            .into_iter()
            .flatten()
            .map(|o| o.as_str().unwrap_or("").trim())
            .collect();
        ensure!(extra::plain(question, 200), "Write a question first");
        ensure!(
            (2..=10).contains(&options.len()) && options.iter().all(|o| extra::plain(o, 80)),
            "A poll needs 2 to 10 answers of up to 80 characters"
        );
        ensure!(
            (1..options.len()).all(|i| !options[..i].contains(&options[i])),
            "Two answers are the same"
        );
        let seconds = m["seconds"].as_u64().unwrap_or(0);
        ensure!(
            seconds == 0 || (60..=2_592_000).contains(&seconds),
            "A poll can stay open for up to 30 days"
        );
        let channel = field(m, "channel");
        ensure!(
            admin::can_send(&self.meta, self.rank_of(uid), channel),
            "Your role can't post in this channel"
        );
        let key = format!("{uid}/{}", field(m, "id"));
        ensure!(
            self.extra.data["polls"].get(&key).is_none() && !self.taken(uid, field(m, "id")),
            "That poll already exists"
        );
        let (many, hidden) = (m["many"] == true, m["anonymous"] == true);
        let created = admin::now();
        let ends = (seconds > 0).then_some(created + seconds * 1000);
        let mut next = self.extra.data.clone();
        if let Some(polls) = next["polls"].as_object_mut() {
            let own = format!("{uid}/");
            let running = |k: &str, p: &V| k.starts_with(&own) && !closed(p);
            ensure!(
                polls.iter().filter(|(k, p)| running(k, p)).count() < MINE,
                "Close one of your running polls first"
            );
            while polls.len() >= LIMIT {
                // Only finished polls make room, so nobody can push out one that is running.
                let oldest = polls
                    .iter()
                    .filter(|(_, p)| closed(p))
                    .min_by_key(|(_, p)| p["created"].as_u64());
                let Some(oldest) = oldest.map(|(k, _)| k.clone()) else {
                    anyhow::bail!("This server has the maximum number of running polls");
                };
                polls.remove(&oldest);
            }
            polls.insert(key.clone(), json!({"channel":channel,"options":options.len(),"many":many,"anonymous":hidden,"created":created,"ends":ends,"closed":false,"votes":{}}));
        }
        self.save_extra(next)?;
        let mut text = format!("Poll: {question}");
        for (i, o) in options.iter().enumerate() {
            text += &format!("\n{}. {o}", i + 1);
        }
        let content = json!({"poll":{"question":question,"options":options,"many":many,"anonymous":hidden,"ends":ends}});
        let chat = json!({"channel":channel,"id":m["id"],"text":text,"reply":m["reply"]});
        if self.post_with(uid, chat, content) {
            self.tell_poll(&key);
            return Ok(());
        }
        self.extra_deleted(&key);
        anyhow::bail!("The poll could not be posted")
    }
    fn vote(&mut self, uid: &str, m: &V) -> Result<()> {
        let key = admin::post_key(m);
        let rank = self.rank_of(uid);
        let p = &self.extra.data["polls"][&key];
        if !admin::can_view(&self.meta, rank, field(p, "channel")) {
            return Ok(());
        }
        ensure!(rank > 0, "Your role can't vote");
        ensure!(!closed(p), "That poll is closed");
        let count = p["options"].as_u64().unwrap_or(0);
        let choices: Vec<u64> = m["choices"]
            .as_array()
            .into_iter()
            .flatten()
            .map(|c| c.as_u64().unwrap_or(u64::MAX))
            .collect();
        ensure!(
            choices.len() <= if p["many"] == true { 10 } else { 1 }
                && choices.iter().all(|c| *c < count)
                && (1..choices.len()).all(|i| !choices[..i].contains(&choices[i])),
            "That answer does not exist"
        );
        let mut next = self.extra.data.clone();
        let Some(votes) = next["polls"][&key]["votes"].as_object_mut() else {
            return Ok(());
        };
        if choices.is_empty() {
            votes.remove(uid);
        } else {
            ensure!(
                votes.len() < 2000 || votes.contains_key(uid),
                "This poll has too many votes"
            );
            votes.insert(uid.into(), json!(choices));
        }
        self.save_extra(next)?;
        self.tell_poll(&key);
        Ok(())
    }
    fn close_poll(&mut self, uid: &str, m: &V) -> Result<()> {
        let key = admin::post_key(m);
        let rank = self.rank_of(uid);
        let p = &self.extra.data["polls"][&key];
        let channel = field(p, "channel").to_owned();
        if !admin::can_view(&self.meta, rank, &channel) || closed(p) {
            return Ok(());
        }
        let author = field(m, "from");
        ensure!(
            author == uid || rank >= 2,
            "Only the author and moderators can close a poll"
        );
        let mut next = self.extra.data.clone();
        next["polls"][&key]["closed"] = json!(true);
        self.save_extra(next)?;
        self.tell_poll(&key);
        if author != uid {
            let log = self.audited(uid, "poll.close", author, "", &channel);
            self.apply(admin::Next::new(None, Some(log)))?;
            self.send_admin(uid);
        }
        Ok(())
    }
    // What one member may know. Nobody ever receives the names behind an anonymous poll.
    fn poll_state(&self, key: &str, uid: &str) -> Option<V> {
        let p = self.extra.data["polls"].get(key)?;
        if !admin::can_view(&self.meta, self.rank_of(uid), field(p, "channel")) {
            return None;
        }
        let votes = p["votes"].as_object()?;
        let count = p["options"].as_u64()?;
        let picked = |i: u64| {
            votes.iter().filter(move |(_, v)| {
                v.as_array()
                    .is_some_and(|v| v.iter().any(|n| n.as_u64() == Some(i)))
            })
        };
        let counts: Vec<usize> = (0..count).map(|i| picked(i).count()).collect();
        let mut state = json!({"counts":counts,"voters":votes.len(),"mine":votes.get(uid),"closed":closed(p),"ends":p["ends"]});
        if p["anonymous"] != true {
            state["who"] = (0..count)
                .map(|i| -> V {
                    picked(i)
                        .map(|(id, _)| json!({"id":id,"name":self.name_of(id)}))
                        .collect()
                })
                .collect();
        }
        Some(state)
    }
    fn tell_poll(&self, key: &str) {
        self.tell_polls(&[key.to_owned()]);
    }
    // One message for all of them. Hundreds can end at once, more than a member's queue holds.
    fn tell_polls(&self, keys: &[String]) {
        for uid in self.members.keys() {
            let polls: serde_json::Map<String, V> = keys
                .iter()
                .filter_map(|key| Some((key.clone(), self.poll_state(key, uid)?)))
                .collect();
            if !polls.is_empty() {
                self.tell(
                    uid,
                    json!({"type":"polls","now":admin::now(),"polls":polls}),
                );
            }
        }
    }
    pub(super) fn sync_polls(&self, uid: &str) {
        let mut polls = serde_json::Map::new();
        for post in self.open_posts(self.rank_of(uid)) {
            if post["poll"].is_object() {
                let key = admin::post_key(post);
                if let Some(state) = self.poll_state(&key, uid) {
                    polls.insert(key, state);
                }
            }
        }
        self.tell(
            uid,
            json!({"type":"polls","all":true,"now":admin::now(),"polls":polls}),
        );
    }
    pub(super) fn poll_tick(&mut self) {
        let polls = self.extra.data["polls"].as_object();
        let over: Vec<String> = polls
            .into_iter()
            .flatten()
            .filter(|(_, p)| p["closed"] != true && closed(p))
            .map(|(k, _)| k.clone())
            .collect();
        if over.is_empty() {
            return;
        }
        let mut next = self.extra.data.clone();
        for key in &over {
            next["polls"][key]["closed"] = json!(true);
        }
        if self.save_extra(next.clone()).is_err() {
            self.extra.data = next;
        }
        self.tell_polls(&over);
    }
}
