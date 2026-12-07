use std::future::Future;
use std::time::Duration;

use tokio::time::{Instant, MissedTickBehavior};

const OWNERSHIP_CHECK_INTERVAL: Duration = Duration::from_millis(25);

/// Run a dictation stage only while its session retains ownership.
///
/// Ownership is checked before the work is first polled, periodically while it
/// is pending, and once more before a completed result is released.
pub(crate) async fn run_while_session_owned<Work, Check, CheckFuture, T>(
    work: Work,
    mut check_owned: Check,
) -> Option<T>
where
    Work: Future<Output = T>,
    Check: FnMut() -> CheckFuture,
    CheckFuture: Future<Output = bool>,
{
    if !check_owned().await {
        return None;
    }

    tokio::pin!(work);

    let first_check = Instant::now() + OWNERSHIP_CHECK_INTERVAL;
    let mut ownership_checks = tokio::time::interval_at(first_check, OWNERSHIP_CHECK_INTERVAL);
    ownership_checks.set_missed_tick_behavior(MissedTickBehavior::Skip);

    loop {
        tokio::select! {
            result = &mut work => {
                return check_owned().await.then_some(result);
            }
            _ = ownership_checks.tick() => {
                if !check_owned().await {
                    return None;
                }
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::pin::Pin;
    use std::sync::atomic::{AtomicBool, AtomicUsize, Ordering};
    use std::sync::Arc;
    use std::task::{Context, Poll};

    struct DropGuardFuture {
        dropped: Arc<AtomicBool>,
    }

    impl Future for DropGuardFuture {
        type Output = ();

        fn poll(self: Pin<&mut Self>, _cx: &mut Context<'_>) -> Poll<Self::Output> {
            Poll::Pending
        }
    }

    impl Drop for DropGuardFuture {
        fn drop(&mut self) {
            self.dropped.store(true, Ordering::SeqCst);
        }
    }

    #[tokio::test(start_paused = true)]
    async fn losing_ownership_drops_pending_work() {
        let dropped = Arc::new(AtomicBool::new(false));
        let checks = AtomicUsize::new(0);

        let result = run_while_session_owned(
            DropGuardFuture {
                dropped: Arc::clone(&dropped),
            },
            || {
                let check = checks.fetch_add(1, Ordering::SeqCst);
                async move { check == 0 }
            },
        )
        .await;

        assert_eq!(result, None);
        assert!(dropped.load(Ordering::SeqCst));
        assert_eq!(checks.load(Ordering::SeqCst), 2);
    }

    #[tokio::test(start_paused = true)]
    async fn current_owner_receives_successful_result() {
        let checks = AtomicUsize::new(0);

        let result = run_while_session_owned(async { "current result" }, || {
            checks.fetch_add(1, Ordering::SeqCst);
            async { true }
        })
        .await;

        assert_eq!(result, Some("current result"));
        assert_eq!(checks.load(Ordering::SeqCst), 2);
    }
}
