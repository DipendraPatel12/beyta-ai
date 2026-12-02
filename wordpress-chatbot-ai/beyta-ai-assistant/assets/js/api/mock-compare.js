/**
 * Builds the `comparison` block for mock mode.
 * The Express backend produces the same structure (docs/api-contract.md →
 * comparison). All values are sent pre-formatted, so the widget only displays them.
 */
const fmt = (n) => Math.round(n).toLocaleString('en-US');
const ils = (n) => `₪${fmt(n)}`;
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const typeLabel = { apartment: 'Apartment', villa: 'Villa', penthouse: 'Penthouse' };

const MORTGAGE_RATE = 0.038;
const MORTGAGE_YEARS = 25;
const DOWN_PAYMENT = 0.25;

function monthlyMortgage(principal) {
  const r = MORTGAGE_RATE / 12;
  const n = MORTGAGE_YEARS * 12;
  return (principal * r) / (1 - (1 + r) ** -n);
}

/** Running costs used by the financial section. */
function costs(p, rent) {
  const arnona = Math.round((p.area * 8.6) / 10) * 10; // bi-monthly
  const vaad = p.type === 'villa' ? 0 : 150 + p.floor * 15 + (p.amenities.includes('elevator') ? 60 : 0);
  if (rent) {
    const monthly = p.monthly;
    return { rent: monthly, deposit: monthly * 2, arnona, vaad, total: monthly + arnona / 2 + vaad };
  }
  const down = p.price * DOWN_PAYMENT;
  const mortgage = monthlyMortgage(p.price - down);
  return { down, mortgage, arnona, vaad, total: mortgage + arnona / 2 + vaad };
}

/** "Equal" / "+1 Bathroom (Name)" / "Name is ₪220,000 cheaper" style difference text. */
function numericDiff(list, key, { unit = '', better = 'high', format = (v) => `${fmt(v)}${unit}`, label } = {}) {
  const values = list.map((p) => p[key] ?? 0);
  const max = Math.max(...values);
  const min = Math.min(...values);
  if (max === min) return { text: 'Equal', tone: 'equal', best: null };
  const bestIndex = values.indexOf(better === 'high' ? max : min);
  const gap = max - min;
  return {
    text: label ? label(gap, list[bestIndex]) : `+${format(gap)} (${list[bestIndex].short})`,
    tone: 'primary',
    best: bestIndex,
  };
}

const cell = (text, opts = {}) => ({ text, ...opts });

