import Lenis from 'lenis';
import 'lenis/dist/lenis.css';
import { isStaticMode } from './env.js';
import { clamp } from './math.js';
import { updatePins } from './pins.js';

let lenis = null;
let rafId = 0;
let scrollY = 0;
let velocity = 0;
let pageProgress = 0;

const tickListeners = new Set();
const scrollListeners = new Set();

export function onTick(fn) {
  tickListeners.add(fn);
  return () => tickListeners.delete(fn);
}

export function onScrollChange(fn) {
  scrollListeners.add(fn);
  return () => scrollListeners.delete(fn);
}

export function getScrollState() {
  return {
    scroll: scrollY,
    velocity,
    progress: pageProgress,
  };
}

export function stopScroll() {
  if (lenis) {
    lenis.stop();
  } else {
    document.documentElement.style.overflow = 'hidden';
  }
}

export function startScroll() {
  if (lenis) {
    lenis.start();
  } else {
    document.documentElement.style.overflow = '';
  }
}

export function scrollToTarget(target, immediate = false) {
  const el = typeof target === 'string' ? document.querySelector(target) : target;
  if (!el) return;

  if (lenis && !immediate) {
    lenis.scrollTo(el, { offset: 0, duration: 1.4 });
  } else {
    el.scrollIntoView({ behavior: 'auto' });
  }
}

export function scrollToTop() {
  if (lenis) {
    lenis.scrollTo(0, { duration: 1.4 });
  } else {
    window.scrollTo({ top: 0, behavior: 'auto' });
  }
}

function updateProgressBar() {
  const bar = document.getElementById('scroll-progress');
  if (bar) {
    bar.style.transform = `scaleX(${pageProgress})`;
  }
}

function syncNativeScroll() {
  scrollY = window.scrollY || window.pageYOffset || 0;
  const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
  pageProgress = clamp(scrollY / maxScroll, 0, 1);
  velocity = 0;
  updatePins(scrollY);
  updateProgressBar();
}

export function initScroll() {
  const progressBar = document.getElementById('scroll-progress');

  const handleAnchorClick = (e) => {
    const link = e.target.closest('a[href^="#"]');
    if (!link) return;
    const href = link.getAttribute('href');
    if (!href || href === '#') return;
    const target = document.querySelector(href);
    if (!target) return;
    e.preventDefault();
    scrollToTarget(target);
  };
  document.addEventListener('click', handleAnchorClick);

  const setupMode = () => {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
    if (lenis) {
      lenis.destroy();
      lenis = null;
    }

    if (!isStaticMode()) {
      lenis = new Lenis({
        lerp: 0.12,
        smoothWheel: true,
        syncTouch: false,
        wheelMultiplier: 1,
      });

      lenis.on('scroll', (instance) => {
        scrollY = instance.scroll;
        velocity = instance.velocity;
        pageProgress = clamp(instance.progress, 0, 1);
        updatePins(scrollY);
        if (progressBar) {
          progressBar.style.transform = `scaleX(${pageProgress})`;
        }
        for (const fn of scrollListeners) {
          fn(getScrollState());
        }
      });

      const raf = (time) => {
        lenis.raf(time);
        for (const fn of tickListeners) {
          fn(time, getScrollState());
        }
        rafId = requestAnimationFrame(raf);
      };
      rafId = requestAnimationFrame(raf);
    } else {
      syncNativeScroll();
      const onNativeScroll = () => {
        syncNativeScroll();
        for (const fn of scrollListeners) {
          fn(getScrollState());
        }
      };
      window.addEventListener('scroll', onNativeScroll, { passive: true });
      const raf = (time) => {
        for (const fn of tickListeners) {
          fn(time, getScrollState());
        }
        rafId = requestAnimationFrame(raf);
      };
      rafId = requestAnimationFrame(raf);
    }
  };

  setupMode();
  return { refreshMode: setupMode };
}
