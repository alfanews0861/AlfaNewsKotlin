import React from 'react';
import type { StateCode } from '../data/editions';

interface StateIconProps {
  stateCode: StateCode;
  className?: string;
}

const STATE_SHAPES: Record<StateCode, { bg: string; fill: string; stroke: string; path: string; dot: [number, number] }> = {
  AP: {
    bg: '#E3F2FD',
    fill: '#1565C0',
    stroke: '#0D47A1',
    path: 'M35,11 L37,14 L32,19 L28,22 L27,27 L27,34 L22,36 L17,37 L14,34 L12,30 L15,27 L19,25 L23,21 L27,17 L32,13 Z',
    dot: [26, 22],
  },
  TS: {
    bg: '#FCE4EC',
    fill: '#C2185B',
    stroke: '#880E4F',
    path: 'M20,11 L27,12 L33,17 L36,24 L31,30 L27,36 L21,37 L16,33 L13,27 L15,20 L17,15 Z',
    dot: [22, 25],
  },
  UP: {
    bg: '#FFF3E0',
    fill: '#E65100',
    stroke: '#BF360C',
    path: 'M14,12 L19,14 L24,18 L31,20 L37,23 L38,29 L33,33 L28,31 L24,35 L20,33 L16,28 L12,24 L11,18 Z',
    dot: [26, 24],
  },
  PB: {
    bg: '#FFF8E1',
    fill: '#F57F17',
    stroke: '#E65100',
    path: 'M24,10 L29,14 L34,21 L33,29 L28,35 L20,36 L14,32 L13,25 L17,18 L20,13 Z',
    dot: [24, 23],
  },
  UK: {
    bg: '#E8F5E9',
    fill: '#2E7D32',
    stroke: '#1B5E20',
    path: 'M18,13 L25,11 L32,15 L36,21 L34,29 L28,35 L21,34 L16,29 L13,23 L15,17 Z',
    dot: [21, 23],
  },
  GA: {
    bg: '#E0F7FA',
    fill: '#00838F',
    stroke: '#006064',
    path: 'M19,10 L25,11 L29,17 L31,24 L30,31 L27,37 L21,36 L18,29 L17,21 L17,15 Z',
    dot: [22, 20],
  },
  MN: {
    bg: '#F3E5F5',
    fill: '#6A1B9A',
    stroke: '#4A148C',
    path: 'M21,11 L29,12 L34,18 L34,27 L31,35 L23,37 L16,33 L15,24 L17,16 Z',
    dot: [24, 23],
  },
  HP: {
    bg: '#E8EAF6',
    fill: '#283593',
    stroke: '#1A237E',
    path: 'M18,10 L26,12 L33,17 L35,24 L31,32 L25,36 L18,33 L14,27 L14,18 Z',
    dot: [22, 25],
  },
  GJ: {
    bg: '#FFEBEE',
    fill: '#C62828',
    stroke: '#8E0000',
    path: 'M12,18 L20,16 L24,12 L31,14 L35,20 L34,29 L29,34 L25,28 L20,33 L13,30 L11,24 Z',
    dot: [27, 21],
  },
};

const StateIcon: React.FC<StateIconProps> = ({ stateCode, className = 'w-11 h-11' }) => {
  const cfg = STATE_SHAPES[stateCode] || STATE_SHAPES.TS;
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
      <circle cx="24" cy="24" r="22" fill={cfg.bg} />
      <path d={cfg.path} fill={cfg.fill} stroke={cfg.stroke} strokeWidth="1.2" strokeLinejoin="round" />
      <circle cx={cfg.dot[0]} cy={cfg.dot[1]} r="1.6" fill="#FFFFFF" />
    </svg>
  );
};

export default StateIcon;
