/**
 * Runs `refresh` every `interval` ms, but only while the page is visible.
 * If a run was skipped in the background, it is made up for as soon as the
 * page becomes visible again.
 */
function startStatusRefresh(refresh, interval, page = document) {
  let skipped = false;

  setInterval(function () {
    if (page.hidden) {
      skipped = true;
      return;
    }
    refresh();
  }, interval);

  page.addEventListener("visibilitychange", function () {
    if (!page.hidden && skipped) {
      skipped = false;
      refresh();
    }
  });
}

module.exports = { startStatusRefresh };
