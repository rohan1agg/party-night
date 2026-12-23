// Click the install command to copy it. Without this script the command is still there to select by hand.
for (const box of document.querySelectorAll('.cmd:not(.soon)')) {
  const code = box.querySelector('code'), button = document.createElement('button');
  let timer;
  button.type = 'button'; button.textContent = 'Copy';
  button.setAttribute('aria-live', 'polite');
  box.classList.add('copyable'); box.append(button);
  box.addEventListener('click', async () => {
    let said = 'Copied ✓';
    try { await navigator.clipboard.writeText(code.textContent); } catch (e) {   // not allowed: select it instead
      getSelection().selectAllChildren(code); said = 'Press ⌘C';
    }
    button.textContent = said;
    clearTimeout(timer); timer = setTimeout(() => { button.textContent = 'Copy'; }, 2000);
  });
}
