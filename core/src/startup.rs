// Reads or changes whether Windows starts the Microsoft Store version at
// sign-in. Only a program inside the Store package may ask for this.
use anyhow::Result;
use windows::{
    core::h,
    ApplicationModel::{StartupTask, StartupTaskState as State},
};
pub fn run() -> Result<()> {
    // The id is from the package manifest in store/.
    let task = StartupTask::GetAsync(h!("SugarStartup"))?.join()?;
    let state = match std::env::args().nth(2).as_deref() {
        Some("on") => task.RequestEnableAsync()?.join()?,
        Some("off") => {
            task.Disable()?;
            task.State()?
        }
        _ => task.State()?,
    };
    // Switched off in Task Manager, only the person can switch it on again.
    println!(
        "{}",
        serde_json::json!({
            "enabled": state == State::Enabled || state == State::EnabledByPolicy,
            "locked": state == State::DisabledByUser || state == State::DisabledByPolicy,
        })
    );
    Ok(())
}
