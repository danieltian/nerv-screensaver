const toastEl = document.getElementById('toast');
let toastT;
// the scene's name at the bottom centre when the arrow keys change the scene: its number in the scene list, then
// its name; a hard cut on and off
const sceneEl = document.getElementById('sceneToast');
let sceneT;
export function sceneToast(i, n, name) {
  const no = document.createElement('span'),
    nm = document.createElement('span');
  no.className = 'no';
  no.textContent = String(i).padStart(2, '0') + '/' + n;
  nm.className = 'nm';
  nm.textContent = name.toUpperCase();
  sceneEl.replaceChildren(no, nm);
  sceneEl.classList.add('on');
  clearTimeout(sceneT);
  sceneT = setTimeout(() => sceneEl.classList.remove('on'), 1800);
}
export function toast(s) {
  toastEl.textContent = s;
  toastEl.classList.add('on');
  clearTimeout(toastT);
  toastT = setTimeout(() => toastEl.classList.remove('on'), 2200);
}