export function buildComparison(ids, { all, city, rent, matchOf }) {
  const props = ids
    .map((id) => all.find((p) => String(p.id) === String(id)))
    .filter(Boolean)
    .map((p) => ({
      ...p,
      short: p.title,
      match: matchOf(p),
      monthly: Math.round((p.price * 0.0036) / 100) * 100,
      rooms: p.beds + 1,
    }));
  if (props.length < 2) return null;

  const n = props.length;
  const priceOf = (p) => (rent ? p.monthly : p.price);
  const priceSuffix = rent ? ' / mo' : '';
  const ranked = [...props].sort((a, b) => b.match - a.match);
  const winner = ranked[0];
  const others = ranked.slice(1);
  const c = Object.fromEntries(props.map((p) => [p.id, costs(p, rent)]));

  /* ---------- Cards ---------- */
  const cards = props.map((p, i) => ({
    id: p.id,
    label: `Property ${i + 1}`,
    title: p.title,
    subtitle: `${p.neighborhood}, ${city}`,
    price: `${ils(priceOf(p))}${priceSuffix}`,
    match: p.match,
    image: p.image,
    url: `#property-${p.id}`,
    specs: [
      { icon: 'bed', text: p.beds === 0 ? 'Studio' : plural(p.beds, 'Bedroom', 'Bedrooms') },
      { icon: 'bath', text: plural(p.baths, 'Bathroom', 'Bathrooms') },
      { icon: 'area', text: `${p.area} m² Indoor` },
      p.outdoor
        ? { icon: 'outdoor', text: `${p.outdoor} m² Outdoor`, strong: true }
        : { icon: 'none', text: 'Outdoor: Not available', muted: true },
    ],
  }));

  /* ---------- Recommendation ---------- */
  const winnerPoints = [];
  const runner = others[0];
  if (winner.baths > runner.baths) winnerPoints.push(`${winner.baths - runner.baths === 1 ? 'One additional bathroom' : `${winner.baths - runner.baths} more bathrooms`} (${winner.baths} vs ${runner.baths})`);
  if (winner.area > runner.area) winnerPoints.push(`${winner.area - runner.area} m² more indoor space (${winner.area} vs ${runner.area} m²)`);
  if (winner.outdoor > runner.outdoor) winnerPoints.push(`${winner.outdoor} m² private outdoor ${winner.outdoor_type ? winner.outdoor_type.toLowerCase() : 'space'}`);
  if (winner.beds > runner.beds) winnerPoints.push(`${winner.beds - runner.beds} extra bedroom${winner.beds - runner.beds > 1 ? 's' : ''}`);
  if (!winnerPoints.length) winnerPoints.push(`Higher overall match for your preferences (${winner.match}% vs ${runner.match}%)`);

  const runnerPoints = [];
  if (priceOf(runner) < priceOf(winner)) {
    runnerPoints.push(`**${ils(priceOf(winner) - priceOf(runner))}** lower ${rent ? 'monthly rent' : 'asking price'}`);
    if (!rent) runnerPoints.push(`Lower initial required down payment (-${ils(c[winner.id].down - c[runner.id].down)})`);
  }
  const saving = c[winner.id].total - c[runner.id].total;
  if (saving > 0) runnerPoints.push(`Estimated monthly savings of ~${ils(saving)}/mo`);
  if (runner.floor > winner.floor && runner.amenities.includes('elevator')) runnerPoints.push(`Higher floor (${runner.floor} vs ${winner.floor}) with elevator`);
  if (!runnerPoints.length) runnerPoints.push('Very similar value — worth a visit to compare in person');

  const extras = [];
  if (winner.baths > runner.baths) extras.push('an additional bathroom');
  if (winner.area > runner.area) extras.push('more indoor space');
  if (winner.outdoor > runner.outdoor) extras.push('outdoor space');
  const recommendation = {
    badge: priceOf(winner) <= priceOf(runner) ? 'Best Price & Fit' : 'Top Overall Value',
    winner_id: winner.id,
    summary: `**${winner.title}** is the stronger overall option based on the available property features.${extras.length ? ` It offers ${extras.join(', ').replace(/, ([^,]*)$/, ', along with $1')}.` : ''}`,
    highlights: [
      { tone: 'primary', icon: 'thumb', title: `Why ${winner.title} stands out`, points: winnerPoints.slice(0, 3) },
      { tone: 'neutral', icon: 'piggy', title: `Where ${runner.title} wins`, points: runnerPoints.slice(0, 3) },
    ],
  };

  /* ---------- Key differences ---------- */
  const priceValues = props.map(priceOf);
  const cheapest = priceValues.indexOf(Math.min(...priceValues));
  const priceGap = Math.max(...priceValues) - Math.min(...priceValues);
  const perM2 = props.map((p) => p.price / p.area);
  const pricePerM2Gap = Math.max(...perM2) - Math.min(...perM2);

  const boldBest = (values, bestIndex) => values.map((v, i) => cell(v, bestIndex === i ? { strong: true } : bestIndex != null ? { muted: true } : {}));

  const baths = numericDiff(props, 'baths', { label: (g, p) => `+${plural(g, 'Bathroom', 'Bathrooms')} (${p.short})` });
  const area = numericDiff(props, 'area', { unit: ' m²' });
  const outdoor = numericDiff(props, 'outdoor', {
    label: (g, p) => (props.filter((x) => x.outdoor).length === 1 ? `+${g} m² ${(p.outdoor_type || 'outdoor').toLowerCase()}` : `+${g} m² (${p.short})`),
  });
  const beds = numericDiff(props, 'beds', { label: (g, p) => `+${plural(g, 'Bedroom', 'Bedrooms')} (${p.short})` });
  const rooms = numericDiff(props, 'rooms', { label: (g, p) => `+${g} (${p.short})` });
  const parkingSame = new Set(props.map((p) => p.parking)).size === 1;
  const covered = props.findIndex((p) => /covered|private|robotic/i.test(p.parking));

  const differences = {
    title: 'Key Differences Matrix',
    source: 'Verified Tabu & Listing Records',
    columns: props.map((p) => p.title),
    rows: [
      {
        feature: rent ? 'Monthly Rent' : 'Asking Price',
        values: props.map((p, i) => cell(`${ils(priceOf(p))}${priceSuffix}`, { strong: true })),
        difference: priceGap
          ? { text: `${n === 2 ? `Property ${cheapest + 1}` : props[cheapest].short} is ${ils(priceGap)} cheaper`, tone: 'success' }
          : { text: 'Equal', tone: 'equal' },
      },
      {
        feature: 'Price per m²',
        values: perM2.map((v) => cell(`${ils(v)} / m²`)),
        difference: { text: `+${ils(pricePerM2Gap)} / m²`, tone: 'muted' },
      },
      { feature: 'Total Rooms', values: props.map((p) => cell(`${p.rooms} Rooms`)), difference: rooms },
      { feature: 'Bedrooms', values: boldBest(props.map((p) => (p.beds === 0 ? 'Studio' : plural(p.beds, 'Bedroom', 'Bedrooms'))), beds.best), difference: beds },
      { feature: 'Bathrooms', values: boldBest(props.map((p) => plural(p.baths, 'Bathroom', 'Bathrooms')), baths.best), difference: baths },
      { feature: 'Indoor Floor Area', values: boldBest(props.map((p) => `${p.area} m²`), area.best), difference: area },
      {
        feature: 'Outdoor Area',
        values: props.map((p, i) => (p.outdoor ? cell(`${p.outdoor} m²`, outdoor.best === i ? { strong: true } : {}) : cell('Not available', { muted: true, faint: true }))),
        difference: outdoor,
      },
      {
        feature: 'Parking Spaces',
        values: props.map((p) => cell(p.parking)),
        difference: parkingSame ? { text: 'Equal', tone: 'equal' } : { text: covered >= 0 ? 'Dedicated covered spot' : 'Different parking', tone: 'strong' },
      },
      {
        feature: 'Elevator Access',
        values: props.map((p) => cell(p.amenities.includes('elevator') ? `Yes (Floor ${p.floor})` : p.floor === 0 ? 'Ground floor' : 'No')),
        difference: new Set(props.map((p) => p.amenities.includes('elevator'))).size === 1 ? { text: 'Equal', tone: 'equal' } : { text: 'Differs', tone: 'strong' },
      },
    ],
  };
  // numericDiff results carry a `best` index we don't send
  differences.rows.forEach((r) => delete r.difference.best);

  /* ---------- Financial ---------- */
  const totals = props.map((p) => c[p.id].total);
  const lowest = totals.indexOf(Math.min(...totals));
  const variance = Math.max(...totals) - Math.min(...totals);
  const financial = {
    title: 'Financial Comparison & Ownership Costs',
    variance_label: 'Net Variance',
    variance: `${ils(variance)}/mo`,
    cards: props.map((p, i) => {
      const k = c[p.id];
      const rows = rent
        ? [
            { label: 'Monthly Rent', value: `${ils(k.rent)} / mo` },
            { label: 'Security Deposit (2 months)', value: ils(k.deposit) },
            { label: 'Arnona (Municipal Tax)', value: `${ils(k.arnona)} / bi-monthly` },
            { label: "Maintenance (Va'ad Bayit)", value: k.vaad ? `${ils(k.vaad)} / mo` : 'None' },
          ]
        : [
            { label: `Down Payment (${DOWN_PAYMENT * 100}%)`, value: ils(k.down) },
            { label: `Mortgage (${MORTGAGE_YEARS}y @ ${(MORTGAGE_RATE * 100).toFixed(1)}%)`, value: `${ils(k.mortgage)} / mo` },
            { label: 'Arnona (Municipal Tax)', value: `${ils(k.arnona)} / bi-monthly` },
            { label: "Maintenance (Va'ad Bayit)", value: k.vaad ? `${ils(k.vaad)} / mo` : 'None' },
          ];
      return {
        property_id: p.id,
        title: p.title,
        price: `${ils(priceOf(p))}${priceSuffix}`,
        rows,
        total: { label: 'Est. Total Monthly', value: `${ils(k.total)} / mo`, tone: i === lowest ? 'success' : 'primary' },
      };
    }),
    disclaimer: rent
      ? '* Estimates are illustrative, based on typical Israeli municipal tax and building fee benchmarks. Final costs depend on the lease agreement.'
      : `* Estimates are calculated for illustrative purposes based on standard ${MORTGAGE_YEARS}-year financing and Israeli municipal tax benchmarks. Not a certified lender quote or binding financial commitment.`,
  };

  /* ---------- Location ---------- */
  const location = {
    title: 'Location & Neighborhood Analysis',
    region: `${city} Region`,
    items: props.map((p) => ({
      property_id: p.id,
      heading: `${p.street_he}, ${city}`,
      tag: p.tag,
      map: { query: `${p.street}, ${city}, Israel` },
      facts: [
        { label: 'City', value: city },
        { label: 'Neighborhood', value: p.neighborhood_he },
        { label: 'Address', value: `${p.street_he}, ${p.neighborhood_he}` },
      ],
    })),
  };

  /* ---------- All details ---------- */
  const row = (label, values, opts = {}) => {
    const plain = values.map((v) => (typeof v === 'string' ? v : v.text));
    return { label, values: values.map((v) => (typeof v === 'string' ? cell(v) : v)), diff: new Set(plain).size > 1, ...opts };
  };
  const details = {
    title: 'All Property Details',
    groups: [
      {
        id: 'detail',
        title: 'Property Detail',
        icon: 'tag',
        open: true,
        rows: [
          row('Property', props.map((p) => cell(p.title, { strong: true }))),
          row('Property Type', props.map((p) => typeLabel[p.type] || p.type)),
          row('Listing Type', props.map(() => (rent ? 'For Rent' : 'For Sale'))),
          row('Property Status', props.map(() => cell('Active Listing', { tone: 'success', dot: true }))),
          row(rent ? 'Monthly Rent' : 'Asking Price', props.map((p) => cell(`${ils(priceOf(p))}${priceSuffix}`, { strong: true }))),
          row('Property ID', props.map((p) => cell(`#${p.id}`, { mono: true }))),
          row('Availability', props.map((p) => p.availability)),
        ],
      },
      {
        id: 'size',
        title: 'Size & Layout',
        icon: 'ruler',
        rows: [
          row('Total Rooms', props.map((p) => `${p.rooms} Rooms`)),
          row('Bedrooms', props.map((p) => (p.beds === 0 ? 'Studio' : String(p.beds)))),
          row('Bathrooms', props.map((p) => String(p.baths))),
          row('Indoor Area', props.map((p) => `${p.area} m²`)),
          row('Floor', props.map((p) => (p.floor === 0 ? 'Ground' : String(p.floor)))),
        ],
      },
      {
        id: 'outdoor',
        title: 'Outdoor Space',
        icon: 'outdoor2',
        rows: [
          row('Outdoor Area', props.map((p) => (p.outdoor ? `${p.outdoor} m²` : cell('Not available', { muted: true, faint: true })))),
          row('Outdoor Type', props.map((p) => p.outdoor_type || cell('—', { muted: true }))),
        ],
      },
      {
        id: 'building',
        title: 'Building & Amenities',
        icon: 'building',
        rows: [
          row('Parking', props.map((p) => p.parking)),
          row('Elevator', props.map((p) => (p.amenities.includes('elevator') ? 'Yes' : 'No'))),
          row('Storage Room', props.map((p) => (p.storage ? 'Yes' : 'No'))),
          row('Security', props.map((p) => (p.amenities.includes('security') ? 'Yes' : 'No'))),
          row('Year Built', props.map((p) => String(p.built))),
        ],
      },
    ],
  };

  return {
    type: 'comparison',
    comparison_id: `c-${ids.join('-')}`,
    intro: `I've completed the comparison of ${n === 2 ? 'both' : `all ${n}`} properties. Here's a breakdown of their key differences, financial considerations, and overall advantages to help you make an informed decision.`,
    properties: cards,
    recommendation,
    differences,
    financial,
    location,
    details,
  };
}

