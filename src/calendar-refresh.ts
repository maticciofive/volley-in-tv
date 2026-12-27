const FEED_REFRESH_INTERVAL = 15 * 60 * 1000;

export function scheduleCalendarRefresh(refresh: () => void, target: Document = document): () => void {
  const refreshWhenVisible = () => {
    if (target.visibilityState === 'visible') refresh();
  };
  const interval = setInterval(refreshWhenVisible, FEED_REFRESH_INTERVAL);
  target.addEventListener('visibilitychange', refreshWhenVisible);
  return () => {
    clearInterval(interval);
    target.removeEventListener('visibilitychange', refreshWhenVisible);
  };
}
