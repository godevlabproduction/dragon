/**
 * Gradient Definitions
 *
 * Coral gradients and patterns for the new design system
 */

export const GRADIENTS = {
  // Coral gradients
  coral: ['#E74C3C', '#C0392B'],
  coralLight: ['#EC7063', '#E74C3C'],
  coralToOrange: ['#E74C3C', '#E67E22'],

  // Blue-gray gradients
  blueGray: ['#5D7A99', '#34495E'],
  softBlue: ['#E8EEF5', '#B8D4E8'],

  // Premium sky-blue gradient
  premium: ['#38BDF8', '#0EA5E9'],
} as const;

// Gradient start/end points (for LinearGradient)
export const GRADIENT_POSITIONS = {
  vertical: { start: { x: 0, y: 0 }, end: { x: 0, y: 1 } },
  horizontal: { start: { x: 0, y: 0 }, end: { x: 1, y: 0 } },
  diagonal: { start: { x: 0, y: 0 }, end: { x: 1, y: 1 } },
  diagonalReverse: { start: { x: 1, y: 0 }, end: { x: 0, y: 1 } },
};

// Stripe pattern SVG path (for diagonal stripes)
export const STRIPE_PATTERN = {
  path: 'M0 0 L40 40 M10 -10 L50 30 M-10 10 L30 50',
  stroke: 'rgba(255, 255, 255, 0.1)',
  strokeWidth: 2,
};
