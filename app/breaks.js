'use strict';
// Counts the minutes someone has been at the computer. Five minutes without touching it count as a break and start over.
const AWAY = 5 * 60;
module.exports = () => {
  let worked = 0;
  return {
    reset() { worked = 0; },
    /* Call regularly with the minutes since the last call, the seconds without input, and how often to remind (0: never). */
    tick(minutes, idle, every) {
      worked = idle >= AWAY ? 0 : worked + minutes;
      if (!every || worked < every) return false;
      worked = 0; return true;
    },
  };
};
