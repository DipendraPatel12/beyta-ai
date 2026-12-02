/**
 * Beyta AI Assistant — entry point.
 *
 * Mounts <beyta-ai-assistant> at the end of <body> with a Shadow DOM,
 * so theme / Elementor CSS cannot affect the widget (and vice versa).
 */
import { config, assetUrl } from './config.js';
import { store } from './store.js';
import { t } from './i18n/index.js';
import { createChat } from './chat.js';
import { renderMessage } from './renderer.js';
import { h, isPhone, prefersReducedMotion } from './utils/dom.js';
import { Launcher } from './components/launcher.js';
import { Header } from './components/header.js';
import { Composer } from './components/composer.js';
import { typingIndicator } from './components/bubble.js';
import { compareButtonState } from './components/property-card.js';
import { CompareTray } from './components/compare-tray.js';

const TAG = 'beyta-ai-assistant';
const FONT_URL = 'https://fonts.googleapis.com/css2?family=Exo+2:ital,wght@0,400;0,500;0,600;0,700;0,800;1,400&display=swap';

function loadFont() {
  if (!config.loadFont) return;
  if (document.querySelector('link[href*="family=Exo+2"]')) return; // theme already loads it
  document.head.append(h('link', { rel: 'stylesheet', href: FONT_URL }));
}

function stylesheet(path) {
  const link = h('link', { rel: 'stylesheet', href: `${assetUrl(path)}?v=${encodeURIComponent(config.version)}` });
  const loaded = new Promise((resolve) => {
    link.addEventListener('load', resolve, { once: true });
    link.addEventListener('error', resolve, { once: true });
  });
  return { link, loaded };
}

