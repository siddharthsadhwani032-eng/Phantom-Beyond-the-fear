// room: [x, z, halfWidth, halfDepth, switchX, switchZ]. Room 0 holds the equipment table.
// wall: [width, depth, x, z]. door: [hingeX, z]. item: [type, x, z, quarterTurns]
export const MAPS = {
  old: { name: 'Old House', w: 12.2, d: 10.2, spawn: [3.6, 2.5], exit: [.8, 4.96],
    rooms: [[0, 2.5, 6, 2.5, -.6, .13], [-3, -2.5, 3, 2.5, -2, -.13], [3, -2.5, 3, 2.5, 2, -.13]],
    walls: [[.2, 5, 0, -2.5], [2.45, .2, -4.775, 0], [4.9, .2, 0, 0], [2.45, .2, 4.775, 0]],
    doors: [[-3.55, 0], [2.45, 0]], windows: [[2, 4.99], [-3, -4.99], [3.5, -4.99]],
    items: [['sofa', -3, 4.5, 2], ['table', -3, 3], ['shelf', -5.75, 2, 1], ['plant', -5.5, .6], ['bed', -4.8, -3.7], ['wardrobe', -.8, -4.6], ['counter', 4, -4.6], ['fridge', 1, -4.55]] },
  hill: { name: 'Hillcrest Home', w: 14.2, d: 10.2, spawn: [4.6, 2.5], exit: [-3, 4.96],
    rooms: [[4, 2.5, 3, 2.5, 2, .13], [-3, 2.5, 4, 2.5, -2, .13], [-4.75, -2.5, 2.25, 2.5, -3.6, -.13], [-.5, -2.5, 2, 2.5, .4, -.13], [4.25, -2.5, 2.75, 2.5, 5, -.13]],
    walls: [[1.95, .2, -6.025, 0], [2.9, .2, -2.5, 0], [3.4, .2, 1.75, 0], [2.45, .2, 5.775, 0], [.2, 5, -2.5, -2.5], [.2, 5, 1.5, -2.5], [.2, 3, 1, 1.5]],
    doors: [[-5.05, 0], [-1.05, 0], [3.45, 0]], windows: [[0, 4.99], [-5, 4.99], [-4.75, -4.99], [4.25, -4.99]],
    items: [['sofa', -5, 4.5, 2], ['tv', -5, .5], ['table', -5, 2.6], ['table', 3, 3], ['chair', 3, 2.2], ['chair', 3, 3.8, 2], ['bed', -5.8, -3.7], ['wardrobe', -3.1, -4.6], ['tub', -1.7, -2.5, 1], ['counter', -.2, -4.6], ['shelf', 6.7, -2.5, 3], ['table', 3.5, -4.3], ['chair', 3.5, -3.5, 2]] },
  camp: { name: 'Pinewater Camp', outdoor: true, w: 20, d: 18, spawn: [3, 6], exit: [0, 8.86],
    rooms: [[3, 5, 13, 4], [-5, -4, 5, 5], [5, -4, 5, 5]], walls: [], doors: [], windows: [],
    items: [['tent', -6, -5, 1], ['tent', -2, -7], ['tent', 6.5, -5, 3], ['fire', 1, -1], ['log', 1, 1], ['log', -1, -1, 1], ['picnic', -5, 3], ['picnic', 7, 0, 1],
      ['tree', -9, 7], ['tree', -8.5, -8], ['tree', 9, 7.5], ['tree', 8.5, -8], ['tree', 2, -8], ['tree', -9, 0], ['tree', 9, 2.5], ['tree', -3, 7]] }
};
let id = 'old';
try { id = localStorage.getItem('phantom.map') || id; } catch {}
export const MAP = MAPS[id] || MAPS.old;

const select = document.getElementById('map');
select.innerHTML = Object.entries(MAPS).map(([k, m]) => `<option value="${k}">Map: ${m.name}</option>`).join('');
select.value = MAPS[id] ? id : 'old';
select.onchange = () => { try { localStorage.setItem('phantom.map', select.value); } catch {} location.reload(); };
