'use strict';
// macOS keeps a running count of each kind of input event. Reading the mouse counts tells us that a click or
// scroll happened, without a hook and without asking for any permission.
const ANY_SOURCE = 0; // kCGEventSourceStateCombinedSessionState
const EVENTS = [[1, 'click', 0], [3, 'click', 2], [25, 'click', 1], [22, 'wheel']]; // left, right, other button, scroll

function watcher(emit, count = systemCounter()) {
  let last = EVENTS.map(e => count(ANY_SOURCE, e[0]));
  return () => EVENTS.forEach(([type, ...what], i) => {
    const n = count(ANY_SOURCE, type);
    if (n !== last[i]) { last[i] = n; emit(...what); }
  });
}
function systemCounter() {
  return require('koffi').load('/System/Library/Frameworks/ApplicationServices.framework/ApplicationServices')
    .func('uint32_t CGEventSourceCounterForEventType(int32_t state, uint32_t type)');
}
module.exports = { watcher };
