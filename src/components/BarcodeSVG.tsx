import React from 'react';

// Standard Code-128 bar widths (107 patterns: 0-105 + STOP 106)
const CODE128_PATTERNS: string[] = [
  '212222', '222122', '222221', '121223', '121322', '131222', '122213', '122312', '132212', '221213',
  '221312', '231212', '112232', '122132', '122231', '113222', '123122', '123221', '223211', '221132',
  '221231', '213212', '223112', '312131', '311222', '321122', '321221', '312212', '322112', '322211',
  '212123', '212321', '232121', '111323', '131123', '131321', '112313', '132113', '132311', '211313',
  '231113', '231311', '112133', '112331', '132131', '113123', '113321', '133121', '313121', '211331',
  '231131', '213113', '213311', '213131', '311123', '311321', '331121', '312113', '312311', '332111',
  '314111', '221411', '431111', '111224', '111422', '121124', '121421', '141122', '141221', '112214',
  '112412', '122114', '122411', '142112', '142211', '241211', '221114', '413111', '241112', '134111',
  '111242', '121142', '121241', '114212', '124112', '124211', '411212', '421112', '421211', '212141',
  '214121', '412121', '111143', '111341', '131141', '114113', '114311', '411113', '411311', '113141',
  '114131', '311141', '411131', '211412', '211214', '211232', '2331112',
];

function encodeCode128B(text: string): number[] {
  const safeText = text.replace(/[^\x20-\x7E]/g, '-');
  const codes: number[] = [104]; // Start Code B
  let checksum = 104;

  for (let i = 0; i < safeText.length; i++) {
    const val = safeText.charCodeAt(i) - 32;
    codes.push(val);
    checksum += val * (i + 1);
  }
  codes.push(checksum % 103);
  codes.push(106); // Stop
  return codes;
}

interface BarcodeSVGProps {
  value: string;
  height?: number;
  showText?: boolean;
  className?: string;
}

export const BarcodeSVG: React.FC<BarcodeSVGProps> = ({
  value,
  height = 42,
  showText = true,
  className = '',
}) => {
  const codes = encodeCode128B(value || 'EMPTY');
  const rects: { x: number; w: number }[] = [];
  let cursor = 10; // Quiet zone left

  for (const code of codes) {
    const pattern = CODE128_PATTERNS[code] || CODE128_PATTERNS[0];
    for (let i = 0; i < pattern.length; i++) {
      const width = Number(pattern[i]);
      if (i % 2 === 0) {
        rects.push({ x: cursor, w: width });
      }
      cursor += width;
    }
  }

  const totalWidth = cursor + 10; // Quiet zone right
  const svgHeight = showText ? height + 16 : height;

  return (
    <svg
      viewBox={`0 0 ${totalWidth} ${svgHeight}`}
      className={`block w-full ${className}`}
      role="img"
      aria-label={`Barcode ${value}`}
      preserveAspectRatio="xMidYMid meet"
    >
      <rect x={0} y={0} width={totalWidth} height={svgHeight} fill="#FFFFFF" />
      {rects.map((r, idx) => (
        <rect key={idx} x={r.x} y={2} width={r.w} height={height - 2} fill="#111111" />
      ))}
      {showText && (
        <text
          x={totalWidth / 2}
          y={height + 12}
          textAnchor="middle"
          fontSize="11"
          fontFamily="'IBM Plex Mono', monospace"
          fontWeight="600"
          fill="#111111"
          letterSpacing="0.8"
        >
          {value}
        </text>
      )}
    </svg>
  );
};
