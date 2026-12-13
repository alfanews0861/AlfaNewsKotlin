import React from 'react';
import type { StateCode } from '../data/editions';
import { STATE_MAP_SHAPES } from '../data/stateMapPaths';

interface StateIconProps {
  stateCode: StateCode;
  className?: string;
}

const StateIcon: React.FC<StateIconProps> = ({ stateCode, className = 'w-11 h-11' }) => {
  const shape = STATE_MAP_SHAPES[stateCode] || STATE_MAP_SHAPES.TS;

  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
      <circle
        cx="24"
        cy="24"
        r="22"
        fill={shape.bg}
        stroke={shape.ring}
        strokeWidth="1.2"
        strokeOpacity="0.35"
      />
      <path
        d={shape.path}
        fill={shape.fill}
        stroke={shape.stroke}
        strokeWidth={shape.strokeWidth ?? 0.9}
        strokeLinejoin="round"
      />
    </svg>
  );
};

export default StateIcon;
