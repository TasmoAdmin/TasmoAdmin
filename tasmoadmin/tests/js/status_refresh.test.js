const test = require("node:test");
const assert = require("node:assert/strict");
const {
  startStatusRefresh,
} = require("../../resources/js/status_refresh.js");

function setup(t) {
  t.mock.timers.enable({ apis: ["setInterval"] });
  const page = new EventTarget();
  page.hidden = false;
  const refresh = t.mock.fn();
  startStatusRefresh(refresh, 1000, page);

  return {
    calls: () => refresh.mock.callCount(),
    tick: (ms) => t.mock.timers.tick(ms),
    setHidden(hidden) {
      page.hidden = hidden;
      page.dispatchEvent(new Event("visibilitychange"));
    },
  };
}

test("refreshes on every interval while the page is visible", (t) => {
  const { calls, tick } = setup(t);

  assert.equal(calls(), 0);
  tick(3000);
  assert.equal(calls(), 3);
});

test("does not refresh while the page is hidden", (t) => {
  const { calls, tick, setHidden } = setup(t);

  setHidden(true);
  tick(10000);
  assert.equal(calls(), 0);
});

test("refreshes once when the page is shown again, then resumes", (t) => {
  const { calls, tick, setHidden } = setup(t);

  setHidden(true);
  tick(10000);
  setHidden(false);
  assert.equal(calls(), 1);
  tick(1000);
  assert.equal(calls(), 2);
});

test("does not refresh early when no run was skipped", (t) => {
  const { calls, tick, setHidden } = setup(t);

  tick(500);
  setHidden(true);
  setHidden(false);
  assert.equal(calls(), 0);
  tick(500);
  assert.equal(calls(), 1);
});
