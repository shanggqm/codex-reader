const one = selector => document.querySelector(selector);
const all = selector => [...document.querySelectorAll(selector)];
const proofs = all('.proof img');
const samples = all('.sample img');
const source = [proofs[0].src, proofs[1].src, samples[1].src, '3.png', '4.png'];
const viewer = one('dialog');
const viewport = one('.viewer-body');
const viewButtons = all('.viewer-head button').slice(0, 3);
const narrow = matchMedia('(max-width:800px)');
let isDark = false;
let currentSide = 1;
let darkPreview = false;

function select(buttons, choice) {
  buttons.forEach((button, i) => button.setAttribute('aria-pressed', i === choice));
}
function chooseSide(i) {
  currentSide = i;
  one('.spread').dataset.view = i;
  const buttons = all('[data-side]');
  buttons.forEach(button => button.disabled = !narrow.matches);
  select(buttons, i);
  one('.caption button').dataset.image = narrow.matches ? i : 1;
}
all('[data-side]').forEach((button,i) => button.onclick = () => chooseSide(i));
narrow.addEventListener('change', () => chooseSide(currentSide));
chooseSide(1);
all('.modes button').forEach((button, i) => button.onclick = () => {
  isDark = i === 1;
  select(all('.modes button'), i);
  one('.themes').classList.toggle('dark', isDark);
  samples.forEach((img, j) => img.src = source[j + 1 + 2*i]);
});

function displayImage(i) {
  select(viewButtons,i);
  const el = one('.viewer-body img');
  el.src = source[i + (darkPreview && i ? 2 : 0)];
  el.classList.toggle('native',i === 0);
  el.alt = viewButtons[i].textContent + ' · 离线优先的同步设计';
}
all('[data-image]').forEach(btn => btn.onclick = () => {
  darkPreview = isDark && !!btn.closest('article');
  viewButtons[0].hidden = darkPreview;
  displayImage(Number(btn.dataset.image));
  one('.viewer-body img').classList.remove('enlarged');
  viewer.showModal();
  viewport.scrollTo(0,0);
});
viewButtons.forEach((button, i) => button.onclick = () => displayImage(i));
one('.viewer-head button:last-child').onclick = () => viewer.close();
one('.viewer-body img').onclick = e => {
  const img = e.target;
  const x = e.offsetX / img.width;
  const y = e.offsetY / img.height;
  const rect = viewport.getBoundingClientRect();
  img.classList.toggle('enlarged');
  viewport.scrollTo(img.width*x - (e.clientX - rect.x), img.height*y - (e.clientY - rect.y));
};
viewer.onclick = e => {if(e.target === viewer) viewer.close()};

const installCommand = one('.steps code').textContent;
const prompts = ['', 
  '请先检查这台 Mac 的 Node.js 版本和 npm，确认 Node.js ≥ 20 且 npm 可用后执行 ' + installCommand + '，成功后提醒我保存工作、手动按 ⌘Q 完全退出 Codex，再到系统终端运行 cmr 2，不要自动退出当前会话。',
  '请检查这台 Mac 是否有 Node.js 20+ 和 npm，满足条件就执行 ' + installCommand + '，安装成功后暂停，等我保存工作、手动按 ⌘Q 完全退出 Codex 并回复「已退出」后，再运行 cmr 2 启动阅读模式，用 cmr status 检查状态。'
];
all('.tabs button').forEach((button, i) => button.onclick = () => {
  select(all('.tabs button'),i);
  one('.steps').hidden = i !== 0;
  one('.prompt').hidden = i === 0;
  one('.prompt p').textContent = i === 1 ? '复制到 Codex 运行。安装完成后，最后两步由你手动操作。' : '复制到 Skydive 运行。它会等你手动退出 Codex，再继续启动。';
  one('blockquote').textContent = prompts[i];
  one('.prompt button').dataset.copy = prompts[i];
});
let timer;
all('[data-copy]').forEach(btn => {
  if(btn.closest('article')) btn.setAttribute('aria-label', '复制命令 ' + btn.dataset.copy);
  btn.addEventListener('click', async () => {
    const text = btn.dataset.copy || btn.previousElementSibling.textContent;
    try {
      await navigator.clipboard.writeText(text);
      one('output').textContent = '已复制' + (text.length < 15 ? ' ' + text : '');
      clearTimeout(timer);
      timer = setTimeout(() => one('output').textContent = '', 1700);
    } catch {window.prompt('请手动复制', text)}
  });
});
