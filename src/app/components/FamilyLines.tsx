import { memo } from 'react';
import type { NodeProps } from 'reactflow';
import type { Layout, Stroke } from '@/utils/layout';

/** "Thum" in Familjen Grotesk 600, without the stem of the T: the trunk of the tree is the stem. */
const LETTERS = 'M30 -780H660V-658H30ZM767 0V-800H916V-526H940Q960 -566 996 -591Q1032 -615 1094 -615Q1195 -615 1244 -552Q1294 -488 1294 -382V0H1145V-356Q1145 -422 1122 -458Q1098 -493 1046 -493Q984 -493 950 -444Q916 -396 916 -324V0ZM1634 15Q1532 15 1482 -48Q1432 -112 1432 -218V-600H1580V-244Q1580 -179 1604 -143Q1628 -107 1679 -107Q1742 -107 1776 -156Q1810 -205 1810 -276V-600H1958V0H1825V-90H1801Q1786 -44 1745 -14Q1704 15 1634 15ZM2113 0V-600H2250V-510H2274Q2290 -555 2327 -585Q2365 -615 2433 -615Q2496 -615 2537 -587Q2578 -560 2600 -510H2624Q2641 -556 2680 -586Q2719 -615 2785 -615Q2883 -615 2930 -552Q2977 -488 2977 -382V0H2828V-356Q2828 -421 2807 -457Q2786 -493 2738 -493Q2680 -493 2650 -444Q2619 -395 2619 -324V0H2471V-356Q2471 -421 2450 -457Q2428 -493 2381 -493Q2324 -493 2292 -444Q2262 -395 2262 -324V0Z';

const draw = (strokes: Stroke[]) =>
  strokes.map(({ path, width }, i) => <path key={i} d={path} strokeWidth={width.toFixed(2)} />);

/** Every line in the tree as one drawing, so that a strand can run inside a thicker line. */
export default memo(function FamilyLines({ data: { layout, selected } }: NodeProps<{ layout: Layout; selected: string | null }>) {
  const { bounds, word } = layout;
  return (
    <svg className="lines" width={bounds.width} height={bounds.height} viewBox={`0 ${bounds.top} ${bounds.width} ${bounds.height}`} aria-hidden="true">
      <g className={selected ? 'faded' : undefined}>{draw(layout.lines)}</g>
      {selected && <g>{draw(layout.strandOf(selected))}</g>}
      <path className="word" transform={`translate(0 ${word.y}) scale(${word.scale})`} d={LETTERS} />
    </svg>
  );
});
