import { startFluid } from './fluid.js';

const root = document.documentElement;
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const all = (selector, from = document) => [...from.querySelectorAll(selector)];
const clamp = (value, low, high) => Math.min(high, Math.max(low, value));

/* Theme: light unless the visitor has chosen dark. */
const setFluid = startFluid(document.getElementById('fluid'), still);
const toggle = document.getElementById('theme');
const applyTheme = (theme, instant) => {
  root.dataset.theme = theme;
  toggle.setAttribute('aria-pressed', String(theme === 'dark'));
  document.querySelector('meta[name=theme-color]').content = theme === 'dark' ? '#08080a' : '#f5f5f7';
  setFluid(theme === 'dark', instant);
};
applyTheme(root.dataset.theme || 'light', true);
toggle.addEventListener('click', () => {
  const next = root.dataset.theme === 'dark' ? 'light' : 'dark';
  try { localStorage.setItem('theme', next); } catch { /* private mode */ }
  applyTheme(next);
});

/* Menu: the glass marker slides to the section in view. */
const links = all('.links a');
const lens = document.querySelector('.lens');
const dock = document.querySelector('.dock');
const sections = all('main > section');
const owner = { how: 'platform', impact: 'platform', film: 'projects' };
let current = '';
let small = false;
const moveLens = () => {
  const link = links.find((item) => item.hash === `#${current}`);
  links.forEach((item) => (item === link ? item.setAttribute('aria-current', 'true') : item.removeAttribute('aria-current')));
  lens.style.opacity = link ? 1 : 0;
  dock.style.setProperty('--full', `${Math.min(lens.parentElement.offsetWidth + 10, innerWidth - 16)}px`);
  dock.classList.toggle('small', small && Boolean(link));
  if (link) {
    dock.style.setProperty('--small', `${link.offsetWidth + 10}px`);
    dock.style.setProperty('--shift', `${-link.offsetLeft}px`);
    lens.style.width = `${link.offsetWidth}px`;
    lens.style.transform = `translateX(${link.offsetLeft}px)`;
  }
};
const watcher = new IntersectionObserver((entries) => {
  for (const entry of entries) {
    if (entry.isIntersecting) {
      current = owner[entry.target.id] || entry.target.id;
      moveLens();
    }
  }
}, { rootMargin: '-50% 0px -50% 0px' });
sections.forEach((section) => watcher.observe(section));
addEventListener('resize', moveLens);
document.fonts?.ready.then(moveLens);

/* On phones the menu shrinks while scrolling down and opens again while scrolling up. */
let last = scrollY;
let turn = scrollY;
let way = 0;
addEventListener('scroll', () => {
  // The bounce past either end of the page does not count as scrolling.
  const y = clamp(scrollY, 0, root.scrollHeight - innerHeight);
  if (y === last) return;
  if (Math.sign(y - last) !== way) {
    way = Math.sign(y - last);
    turn = last;
  }
  last = y;
  if (Math.abs(y - turn) > 24 && small !== way > 0) {
    small = way > 0;
    moveLens();
  }
}, { passive: true });
const openDock = () => {
  small = false;
  turn = last;
  moveLens();
};
dock.addEventListener('click', (event) => {
  if (!dock.classList.contains('small') || matchMedia('(min-width: 900px)').matches) return;
  const link = event.target.closest('a');
  if (!link || link.hasAttribute('aria-current')) event.preventDefault();
  openDock();
});
dock.addEventListener('focusin', (event) => {
  if (event.target.matches(':focus-visible')) openDock();
});

/* How it works: on wide screens the section is pinned and the picture follows the scroll.
   On phones it is ordinary content, and each picture plays once as it comes into view. */
const story = document.querySelector('.story');
const steps = all('.step', story);
const layers = all('.layer', story);
const wide = matchMedia('(min-width: 900px)');
const pinned = () => wide.matches && !still;
let step = 0;
const track = () => {
  if (!pinned()) return;
  const length = story.offsetHeight - innerHeight;
  const next = clamp(Math.round(((scrollY - story.offsetTop) / length) * (steps.length - 1)), 0, steps.length - 1);
  if (next === step) return;
  step = next;
  for (const group of [steps, layers]) {
    group.forEach((item, i) => {
      item.classList.toggle('on', i === step);
      item.classList.toggle('past', i < step);
    });
  }
};
const stepTop = (i) => story.offsetTop + ((story.offsetHeight - innerHeight) * i) / (steps.length - 1);
const seen = new IntersectionObserver((entries) => {
  for (const entry of entries) {
    if (!entry.isIntersecting) continue;
    entry.target.classList.add('on');
    seen.unobserve(entry.target);
  }
}, { threshold: 0.45 });
const arrange = () => {
  seen.disconnect();
  steps.forEach((item) => { item.querySelector('button').disabled = !pinned(); });
  if (pinned()) {
    step = -1;
    track();
  } else if (!still) layers.forEach((layer) => seen.observe(layer));
};
if (!still) {
  addEventListener('scroll', track, { passive: true });
  addEventListener('resize', track);
}
wide.addEventListener('change', arrange);
arrange();
steps.forEach((item, i) => {
  item.querySelector('button').addEventListener('click', () => {
    if (pinned()) scrollTo({ top: stepTop(i), behavior: 'smooth' });
  });
});

