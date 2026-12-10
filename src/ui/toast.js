const toastEl = document.getElementById('toast');
let toastT;
export function toast(s) {
  toastEl.textContent = s;
  toastEl.classList.add('on');
  clearTimeout(toastT);
  toastT = setTimeout(() => toastEl.classList.remove('on'), 2200);
}
