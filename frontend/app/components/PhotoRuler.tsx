'use client';

import { useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import type { Guides, GuideKey, Point } from '../lib/photoMeasurements';

type Props = {
  image: HTMLImageElement;
  guides: Guides;
  active: GuideKey;
  pointCount: number;
  onChange: (points: Point[]) => void;
};

type Drag = {
  pointer: number;
  guide: GuideKey;
  image: HTMLImageElement;
  index: number;
  start: Point;
  origin: Point;
};

const arrows: Record<string, [number, number]> = {
  ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1],
};

function imagePoint(event: PointerEvent<SVGSVGElement>) {
  // The inverse viewBox transform accounts for the space around a portrait photo.
  const matrix = event.currentTarget.getScreenCTM();
  if (!matrix) return;
  return new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
}

function GuideLine({ points, current }: { points: Point[]; current: boolean }) {
  if (points.length < 2) return null;
  const path = points.map(p => p.x + ',' + p.y).join(' ');
  return (
    <g fill="none" strokeLinejoin="round" strokeLinecap="round" opacity={current ? 1 : .48}>
      <polyline points={path} stroke="#55112d" strokeWidth={current ? 5 : 3} vectorEffect="non-scaling-stroke"/>
      <polyline points={path} stroke={current ? '#ffda86' : 'white'} strokeWidth={current ? 2.5 : 1.5} vectorEffect="non-scaling-stroke"/>
    </g>
  );
}

export default function PhotoRuler({ image, guides, active, pointCount, onChange }: Props) {
  const { naturalWidth: width, naturalHeight: height } = image;
  const svg = useRef<SVGSVGElement>(null);
  const drag = useRef<Drag | null>(null);
  const [unit, setUnit] = useState(1);
  const points = guides[active] ?? [];
  const horizontal = active === 'bust' || active === 'waist' || active === 'hip';
  const vertical = active === 'height' || active === 'length';

  // Keep controls the same physical size across photos and device rotations.
  useLayoutEffect(() => {
    const element = svg.current!;
    const resize = () => {
      const matrix = element.getScreenCTM();
      if (matrix && matrix.a > 0) setUnit(1 / matrix.a);
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(element);
    return () => observer.disconnect();
  }, [width, height]);

  function move(index: number, x: number, y: number) {
    const point = { x: Math.max(0, Math.min(x, width)), y: Math.max(0, Math.min(y, height)) };
    onChange(points.map((other, i) => {
      if (i === index) return point;
      if (horizontal) return { ...other, y: point.y };
      if (vertical) return { ...other, x: point.x };
      return other;
    }));
  }

  function startDrag(event: PointerEvent<SVGSVGElement>) {
    if (!event.isPrimary || event.button !== 0 || drag.current) return;
    const start = imagePoint(event);
    if (!start) return;

    // Resolve overlapping hit areas by distance, including on narrow side views.
    let index = -1;
    let radius = (event.pointerType === 'mouse' ? 11 : 22) * unit;
    points.forEach((point, i) => {
      const distance = Math.hypot(point.x - start.x, point.y - start.y);
      if (distance <= radius) { radius = distance; index = i; }
    });

    let origin = points[index];
    if (index === -1) {
      if (points.length >= pointCount || start.x < 0 || start.y < 0 || start.x > width || start.y > height) return;
      index = points.length;
      origin = {
        x: vertical && points.length ? points[0].x : start.x,
        y: horizontal && points.length ? points[0].y : start.y,
      };
      onChange([...points, origin]);
    }
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { pointer: event.pointerId, guide: active, image, index, start, origin };
  }

  function dragPoint(event: PointerEvent<SVGSVGElement>) {
    const d = drag.current;
    if (!d || d.pointer !== event.pointerId || d.guide !== active || d.image !== image || !points[d.index]) return;
    const cursor = imagePoint(event);
    if (cursor) move(d.index, d.origin.x + cursor.x - d.start.x, d.origin.y + cursor.y - d.start.y);
  }

  function endDrag(event: PointerEvent<SVGSVGElement>) {
    const d = drag.current;
    if (!d || d.pointer !== event.pointerId) return;
    drag.current = null;
    if (event.type === 'pointerup' && d.guide === active && d.image === image) {
      const handles = event.currentTarget.querySelectorAll<SVGCircleElement>('circle[tabindex]');
      handles[d.index]?.focus({ preventScroll: true });
    }
  }

  function nudge(event: KeyboardEvent<SVGCircleElement>, index: number) {
    const delta = arrows[event.key];
    if (!delta) return;
    event.preventDefault();
    const step = event.shiftKey ? 10 : 1;
    move(index, points[index].x + delta[0] * step, points[index].y + delta[1] * step);
  }

  return (
    <svg ref={svg} className="photo-ruler" width="100%" height="100%" viewBox={`0 0 ${width} ${height}`}
      preserveAspectRatio="xMidYMid meet" role="group" aria-label={active + ' photo guide'}
      style={{ display: 'block', touchAction: 'none', userSelect: 'none', cursor: points.length < pointCount ? 'crosshair' : 'default' }}
      onPointerDown={startDrag} onPointerMove={dragPoint} onPointerUp={endDrag}
      onPointerCancel={endDrag} onLostPointerCapture={endDrag}>
      <image href={image.src} width={width} height={height} pointerEvents="none"/>
      {Object.entries(guides).map(([key, line]) => key !== active && line && (
        <GuideLine key={key} points={line} current={false}/>
      ))}
      {active === 'height' && points.map(({ y }, index) => (
        <g key={index} strokeDasharray="5 5">
          <line x1={0} x2={width} y1={y} y2={y} stroke="#55112d" strokeWidth={3} vectorEffect="non-scaling-stroke"/>
          <line x1={0} x2={width} y1={y} y2={y} stroke="white" strokeWidth={1.5} vectorEffect="non-scaling-stroke"/>
        </g>
      ))}
      <GuideLine points={points} current/>
      {points.map(({ x, y }, index) => (
        <g key={active + index} transform={`translate(${x} ${y}) scale(${unit})`}>
          <circle r={8} fill="#892448" stroke="white" strokeWidth={2}/>
          <circle r={2.5} fill="#ffda86"/>
          <circle r={11} fill="transparent" tabIndex={0} role="group" style={{ cursor: 'grab', outlineOffset: 2 }}
            aria-label={`${active} point ${index + 1}, x ${Math.round(x)}, y ${Math.round(y)}. Use arrow keys to move.`}
            onKeyDown={event => nudge(event, index)}/>
        </g>
      ))}
    </svg>
  );
}