/* Arrow keys: up and down glide between sections. Any other input takes over at once. */
let flight = 0;
let bound = null;
const land = () => {
  cancelAnimationFrame(flight);
  flight = 0;
  bound = null;
};
const glide = (to) => {
  cancelAnimationFrame(flight);
  bound = to;
  if (still) {
    scrollTo({ top: to, behavior: 'instant' });
    return land();
  }
  const from = scrollY;
  const time = clamp(420 + Math.abs(to - from) * 0.35, 450, 850);
  const begin = performance.now();
  const move = (now) => {
    const t = clamp((now - begin) / time, 0, 1);
    scrollTo({ top: from + (to - from) * (1 - (1 - t) ** 3.2), behavior: 'instant' });
    if (t < 1) flight = requestAnimationFrame(move);
    else land();
  };
  flight = requestAnimationFrame(move);
};
const places = () => {
  const list = [];
  const end = root.scrollHeight - innerHeight;
  for (const section of sections) {
    if (section === story && pinned()) {
      steps.forEach((_, i) => list.push(stepTop(i)));
      continue;
    }
    list.push(section.offsetTop);
    // A section taller than the window gets extra stops, so nothing is skipped.
    const spare = section.offsetHeight - innerHeight;
    for (let y = innerHeight * 0.8; spare > 40 && y < spare + innerHeight * 0.8; y += innerHeight * 0.8) {
      list.push(section.offsetTop + Math.min(y, spare));
    }
  }
  return list.map((y) => Math.round(Math.min(y, end)));
};
addEventListener('keydown', (event) => {
  if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
  if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
  if (document.querySelector('dialog[open]') || event.target.closest?.('input, textarea, select')) return;
  event.preventDefault();
  if (event.repeat && flight) return;
  const from = bound ?? scrollY;
  const list = places();
  const to = event.key === 'ArrowDown' ? list.find((y) => y > from + 6) : list.findLast((y) => y < from - 6);
  if (to !== undefined) glide(to);
});
for (const type of ['touchstart', 'pointerdown']) addEventListener(type, land, { passive: true });

/* Settling: scrolling is always one to one with the hand. When a gesture reaches the next
   section, or ends between two, the page eases the rest of the way into place. What is left
   of a trackpad's momentum is let go, and any new gesture takes over at once. */
if (!still && matchMedia('(pointer: fine)').matches) {
  const spots = () => {
    const list = [];
    for (const section of sections) {
      if (section === story && pinned()) steps.forEach((_, i) => list.push([stepTop(i), stepTop(i)]));
      // A section taller than the window can be read freely between its two ends.
      else list.push([section.offsetTop, section.offsetTop + Math.max(0, section.offsetHeight - innerHeight)]);
    }
    const end = root.scrollHeight - innerHeight;
    return list.map((spot) => spot.map((y) => Math.round(Math.min(y, end))));
  };
  const hand = { time: 0, way: 0, limit: null, caught: 0, sizes: [], timer: 0 };

  const ahead = (list, way, from) => (way > 0
    ? list.find(([start]) => start > from + 2)?.[0]
    : list.findLast(([, end]) => end < from - 2)?.[1]);

  const settle = () => {
    if (flight || document.querySelector('dialog[open]')) return;
    const y = scrollY;
    const list = spots();
    if (list.some(([start, end]) => y >= start - 2 && y <= end + 2)) return;
    const before = list.findLast(([, end]) => end < y)?.[1] ?? 0;
    const after = list.find(([start]) => start > y)?.[0] ?? before;
    const share = (y - before) / Math.max(1, after - before);
    // Carry on the way the hand was going, unless it barely moved.
    const forward = hand.way > 0 ? share > 0.07 : hand.way < 0 ? share > 0.93 : share > 0.5;
    glide(forward ? after : before);
  };

  addEventListener('wheel', (event) => {
    if (event.ctrlKey || Math.abs(event.deltaX) > Math.abs(event.deltaY) || document.querySelector('dialog[open]')) return;
    const now = performance.now();
    const size = Math.abs(event.deltaY) * (event.deltaMode === 1 ? 18 : 1);
    const way = Math.sign(event.deltaY);
    const pause = now - hand.time > 110;
    hand.sizes = pause ? [] : hand.sizes.filter(([time]) => now - time < 260);
    const older = hand.sizes[0]?.[1] ?? 0;
    const low = Math.min(...hand.sizes.map(([, value]) => value));
    const pushing = hand.sizes.length > 5 && now - hand.caught > 480 && size > 9 && size >= older * 0.92;
    // A new gesture: a pause, a change of direction, a clear rise in speed, or a hand still pushing.
    const fresh = pause || way !== hand.way || size > low * 1.6 + 8 || pushing;
    hand.time = now;
    hand.sizes.push([now, size]);

    let from = scrollY;
    if (hand.caught) {
      if (!fresh || now - hand.caught < 90) {
        event.preventDefault();
        return;
      }
      // Mid-glide, count from where the page was already heading.
      if (bound !== null && way === hand.way) from = bound;
      land();
      hand.caught = 0;
      hand.limit = null;
      hand.sizes = [[now, size]];
    }
    if (pause || way !== hand.way || hand.limit === null) {
      if (flight) land();
      hand.way = way;
      hand.limit = ahead(spots(), way, from) ?? (way > 0 ? Infinity : -Infinity);
    }
    const next = scrollY + event.deltaY;
    if (way > 0 ? next >= hand.limit - 60 : next <= hand.limit + 60) {
      event.preventDefault();
      hand.caught = now;
      if (Math.abs(hand.limit - scrollY) > 1) glide(hand.limit);
      return;
    }
    clearTimeout(hand.timer);
    hand.timer = setTimeout(settle, 130);
  }, { passive: false });

  // Dragging the scrollbar, or paging with the space bar, settles too.
  addEventListener('scrollend', () => {
    if (performance.now() - hand.time > 400) {
      hand.way = 0;
      settle();
    }
  });
}