class BeytaAssistant extends HTMLElement {
  connectedCallback() {
    if (this.shadowRoot) return;
    this.style.visibility = 'hidden'; // avoid a flash of unstyled widget
    // Colors chosen in wp-admin (Settings → Beyta AI) override tokens.css
    for (const [name, value] of Object.entries(config.theme)) {
      if (/^--beyta-[a-z0-9-]+$/.test(name) && /^#[0-9a-f]{3,8}$/i.test(String(value))) this.style.setProperty(name, value);
    }
    const root = this.attachShadow({ mode: 'open' });

    const sheets = [stylesheet('css/tokens.css'), stylesheet('css/widget.css'), stylesheet('css/comparison.css')];
    root.append(...sheets.map((s) => s.link));
    Promise.all(sheets.map((s) => s.loaded)).then(() => {
      this.style.visibility = '';
    });

    this.build(root);
  }

  build(root) {
    const titleId = 'bai-title';
    this.messageNodes = new Map();
    this.chat = createChat({
      onBusyChange: () => {
        this.updateTyping();
        this.updateTray();
      },
      // Comparisons are read in the full view (not on phones — they're already full-screen)
      onCompareStart: () => store.setView('full'),
    });

    // Every chat action goes through this: guests get the login prompt instead.
    const allowed = () => {
      if (config.loggedIn) return true;
      this.showLogin();
      return false;
    };
    this.allowed = allowed;

    const ctx = {
      answer: (...args) => allowed() && this.chat.answer(...args),
      followUp: (...args) => this.chat.followUp(...args),
      suggest: (...args) => allowed() && this.chat.suggest(...args),
      retry: (...args) => allowed() && this.chat.retry(...args),
      loadMore: (...args) => (allowed() ? this.chat.loadMore(...args) : false),
      toggleCompare: (...args) => (allowed() ? this.chat.toggleCompare(...args) : false),
      isCompared: (id) => store.isCompared(id),
    };
    this.ctx = ctx;

    /* Launcher */
    this.launcher = Launcher({
      onOpen: () => this.open(),
      onDismissPill: () => store.dismissPill(),
    });

    /* Panel */
    this.log = h('div', {
      class: 'bai-log',
      role: 'log',
      'aria-live': 'polite',
      'aria-relevant': 'additions',
      'aria-label': t.logLabel,
      tabindex: '-1',
    });
    this.composer = Composer({
      onSend: (text) => (allowed() ? this.chat.send(text) : false),
      onBeforeInput: allowed,
    });
    this.typing = typingIndicator();
    this.typing.classList.add('bai-typing-row');
    this.header = Header({
      titleId,
      onClose: () => this.close(),
      onToggleView: () => store.setView(store.state.view === 'full' ? 'compact' : 'full'),
    });
    this.tray = CompareTray({
      onContinue: () => allowed() && this.chat.compare([...store.state.compare]),
      onSkip: () => store.clearCompare(),
    });
    this.loginGate = this.buildLoginGate();

    this.panel = h(
      'div',
      { class: 'bai-panel', role: 'dialog', 'aria-labelledby': titleId, 'aria-hidden': 'true' },
      this.header.el,
      this.log,
      this.tray.el,
      this.composer.el,
      this.loginGate,
    );
    this.panel.inert = true;
    this.panel.addEventListener('keydown', (e) => this.onKeydown(e));

    root.append(this.launcher.el, this.panel);

    /* Initial render from saved session */
    store.state.messages.forEach((m) => this.mount(m));
    this.afterRender();

    store.subscribe((event, state) => this.onStore(event, state));
    this.syncView();
    this.updateTray();
    this.syncOpen(false);

    // Crossing the phone breakpoint changes modal behaviour and the full view
    window.matchMedia('(max-width: 480px)').addEventListener('change', () => {
      this.syncView();
      this.syncOpen(false);
    });
  }

  /* ---------- Login gate (guests) ---------- */

  buildLoginGate() {
    // Close the chat as the user leaves for the login page, so it doesn't reopen there
    // (the open state is saved in sessionStorage and restored on the next page).
    const leave = () => {
      this.loginGate.hidden = true;
      store.setOpen(false);
    };
    const login = h('a', { class: 'bai-login__btn bai-login__btn--primary', href: config.loginUrl || '#', onClick: leave }, t.loginButton);
    const buttons = [login];
    if (config.registerUrl) buttons.push(h('a', { class: 'bai-login__btn', href: config.registerUrl, onClick: leave }, t.registerButton));
    const later = h('button', { type: 'button', class: 'bai-login__later', onClick: () => this.hideLogin() }, t.loginLater);

    const gate = h(
      'div',
      { class: 'bai-login', role: 'alertdialog', 'aria-labelledby': 'bai-login-title', hidden: true },
      h(
        'div',
        { class: 'bai-login__card' },
        h('h3', { id: 'bai-login-title', class: 'bai-login__title' }, t.loginTitle),
        h('p', { class: 'bai-login__text' }, t.loginText),
        h('div', { class: 'bai-login__actions' }, ...buttons),
        later,
      ),
    );
    gate.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        this.hideLogin();
      }
    });
    this.loginPrimary = login;
    return gate;
  }

  showLogin() {
    if (config.loggedIn) return;
    this.loginGate.hidden = false;
    this.loginPrimary.focus({ preventScroll: true });
  }

  hideLogin() {
    this.loginGate.hidden = true;
    this.log.focus({ preventScroll: true });
  }

  /* ---------- Full view ---------- */

  syncView() {
    const full = store.state.view === 'full' && !isPhone();
    this.panel.classList.toggle('is-full', full);
    this.header.update({ full });
    const covering = full || isPhone();
    this.panel.setAttribute('aria-modal', String(store.state.open && covering));
    this.lockPageScroll(store.state.open && covering);
  }

  updateTray() {
    this.tray.update({ count: store.state.compare.length, busy: this.chat.busy });
  }

  /* ---------- Store → DOM ---------- */

  onStore(event, state) {
    switch (event.type) {
      case 'add':
        this.mount(event.message);
        // Multi-block replies scroll to their first block, so the start stays in view
        this.afterRender(event.meta?.scroll === false ? null : event.message);
        break;
      case 'update': {
        const old = this.messageNodes.get(event.message.id);
        const next = renderMessage(event.message, this.ctx);
        if (old) old.replaceWith(next);
        this.messageNodes.set(event.message.id, next);
        this.afterRender();
        // "show more": bring the first newly added card into view
        if (event.meta?.revealFrom != null) {
          this.scrollTo(next.querySelectorAll?.('.bai-results__item')[event.meta.revealFrom]);
        }
        break;
      }
      case 'compare':
        if (event.limit) {
          this.tray.flash(null, () => this.updateTray());
          break;
        }
        // Update every Compare button in place (no re-render)
        this.log.querySelectorAll('[data-compare-id]').forEach((button) => {
          compareButtonState(button, store.isCompared(button.dataset.compareId));
        });
        this.updateTray();
        break;
      case 'view':
        this.syncView();
        this.scrollTo(this.log.lastElementChild);
        break;
      case 'reset':
        this.messageNodes.forEach((node) => node.remove());
        this.messageNodes.clear();
        this.afterRender();
        this.updateTray();
        break;
      case 'remove':
        this.messageNodes.get(event.message.id)?.remove();
        this.messageNodes.delete(event.message.id);
        this.afterRender();
        break;
      case 'open':
        this.syncOpen(true);
        break;
      case 'pill':
        this.launcher.update(state);
        break;
      default:
        break;
    }
  }

  mount(message) {
    const node = renderMessage(message, this.ctx);
    this.messageNodes.set(message.id, node);
    if (this.typing.isConnected) this.log.insertBefore(node, this.typing);
    else this.log.append(node);
  }

  afterRender(added) {
    const { messages } = store.state;

    // Centered intro while only the welcome block is showing
    const intro = messages.length === 1 && messages[0].block.type === 'welcome' && !messages[0].settled;
    this.log.classList.toggle('is-intro', intro);

    // Only the latest bot turn gets the solid blue "AI" avatar
    const rows = this.log.querySelectorAll('.bai-row--bot:not(.bai-typing-row)');
    rows.forEach((row, i) => row.classList.toggle('is-active', i === rows.length - 1));

    this.updateTyping();
    if (added) this.scrollTo(this.messageNodes.get(added.id));
  }

  updateTyping() {
    const last = store.state.messages.at(-1);
    const analyzing = last?.block.type === 'analyzing' && !last.settled;
    const show = this.chat.busy && !analyzing;
    if (show && !this.typing.isConnected) {
      this.log.append(this.typing);
      this.scrollTo(this.typing);
    } else if (!show && this.typing.isConnected) {
      this.typing.remove();
    }
  }

  /** Scroll so the new node is visible; tall blocks show from their top. */
  scrollTo(node) {
    if (!node || node.nodeType !== Node.ELEMENT_NODE) return;
    requestAnimationFrame(() => {
      if (!node.isConnected) return;
      const bottom = this.log.scrollHeight - this.log.clientHeight;
      const top = node.getBoundingClientRect().top - this.log.getBoundingClientRect().top + this.log.scrollTop - 12;
      this.log.scrollTo({ top: Math.min(bottom, top), behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
    });
  }

  /* ---------- Open / close ---------- */

  open() {
    store.setOpen(true);
  }

  close() {
    store.setOpen(false);
  }

  syncOpen(fromUser) {
    const { open } = store.state;
    this.panel.classList.toggle('is-open', open);
    this.panel.inert = !open;
    this.panel.setAttribute('aria-hidden', String(!open));
    const covering = isPhone() || this.panel.classList.contains('is-full'); // chat covers the whole page
    this.panel.setAttribute('aria-modal', String(open && covering));
    this.launcher.update(store.state);
    this.lockPageScroll(open && covering);

    if (!open && this.loginGate) this.loginGate.hidden = true;

    if (open) {
      // Live mode needs a logged-in user for the API; guests only see the panel until they log in
      if (config.loggedIn || config.mode !== 'live') this.chat.start();
      this.scrollTo(this.log.lastElementChild);
      if (fromUser) {
        // Desktop: focus the input. Touch: don't pop the keyboard open.
        // Guests: don't focus the input on open (that would pop the login prompt before they did anything)
        const fine = window.matchMedia('(pointer: fine)').matches && config.loggedIn;
        requestAnimationFrame(() => (fine ? this.composer.input : this.log).focus({ preventScroll: true }));
      }
    } else if (fromUser) {
      this.launcher.fab.focus({ preventScroll: true });
    }
  }

  lockPageScroll(lock) {
    const html = document.documentElement;
    if (lock && this.prevOverflow === undefined) {
      this.prevOverflow = html.style.overflow;
      html.style.overflow = 'hidden';
    } else if (!lock && this.prevOverflow !== undefined) {
      html.style.overflow = this.prevOverflow;
      this.prevOverflow = undefined;
    }
  }

  onKeydown(event) {
    if (event.key === 'Escape') {
      event.stopPropagation();
      this.close();
      return;
    }
    // Full-screen on phones = modal → keep Tab inside the chat
    if (event.key === 'Tab' && this.panel.getAttribute('aria-modal') === 'true') {
      const focusable = [...this.panel.querySelectorAll('button:not([disabled]), input:not([disabled]), [tabindex="-1"].bai-log')].filter(
        (el) => el.offsetParent !== null,
      );
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable.at(-1);
      const active = this.shadowRoot.activeElement;
      if (event.shiftKey && active === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && active === last) {
        event.preventDefault();
        first.focus();
      }
    }
  }
}

if (!customElements.get(TAG)) {
  customElements.define(TAG, BeytaAssistant);
}

function mount() {
  if (document.querySelector(TAG)) return;
  loadFont();
  document.body.append(document.createElement(TAG));
}

/**
 * Open the assistant from the page:
 *   - any element with data-beyta-ai-open (the [beyta_ai_button] shortcode), value "full" or "compact"
 *   - JavaScript: window.BeytaAI.open('full') / window.BeytaAI.close()
 */
function openAssistant(view) {
  if (view === 'full' || view === 'compact') store.setView(view);
  store.setOpen(true);
}
document.addEventListener('click', (event) => {
  const trigger = event.target.closest?.('[data-beyta-ai-open]');
  if (!trigger) return;
  event.preventDefault();
  openAssistant(trigger.getAttribute('data-beyta-ai-open'));
});
window.BeytaAI = Object.assign(window.BeytaAI && typeof window.BeytaAI === 'object' ? window.BeytaAI : {}, {
  open: openAssistant,
  close: () => store.setOpen(false),
});

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount, { once: true });
else mount();
