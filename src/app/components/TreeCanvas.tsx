import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import ReactFlow, { Node, NodeProps, Panel, ReactFlowProvider, useReactFlow, useStore, useViewport } from 'reactflow';
import type { People, Person } from '@/types/family';
import { ancestorsOf, descendantsOf, lifespan, partnersOf, siblingsOf } from '@/utils/family';
import { layoutTree, RUN } from '@/utils/layout';
import FamilyLines from './FamilyLines';
import Portrait from './Portrait';

interface PersonNodeData {
  person: Person;
  id: string;
  isPartner: boolean;
  state: 'open' | 'lit' | 'faded' | '';
  fileUrl: (id: string) => string;
  onSelect: (id: string) => void;
}

const PersonNode = memo(function PersonNode({ data: { person, id, isPartner, state, fileUrl, onSelect } }: NodeProps<PersonNodeData>) {
  const count = person.files.length;
  const details = [lifespan(person), count && `${count} file${count > 1 ? 's' : ''}`].filter(Boolean).join(', ');
  return (
    <button className={`person ${isPartner ? 'partner' : ''} ${state}`} data-person={id} aria-current={state === 'open' || undefined}
      onClick={() => onSelect(id)}>
      <Portrait person={person} fileUrl={fileUrl} />
      <span><b>{person.name}</b>{details && <small>{details}</small>}</span>
    </button>
  );
});

const nodeTypes = { person: PersonNode, lines: FamilyLines };

interface Props {
  people: People;
  selected: string | null;
  fileUrl: (id: string) => string;
  onSelect: (id: string | null) => void;
}

function Canvas({ people, selected, fileUrl, onSelect }: Props) {
  const flow = useReactFlow();
  const { zoom } = useViewport();
  const [width, height] = [useStore(s => s.width), useStore(s => s.height)];
  const [arriving, setArriving] = useState(true);
  const layout = useMemo(() => layoutTree(people), [people]);

  const nodes = useMemo(() => {
    const lit = new Set(selected
      ? [...ancestorsOf(people, selected), ...descendantsOf(people, selected), ...partnersOf(people, selected),
        ...siblingsOf(people, selected)] : []);
    const stateOf = (id: string) => (!selected ? '' : id === selected ? 'open' : lit.has(id) ? 'lit' : 'faded');
    const lines: Node = {
      id: 'lines', type: 'lines', position: { x: 0, y: layout.bounds.top }, data: { layout, selected },
      selectable: false, focusable: false, zIndex: -1, style: { pointerEvents: 'none' },
    };
    const names: Node<PersonNodeData>[] = [...layout.names].map(([id, position]) => ({
      id, position, type: 'person', zIndex: 1,
      data: { person: people[id], id, isPartner: position.isPartner, state: stateOf(id), fileUrl, onSelect },
    }));
    return [lines, ...names];
  }, [people, layout, selected, fileUrl, onSelect]);

  const fit = useCallback((least: number, duration: number) => {
    const { bounds } = layout;
    const margin = width < 760 ? 20 : 56;
    const zoom = Math.max(least, Math.min(1.25, (width - margin * 2) / bounds.width, (height - 140) / bounds.height));
    flow.setViewport({
      zoom,
      x: Math.max(margin, (width - bounds.width * zoom) / 2),
      y: Math.max(70, (height - bounds.height * zoom) / 2) - bounds.top * zoom,
    }, { duration });
  }, [flow, layout, width, height]);
  // On arrival a wide tree on a phone starts at the T, large enough to read.
  const arrived = useRef(false);
  useEffect(() => {
    if (arrived.current || !width) return;
    arrived.current = true;
    fit(0.6, 0);
  }, [fit, width]);

  /** Moves only when someone is off screen or too small to read. */
  const reveal = useCallback((id: string) => {
    const at = layout.names.get(id);
    if (!at) return;
    const view = flow.getViewport();
    const [left, top] = [at.x * view.zoom + view.x, at.y * view.zoom + view.y];
    const visible = left > 0 && top > 60 && left + RUN * view.zoom < width && top + 60 * view.zoom < height;
    if (!visible || view.zoom < 0.5) {
      flow.setCenter(at.x + RUN / 2, at.y + 50, { zoom: Math.max(view.zoom, 0.8), duration: 450 });
    }
  }, [layout, flow, width, height]);
  useEffect(() => { if (selected && width) reveal(selected); }, [selected, reveal, width]);

  return (
    <div className={arriving ? 'canvas arriving' : 'canvas'}
      onAnimationEnd={() => setArriving(false)}
      onFocus={event => {
        const id = event.target.dataset.person;
        if (id && event.target.matches(':focus-visible')) reveal(id);
      }}>
      <ReactFlow nodes={nodes} edges={[]} nodeTypes={nodeTypes}
        nodesDraggable={false} nodesConnectable={false} nodesFocusable={false} zoomOnDoubleClick={false}
        minZoom={0.1} maxZoom={3}
        deleteKeyCode={null} selectionKeyCode={null} multiSelectionKeyCode={null}
        onPaneClick={() => onSelect(null)}>
        <Panel position="bottom-right" className="zoom">
          <button aria-label="Zoom out" onClick={() => flow.zoomOut({ duration: 200 })}>−</button>
          <button aria-label="Zoom to 100%" onClick={() => flow.zoomTo(1, { duration: 200 })}>{Math.round(zoom * 100)}%</button>
          <button aria-label="Zoom in" onClick={() => flow.zoomIn({ duration: 200 })}>+</button>
          <button onClick={() => fit(0, 450)}>Fit</button>
        </Panel>
      </ReactFlow>
    </div>
  );
}

export default function TreeCanvas(props: Props) {
  return <ReactFlowProvider><Canvas {...props} /></ReactFlowProvider>;
}
