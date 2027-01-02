// SPDX-License-Identifier: MIT
const button = document.getElementById('copy'); const at = document.getElementById('address');
button.addEventListener('click', async () => {
  const say = document.getElementById('say');
  try { await navigator.clipboard.writeText(at.textContent); say.textContent = button.dataset.done; } catch {
    getSelection().selectAllChildren(at); say.textContent = button.dataset.select;
  }
});