/** Short answers for the follow-up chips under the report. */
export function explain(topic, block) {
  if (!block) return "I'd need a comparison first — select two properties and press **Continue to Comparison**.";
  const [a, b] = block.financial.cards;
  if (topic === 'financial') {
    return `**${a.title}** costs about **${a.total.value}** per month in total, versus **${b.total.value}** for **${b.title}** — a difference of ${block.financial.variance}. The gap comes mostly from the ${a.rows[1]?.label.toLowerCase().includes('mortgage') ? 'mortgage payment, which follows the asking price' : 'monthly rent'}; municipal tax and building fees are similar.`;
  }
  if (topic === 'location') {
    const [la, lb] = block.location.items;
    return `**${a.title}** is in **${la.tag}** and **${b.title}** is in **${lb.tag}**. Open each map above to check commute times, schools and shops — tell me what matters most (schools, transport, quiet streets) and I'll weigh it in.`;
  }
  const rec = block.recommendation;
  const winner = block.properties.find((p) => p.id === rec.winner_id) || block.properties[0];
  return `For overall value I'd lean towards **${winner.title}** (${winner.match}% match): ${rec.highlights[0].points[0].replace(/\*\*/g, '')}. If keeping costs down matters most, the other option saves ${block.financial.variance}.`;
}
