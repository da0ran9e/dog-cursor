'use strict';
// The system arrow stays visible, so the dog stands to its left and faces it.
let dog = null;
window.bridge.on((what, a, b) => {
  if (what === 'config') {
    if (!dog) dog = DogCursor.start({ external: true, offset: [-12, 12], side: 1, sound: a.sound });
    if (!dog) return;
    dog.setCoat(a.coat); dog.setBark(a.bark); dog.setScale(a.size); dog.setSound(a.sound);
    if (dog.ball !== a.ball) { dog.ball = a.ball; dog.setToys(a.ball && 'ball'); }
  } else if (dog && ['point', 'moveTo', 'click', 'wheel', 'remind', 'pause', 'resume'].includes(what)) dog[what](a, b);
});
