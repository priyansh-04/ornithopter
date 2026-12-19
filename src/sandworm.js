// Metres, seconds. Positive X is west and positive Z is north.
const sites = [
  [450, 535, 27, 'West sietch'],
  [-630, 370, 30, 'East sietch'],
  [0, 590, 24, 'Worm basin'],
  [-210, -400, 24.88, 'Spice field'],
  [15, -1070, 24, 'South erg']
];

const onsets = [6.7, 16, 11];
const periods = [33, 48, 39];
const radii = [1.17, 1, 0.87];
const length = 64 * 3.36;

function wormVisible(i, time) {
  const period = periods[i];
  const t = (time - onsets[i] + period) % period;
  return t < period * 0.196 + 10 || t > period * 0.80;
}

// The renderer and pilot assist use the very same centreline. A ring s units
// down the body follows a delayed sample of the head. The clock is simulation time.
function wormAt(i, time, s = 0) {
  const site = sites[2 + i];
  const angle = (time - s * radii[i] / 23 - onsets[i]) * 2 * Math.PI / periods[i];
  const a = Math.sin(angle), b = 1 - Math.cos(angle);
  const side = i === 1 ? -1 : 1;
  const surge = Math.pow(Math.max(0, 1 - b * 1.14), 2.25);
  return [
    site[0] + side * (98 * a + 59 * b),
    -11 + surge * (i === 1 ? 86 : 111),
    site[1] - 105 * a + 65 * b
  ];
}


export { sites, radii, length, wormVisible, wormAt };
