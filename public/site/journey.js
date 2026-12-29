const $ = s => document.querySelector(s);
const all = s => [...document.querySelectorAll(s)];
const scenes = all('section');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
let current = -1, x = 0, y = 0;
function move(delta) {
  scenes[(current + delta + scenes.length) % scenes.length].scrollIntoView();
}
$('.controls button').onclick = () => move(-1);
$('.controls button:last-child').onclick = () => move(1);

function update() {
  let nearest = Infinity, index = 0;
  scenes.forEach((scene, i) => {
    const rect = scene.getBoundingClientRect();
    const distance = (rect.top + rect.height / 2 - innerHeight / 2) / rect.height;
    if (Math.abs(distance) < nearest) {
      nearest = Math.abs(distance);
      index = i;
    }
    scene.style.setProperty('--lift', (reduced.matches ? 0 : -distance * 60) + 'px');
    scene.style.setProperty('--fade', reduced.matches ? 1 : Math.min(1, Math.max(0, 1.35 - Math.abs(distance)*2)));
  });
  if (index === current) return;
  current = index;
  document.body.classList.toggle('daylight',index===0);
  all('nav a').forEach((a,i) => i === index ? a.setAttribute('aria-current','location') : a.removeAttribute('aria-current'));
  $('output').value = '0' + (index + 1);
  document.documentElement.style.setProperty('--progress', (index+1)*100/3 + '%');
  $('#scroll').href = '#' + scenes[(index+1)%3].id;
  $('#scroll').classList.toggle('back', index === 2);
  $('#scroll span').textContent = index === 2 ? 'Back to start' : 'Scroll to explore';
}
addEventListener('scroll', update, { passive:true });
addEventListener('resize', update);
reduced.addEventListener('change', update);
update();

// Little lights drift with the wind and gather around the pointer.
const canvas = $('canvas'), ctx = canvas.getContext('2d');
let frame, px = -500, py = -500;
const lights = Array.from({length:64}, () => [Math.random(),Math.random(),Math.random()*6]);
addEventListener('pointermove', e => {
  if (e.pointerType !== 'mouse' || reduced.matches) return;
  px = e.clientX; py = e.clientY;
});
document.addEventListener('pointerleave', () => { px = py = -500; });
function animate(t) {
  x += ((px < 0 ? 0 : (0.5-px/innerWidth)*16) - x)*.065;
  y += ((py < 0 ? 0 : (0.5-py/innerHeight)*12) - y)*.065;
  const art = scenes[current].querySelector('.art');
  art.style.setProperty('--x', x+'px');
  art.style.setProperty('--y', y+'px');
  if(current===0){
    $('.flight').style.translate = (x*3)+'px '+(y*3-scrollY*.25)+'px';
  }
  ctx.clearRect(0,0,canvas.width,canvas.height);
  ctx.fillStyle = current === 1 ? '#baffee' : '#ffe7ae';
  lights.forEach(([u,v,a],i) => {
    const orbit = i<10, phase = a+t*.001;
    const left = orbit ? px+Math.cos(phase)*(15+i*4) : u*innerWidth+18*Math.sin(phase);
    const top = orbit ? py+Math.sin(phase)*(15+i*4) : innerHeight*(1-(v+t*.000016)%1);
    ctx.globalAlpha = .45+.4*Math.sin(phase*2);
    ctx.beginPath(); ctx.arc(left,top,0.6+a*.18,0,Math.PI*2); ctx.fill();
  });
  frame = requestAnimationFrame(animate);
}
function reset() {
  cancelAnimationFrame(frame);
  canvas.width=innerWidth; canvas.height=innerHeight;
  if (!reduced.matches) frame=requestAnimationFrame(animate);
}
reset();
addEventListener('resize',reset);
reduced.addEventListener('change',reset);

all('[data-call]').forEach(b => b.onclick = () => $('#dial').showModal());
all('.close').forEach(b => b.onclick = () => b.closest('dialog').close());
const reader = $('#reader');
const [lang, list] = all('select');
const tabs = all('.chapters button');
let library, choices;
function show(part=0) {
  const story = choices[list.selectedIndex];
  $('#story-title').textContent = story.title;
  $('article').lang = story.lang;
  $('article').textContent = [story.text, story.perspective+'\n'+story.otherSide, story.later][part];
  tabs.forEach((tab,i) => tab.setAttribute('aria-pressed', String(part===i)));
  reader.scrollTop=0;
}
function filter() {
  choices = library.filter(s => s.lang === lang.value);
  list.replaceChildren(...choices.map(s => new Option(s.title)));
  show();
}
tabs.forEach((tab,i) => tab.onclick = () => show(i));
list.onchange = () => show();
lang.onchange = filter;
$('#next').onclick = () => {
  list.selectedIndex = (list.selectedIndex+1)%choices.length;
  show();
};
$('#read').onclick = async () => {
  reader.showModal();
  reader.classList.toggle('loading', !library);
  if (library) return;
  $('article').textContent='Opening the library…';
  $('.filters').hidden=true;
  try {
    const res = await fetch('/library.json');
    if (!res.ok) throw Error();
    library = await res.json();
    filter();
    $('.filters').hidden=false;
    reader.classList.remove("loading");
  } catch {
    library=null;
    $('article').textContent='Couldn’t load the stories. Close and reopen to retry.';
  }
};

