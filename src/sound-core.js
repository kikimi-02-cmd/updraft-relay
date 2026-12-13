/**
 * Return an oscillator configuration for a game event, or null if unsupported.
 * Altitude is in metres; invalid values use ground level and pitch caps at 600 m.
 */
export function soundForEvent(type, altitude = 0) {
  const metres = Number.isFinite(altitude) ? Math.min(600, Math.max(0, altitude)) : 0;
  const pitch = metres * 0.2;

  switch (type) {
    case 'plant':
      return { frequency: 420 + pitch, endFrequency: 360 + pitch, duration: 0.08, wave: 'triangle' };
    case 'perfect':
      return { frequency: 600 + pitch, endFrequency: 780 + pitch, duration: 0.16, wave: 'sine' };
    case 'lift':
      return { frequency: 510, endFrequency: 680, duration: 0.2, wave: 'triangle' };
    case 'vapor':
      return { frequency: 880, endFrequency: 940, duration: 0.07, wave: 'sine' };
    case 'end':
      return { frequency: 420, endFrequency: 240, duration: 0.3, wave: 'sine' };
    default:
      return null;
  }
}