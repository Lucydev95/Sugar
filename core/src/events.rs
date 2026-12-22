// Scheduled events. Repeats follow the wall clock where the creator lives.
use super::*;
use anyhow::Context;
const MINUTE: i64 = 60_000;
const DAY: i64 = 1440 * MINUTE;

// The creator's clock: [from this moment, minutes ahead of UTC], oldest first.
type Shifts = Vec<(i64, i64)>;
fn shifts(v: &V) -> Option<Shifts> {
    let list: Shifts = v
        .as_array()?
        .iter()
        .map(|s| Some((s[0].as_i64()?, s[1].as_i64()?)))
        .collect::<Option<_>>()?;
    let sane = (1..=64).contains(&list.len())
        && list.windows(2).all(|w| w[0].0 < w[1].0)
        && list
            .iter()
            .all(|s| s.0.unsigned_abs() < 1 << 52 && s.1.unsigned_abs() <= 960);
    sane.then_some(list)
}
fn offset(list: &Shifts, at: i64) -> i64 {
    let past = list.iter().rev().find(|s| s.0 <= at);
    past.or(list.first()).map_or(0, |s| s.1 * MINUTE)
}
// The moment when the creator's clock shows this time.
fn moment(list: &Shifts, wall: i64) -> i64 {
    let before = offset(list, wall - DAY);
    let after = offset(list, wall + DAY);
    for o in [before, after] {
        if offset(list, wall - o) == o {
            return wall - o;
        }
    }
    // The clock skips this time, so it is as late as it would have been.
    wall - before
}
fn number(e: &V, key: &str) -> i64 {
    e[key].as_i64().unwrap_or(0)
}
fn end(e: &V) -> i64 {
    // An event without a length counts as running for an hour.
    let minutes = Some(number(e, "minutes")).filter(|n| *n > 0).unwrap_or(60);
    number(e, "start") + minutes * MINUTE
}
fn step(e: &V) -> Option<i64> {
    match field(e, "repeat") {
        "daily" => Some(DAY),
        "weekly" => Some(7 * DAY),
        _ => None,
    }
}
// Moves a finished event to its next date. False means it is over for good.
fn roll(e: &mut V, now: i64) -> bool {
    let (Some(step), Some(list)) = (step(e), shifts(&e["shifts"])) else {
        return false;
    };
    let mut wall = number(e, "wall");
    while end(e) <= now {
        wall += step;
        e["wall"] = json!(wall);
        e["start"] = json!(moment(&list, wall));
    }
    // A "can't" is about one date. Going and maybe stay for the next one.
    if let Some(answers) = e["answers"].as_object_mut() {
        answers.retain(|_, a| a != "no");
    }
    true
}
impl Room {
    pub(super) fn schedule(&mut self, uid: &str, m: &V) {
        let ready = self.extra.slow_down(uid);
        if let Err(e) = ready.and_then(|()| self.change_event(uid, m)) {
            self.refuse(uid, &e.to_string());
        }
    }
    fn change_event(&mut self, uid: &str, m: &V) -> Result<()> {
        let rank = self.rank_of(uid);
        let key = field(m, "id");
        let op = field(m, "op");
        let mut next = self.extra.data.clone();
        let Some(list) = next["events"].as_array_mut() else {
            return Ok(());
        };
        let found = list.iter().position(|e| e["id"] == key);
        if op == "create" {
            ensure!(rank > 0, "Your role can't create events");
            ensure!(
                Uuid::parse_str(key).is_ok_and(|id| key == id.to_string()) && found.is_none(),
                "That event already exists"
            );
            ensure!(
                list.len() < 50,
                "This server has the maximum number of events"
            );
            ensure!(
                rank >= 2 || list.iter().filter(|e| e["from"] == uid).count() < 10,
                "You can plan up to 10 events at a time"
            );
            let mut e =
                json!({"id":key,"from":uid,"name":self.name_of(uid),"answers":{uid:"going"}});
            ensure!(m["start"].is_i64(), "Choose a date and time");
            self.fill_event(&mut e, m, uid, rank)?;
            list.push(e);
            self.save_extra(next)?;
            self.sync_events(None);
            return Ok(());
        }
        let e = found
            .map(|n| &mut list[n])
            .context("That event no longer exists")?;
        let (owner, title) = (field(e, "from").to_owned(), field(e, "title").to_owned());
        let mut action = "";
        if op == "answer" {
            let answers = e["answers"].as_object_mut().context("Damaged event")?;
            match field(m, "value") {
                v @ ("going" | "maybe" | "no") => {
                    ensure!(
                        answers.len() < 500 || answers.contains_key(uid),
                        "This event has too many answers"
                    );
                    answers.insert(uid.into(), json!(v));
                }
                _ => {
                    answers.remove(uid);
                }
            }
        } else {
            ensure!(
                rank >= 2 || (rank > 0 && owner == uid),
                "Only the creator and moderators can change this event"
            );
            match op {
                "edit" => {
                    let mut changed = e.clone();
                    self.fill_event(&mut changed, m, uid, rank)?;
                    *e = changed;
                    action = "event.edit";
                }
                "cancel" => {
                    list.retain(|e| e["id"] != key);
                    action = "event.cancel";
                }
                _ => return Ok(()),
            }
        }
        self.save_extra(next)?;
        self.sync_events(None);
        if !action.is_empty() && owner != uid {
            let log = self.audited(uid, action, &owner, "", &title);
            self.apply(admin::Next::new(None, Some(log)))?;
            self.send_admin(uid);
        }
        Ok(())
    }
    // Checks and stores the fields that a request names. The rest keeps its value.
    fn fill_event(&self, e: &mut V, m: &V, uid: &str, rank: u8) -> Result<()> {
        let fresh = e["title"].is_null();
        if fresh || m["title"].is_string() {
            let title = field(m, "title");
            ensure!(
                extra::plain(title, 80),
                "Give the event a name of up to 80 characters"
            );
            e["title"] = json!(title);
        }
        if fresh || m["text"].is_string() {
            let text = field(m, "text");
            ensure!(
                text.chars().count() <= 1000,
                "Descriptions can have up to 1000 characters"
            );
            e["text"] = json!(text);
        }
        if fresh || !m["repeat"].is_null() {
            let repeat = field(m, "repeat");
            ensure!(
                matches!(repeat, "none" | "daily" | "weekly"),
                "Choose how the event repeats"
            );
            e["repeat"] = json!(repeat);
        }
        if fresh || !m["minutes"].is_null() {
            let minutes = m["minutes"].as_i64().unwrap_or(0);
            ensure!(
                (0..=10_080).contains(&minutes),
                "Events can last up to 7 days"
            );
            e["minutes"] = json!(minutes);
        }
        ensure!(
            step(e).is_none_or(|s| number(e, "minutes") * MINUTE <= s),
            "An event has to end before it repeats"
        );
        // A missing voice field means unchanged, also when the member cannot see the channel.
        if let Some(voice) = m.get("voice") {
            let name = voice.as_str().unwrap_or("");
            ensure!(
                name.is_empty() || admin::can_join(&self.meta, rank, name),
                "That voice channel is not available"
            );
            e["voice"] = if name.is_empty() {
                V::Null
            } else {
                json!(name)
            };
        }
        let mine = e["from"] == uid;
        if fresh || (mine && !m["shifts"].is_null()) {
            let zone = field(m, "zone");
            ensure!(
                shifts(&m["shifts"]).is_some() && zone.len() <= 64 && zone.is_ascii(),
                "The time zone could not be read"
            );
            e["shifts"] = m["shifts"].clone();
            e["zone"] = json!(zone);
        }
        if fresh || m["start"].is_i64() {
            let start = number(m, "start");
            let now = admin::now() as i64;
            ensure!(start > now - MINUTE, "Choose a time in the future");
            ensure!(start < now + 731 * DAY, "Choose a date within two years");
            e["start"] = json!(start);
        }
        // Other people's changes keep the creator's clock.
        let list = shifts(&e["shifts"]).context("The time zone could not be read")?;
        if m["start"].is_i64() || !m["shifts"].is_null() {
            let start = number(e, "start");
            e["wall"] = json!(start + offset(&list, start));
        }
        Ok(())
    }
    pub(super) fn sync_events(&self, only: Option<&str>) {
        let mut cache: HashMap<u8, Arc<String>> = HashMap::new();
        for (uid, p) in &self.members {
            if only.is_some_and(|o| o != uid) {
                continue;
            }
            let rank = self.rank_of(uid);
            let line = cache
                .entry(rank)
                .or_insert_with(|| Arc::new(self.event_list(rank).to_string()));
            p.deliver(line.clone());
        }
    }
    fn event_list(&self, rank: u8) -> V {
        let all = self.extra.data["events"].as_array().into_iter().flatten();
        let events: V = all
            .map(|e| {
                let answers: V = e["answers"]
                    .as_object()
                    .into_iter()
                    .flatten()
                    .map(|(id, a)| json!({"id":id,"name":self.name_of(id),"answer":a}))
                    .collect();
                let name = self.name_of(field(e, "from"));
                let name = if name.is_empty() { field(e, "name") } else { &name };
                let mut out = json!({"id":e["id"],"from":e["from"],"name":name,"title":e["title"],"text":e["text"],"start":e["start"],"end":end(e),"minutes":e["minutes"],"repeat":e["repeat"],"answers":answers});
                if step(e).is_some() {
                    out["zone"] = e["zone"].clone();
                }
                // Outsiders do not learn that a locked channel is involved.
                if admin::can_join(&self.meta, rank, field(e, "voice")) {
                    out["voice"] = e["voice"].clone();
                }
                out
            })
            .collect();
        json!({"type":"events","now":admin::now(),"events":events})
    }
    pub(super) fn event_tick(&mut self) {
        let now = admin::now() as i64;
        let all = self.extra.data["events"].as_array();
        if !all.is_some_and(|l| l.iter().any(|e| end(e) <= now)) {
            return;
        }
        let mut next = self.extra.data.clone();
        if let Some(list) = next["events"].as_array_mut() {
            list.retain_mut(|e| end(e) > now || roll(e, now));
        }
        if self.save_extra(next.clone()).is_err() {
            self.extra.data = next;
        }
        self.sync_events(None);
    }
}
#[cfg(test)]
mod tests {
    use super::*;
    const HOUR: i64 = 60 * MINUTE;
    // Prague around the changes of 29 March and 25 October 2026, both at 01:00 UTC.
    const SPRING: i64 = 1_774_746_000_000;
    const AUTUMN: i64 = 1_792_890_000_000;
    fn prague() -> V {
        json!([[0, 60], [SPRING, 120], [AUTUMN, 60]])
    }
    fn event(start: i64, repeat: &str) -> V {
        let list = shifts(&prague()).unwrap();
        json!({"start":start,"wall":start+offset(&list,start),"minutes":60,"repeat":repeat,"shifts":prague(),"answers":{"a":"going","b":"no","c":"maybe"}})
    }
    #[test]
    fn weekly_keeps_the_local_hour() {
        // 20:00 in winter is 19:00 UTC, in summer 18:00 UTC.
        let day = SPRING - HOUR;
        let mut e = event(day - 3 * DAY + 19 * HOUR, "weekly");
        assert!(roll(
            &mut e,
            number(&event(day - 3 * DAY + 19 * HOUR, ""), "start") + HOUR
        ));
        assert_eq!(number(&e, "start"), day + 4 * DAY + 18 * HOUR);
        assert_eq!(e["answers"], json!({"a":"going","c":"maybe"}));
        // Long offline, past the autumn change.
        assert!(roll(&mut e, AUTUMN + 2 * DAY));
        assert_eq!(
            (number(&e, "start") - (AUTUMN - HOUR)).rem_euclid(DAY),
            19 * HOUR
        );
        assert!(end(&e) > AUTUMN + 2 * DAY && number(&e, "start") < AUTUMN + 9 * DAY);
    }
    #[test]
    fn daily_survives_the_skipped_hour() {
        // 02:30 does not exist on 29 March. It moves to 03:30 and then back to 02:30.
        let first = SPRING + 30 * MINUTE - DAY;
        let mut e = event(first, "daily");
        roll(&mut e, end(&event(first, "")));
        assert_eq!(number(&e, "start"), SPRING + 30 * MINUTE);
        let now = end(&e);
        roll(&mut e, now);
        assert_eq!(number(&e, "start"), SPRING + DAY - 30 * MINUTE);
    }
    #[test]
    fn once_ends_and_bad_clocks_are_refused() {
        assert!(!roll(&mut event(0, "none"), 2 * HOUR));
        for bad in [
            json!([]),
            json!([[0, 9999]]),
            json!([[0, i64::MIN]]),
            json!([[i64::MIN, 0]]),
            json!([[5, 0], [5, 60]]),
            json!([[0]]),
            json!("x"),
        ] {
            assert!(shifts(&bad).is_none());
        }
    }
}