/* Detail sheets */
for (const opener of all('[data-open]')) {
  const sheet = document.getElementById(opener.dataset.open);
  opener.addEventListener('click', () => sheet.showModal());
}
for (const sheet of all('dialog')) {
  sheet.addEventListener('click', (event) => {
    if (event.target === sheet || event.target.closest('.close')) sheet.close();
  });
}

/* Projects: one panel open at a time, by click, tap or the left and right keys. */
const panels = all('.panel');
const openPanel = (index) => {
  panels.forEach((panel, i) => {
    panel.classList.toggle('on', i === index);
    panel.querySelector('h3 button').setAttribute('aria-expanded', String(i === index));
  });
};
panels.forEach((panel, i) => {
  panel.querySelector('h3 button').addEventListener('click', () => openPanel(i));
});
document.querySelector('.gallery').addEventListener('keydown', (event) => {
  const way = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
  if (!way) return;
  event.preventDefault();
  const to = (panels.findIndex((panel) => panel.classList.contains('on')) + way + panels.length) % panels.length;
  openPanel(to);
  panels[to].querySelector('h3 button').focus({ preventScroll: true });
});

/* Skills: tools near the pointer grow, and the line below says where each was used. */
const shelf = document.querySelector('.shelf');
const tools = all('button', shelf);
const tip = document.querySelector('.tip');
const resting = tip.innerHTML;
const tell = (tool) => {
  if (!tool) {
    tip.innerHTML = resting;
    return;
  }
  const name = document.createElement('b');
  name.textContent = `${tool.dataset.name}:`;
  tip.replaceChildren(name, ` used at ${tool.dataset.where}.`.replace('at my thesis', 'for my thesis').replace('at every', 'in every').replace('and my thesis', 'and for my thesis'));
};
for (const tool of tools) {
  tool.addEventListener('pointerenter', () => tell(tool));
  tool.addEventListener('focus', () => tell(tool));
  tool.addEventListener('blur', () => tell(null));
  tool.addEventListener('click', () => tell(tool));
}
shelf.addEventListener('pointerleave', () => {
  tell(null);
  for (const tool of tools) tool.style.removeProperty('--s');
});
if (!still && matchMedia('(pointer: fine)').matches) {
  let centers = [];
  shelf.addEventListener('pointerenter', () => {
    centers = tools.map((tool) => tool.getBoundingClientRect()).map((box) => box.left + box.width / 2);
  });
  shelf.addEventListener('pointermove', (event) => {
    tools.forEach((tool, i) => {
      const near = Math.max(0, 1 - Math.abs(event.clientX - centers[i]) / 105);
      tool.style.setProperty('--s', (1 + 0.5 * near * near * (3 - 2 * near)).toFixed(3));
    });
  });
}

/* The video loads YouTube only when played. */
const video = document.querySelector('[data-video]');
video.addEventListener('click', (event) => {
  if (event.metaKey || event.ctrlKey || event.shiftKey) return;
  event.preventDefault();
  const frame = document.createElement('iframe');
  frame.src = `https://www.youtube-nocookie.com/embed/${video.dataset.video}?autoplay=1`;
  frame.title = 'How Bishal from Nepal found a remote developer job in the US, by Turing';
  frame.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
  frame.allowFullscreen = true;
  frame.referrerPolicy = 'strict-origin-when-cross-origin';
  video.replaceWith(frame);
});
