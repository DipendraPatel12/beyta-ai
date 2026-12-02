/** `property_results` block — ranked cards + "08 More Properties  show more →". */
import { h } from '../utils/dom.js';
import { t } from '../i18n/index.js';
import { PropertyCard } from './property-card.js';

export function PropertyResults(message, ctx) {
  const { block } = message;

  const more =
    block.more &&
    h(
      'p',
      { class: 'bai-more' },
      h('span', null, block.more.label),
      ' ',
      h(
        'button',
        {
          type: 'button',
          class: 'bai-more__btn',
          onClick: async (event) => {
            const button = event.currentTarget;
            button.disabled = true;
            button.textContent = t.loading;
            // On success this block is re-rendered; on failure restore the link
            if (!(await ctx.loadMore(message))) {
              button.disabled = false;
              button.textContent = t.showMore;
            }
          },
        },
        t.showMore,
      ),
    );

  return h(
    'section',
    { class: 'bai-results', 'aria-label': t.resultsLabel },
    h(
      'ol',
      { class: 'bai-results__list' },
      block.items.map((p) => h('li', { class: 'bai-results__item' }, PropertyCard(p, ctx))),
    ),
    more,
  );
}
