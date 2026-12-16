/* FitLab ready-made fits, taken from everyday work in India.
   Each gives the two quantities, example readings, the model, the answers it works out and a plain-language
   conclusion. The readings are realistic examples, for the user to replace with their own.
   data: one point per line, "x y" or "x y u(y)".
   answers: { id, name, unit, kind: expr (formula in the parameters) | y_at (a = x) | x_at (a = y) | max | min | maxy | miny | area (a..b), a, b, formula }
   plain: placeholders {id} {id.lo} {id.hi} with |n for n decimals or |time for a clock time, {=formula|n} in the answer ids,
   and {?formula|text if above zero|text otherwise}. */
(function (root) {
  'use strict';

  var T = [
    {
      id: 'cruise', title: 'Best cruising speed for mileage', mark: '⛽',
      blurb: 'Mileage at steady speeds on the same road, to find the speed that saves the most fuel.',
      x: { sym: 'v', name: 'Steady speed', unit: 'km/h' }, y: { sym: 'm', name: 'Mileage', unit: 'km/L' },
      data: '30 17.3\n40 18.3\n50 18.2\n60 19.0\n70 19.0\n80 18.5\n90 17.3\n100 16.1\n110 14.7', syConst: 0.3,
      model: 'quad', compare: ['quad', 'cubic', 'gauss', 'line'],
      note: 'Each mileage was found by the full-tank method over 50 km of the same highway at a steady speed, within about ±0.3 km/L.',
      answers: [
        { id: 'vbest', name: 'Speed for the best mileage', unit: 'km/h', kind: 'max' },
        { id: 'mbest', name: 'Best mileage', unit: 'km/L', kind: 'maxy' },
        { id: 'm100', name: 'Mileage at 100 km/h', unit: 'km/L', kind: 'y_at', a: 100 },
        { id: 'm80', name: 'Mileage at 80 km/h', unit: 'km/L', kind: 'y_at', a: 80 }
      ],
      plain: 'The car goes farthest on a litre at about {vbest|0} km/h, where it gives about {mbest|1} km/L. The best speed is very probably between {vbest.lo|0} and {vbest.hi|0} km/h. At 100 km/h it gives about {m100|1} km/L, so a 300 km trip at that speed uses about {=300/m100-300/mbest|1} litres more petrol, about ₹{=(300/m100-300/mbest)*105|0} at ₹105 a litre.'
    },
    {
      id: 'stopping', title: 'Stopping distance and speed', mark: '⛔',
      blurb: 'How far a car travels before it stops, from braking tests at different speeds, for road safety.',
      x: { sym: 'v', name: 'Speed when the danger is seen', unit: 'km/h' }, y: { sym: 'd', name: 'Stopping distance', unit: 'm' },
      data: '20 8.5\n30 15.0\n40 20.9\n50 30.9\n60 38.3\n70 51.3\n80 66.4\n90 80.3\n100 94.3',
      model: 'custom', formula: 't_r*v/3.6 + v^2/(2*3.6^2*a)', compare: ['quadzero', 'quad', 'power', 'line'],
      note: 'Measured on a dry road with cones: the driver braked when a light came on, and the distance was taped from the light to where the car stopped. The formula adds the distance covered while reacting (t_r, in seconds) to the braking distance at a steady slowing of a (in m/s²); the 3.6 turns km/h into m/s.',
      answers: [
        { id: 'd80', name: 'Stopping distance at 80 km/h', unit: 'm', kind: 'y_at', a: 80 },
        { id: 'd100', name: 'Stopping distance at 100 km/h', unit: 'm', kind: 'y_at', a: 100 },
        { id: 'd120', name: 'Stopping distance at 120 km/h', unit: 'm', kind: 'y_at', a: 120 },
        { id: 'tr', name: 'Driver’s reaction time', unit: 's', kind: 'expr', formula: 't_r' },
        { id: 'dec', name: 'Slowing while braking', unit: 'm/s²', kind: 'expr', formula: 'a' }
      ],
      plain: 'At 80 km/h this car needs about {d80|0} m to stop, and at 100 km/h about {d100|0} m: going 25% faster needs about {=(d100/d80-1)*100|0}% more road. The driver took about {tr|1} s to react, and the brakes slowed the car by about {dec|1} m/s². On a wet road the brakes slow the car less, so the distances are longer.'
    },
    {
      id: 'concrete', title: 'Concrete strength gain', mark: '▣',
      blurb: 'Cube test results at 3, 7, 14 and 28 days for an M25 mix, to predict the strength later.',
      x: { sym: 't', name: 'Age of the concrete', unit: 'days' }, y: { sym: 'f', name: 'Cube compressive strength', unit: 'N/mm²' },
      data: '3 12.6\n3 14.6\n3 13.6\n7 21.3\n7 22.7\n7 23.2\n14 31.0\n14 28.7\n14 30.1\n28 30.4\n28 33.4\n28 33.7',
      model: 'sat', compare: ['sat', 'log', 'decay', 'power'], xFromZero: true, yFromZero: true,
      note: 'Three 150 mm cubes from the same pour were crushed at each age, as in IS 516. The saturation curve f = M·t/(K + t) is the usual form for strength gain with age (as in ACI 209).',
      answers: [
        { id: 'f28', name: 'Strength at 28 days', unit: 'N/mm²', kind: 'y_at', a: 28 },
        { id: 'f56', name: 'Strength at 56 days', unit: 'N/mm²', kind: 'y_at', a: 56 },
        { id: 'f90', name: 'Strength at 90 days', unit: 'N/mm²', kind: 'y_at', a: 90 },
        { id: 'd25', name: 'Age when it reaches 25 N/mm²', unit: 'days', kind: 'x_at', a: 25 }
      ],
      plain: 'The concrete should reach about {f56|1} N/mm² at 56 days and {f90|1} N/mm² at 90 days, gaining more and more slowly. It passed 25 N/mm², the M25 grade strength, at about day {d25|0}. At 28 days the curve gives {f28|1} N/mm², {?f28-31.6|above|below} the target mean strength of 31.6 N/mm² for an M25 mix (IS 10262).'
    },
    {
      id: 'fertiliser', title: 'Best fertiliser dose', mark: '🌾',
      blurb: 'Paddy yield from field plots given different doses of nitrogen, to find the dose that pays best.',
      x: { sym: 'N', name: 'Nitrogen applied', unit: 'kg/ha' }, y: { sym: 'Y', name: 'Grain yield', unit: 't/ha' },
      data: '0 2.92\n0 3.13\n30 3.77\n30 3.93\n60 4.52\n60 4.26\n90 4.73\n90 4.74\n120 4.88\n120 4.79\n150 4.72\n150 4.89',
      model: 'quad', compare: ['quad', 'decay', 'cubic', 'line'], yFromZero: true,
      note: 'Two plots for each dose, in the same field and season. The quadratic response curve is the usual model for fertiliser trials. The cost-based dose uses example prices: urea at ₹266.50 a 45 kg bag (₹12.90 per kg of nitrogen, as urea is 46% nitrogen) and paddy at ₹23 a kilogram (₹23,000 a tonne), so the curve’s slope must stay above 12.90/23,000 = 0.00056 t per kg.',
      answers: [
        { id: 'nmax', name: 'Dose for the highest yield', unit: 'kg/ha', kind: 'max' },
        { id: 'ymax', name: 'Highest yield', unit: 't/ha', kind: 'maxy' },
        { id: 'neco', name: 'Dose that pays best, at the example prices', unit: 'kg/ha', kind: 'expr', formula: '(0.00056 - b)/(2*c)' },
        { id: 'yeco', name: 'Yield at no nitrogen', unit: 't/ha', kind: 'y_at', a: 0 }
      ],
      plain: 'The yield is highest, about {ymax|2} t/ha, at about {nmax|0} kg of nitrogen per hectare. Counting the cost, the best dose is a little lower, about {neco|0} kg/ha, which is about {=neco/0.46|0} kg of urea per hectare: above that, each extra kilogram of nitrogen adds less paddy than it costs.'
    },
    {
      id: 'solar', title: 'Solar panel output through the day', mark: '☀',
      blurb: 'Hourly power readings from a 3 kW rooftop system, to the units it made in the day.',
      x: { sym: 't', name: 'Time of day', unit: 'hour' }, y: { sym: 'P', name: 'Power from the inverter', unit: 'kW' },
      data: '7 0.16\n8 0.46\n9 0.80\n10 1.28\n11 1.96\n12 2.31\n13 2.13\n14 1.76\n15 1.25\n16 0.65\n17 0.28\n18 0.12',
      model: 'gauss', compare: ['gauss', 'gaussc', 'lorentz', 'quad'], yFromZero: true,
      note: 'Readings from the inverter’s app on the hour, on a clear December day. The area under the curve is the energy made: kW times hours gives kWh, or units.',
      answers: [
        { id: 'units', name: 'Energy made in the day', unit: 'kWh (units)', kind: 'expr', formula: 'A*σ*sqrt(2*pi)' },
        { id: 'peak', name: 'Highest power', unit: 'kW', kind: 'expr', formula: 'A' },
        { id: 'tpeak', name: 'Time of the highest power', unit: 'hour', kind: 'expr', formula: 'μ' }
      ],
      plain: 'The panels made about {units|1} units (kWh) today, very probably between {units.lo|1} and {units.hi|1}. Output peaked at about {peak|2} kW around {tpeak|time}. At ₹6.40 a unit, that is about ₹{=units*6.4|0} of electricity, or about {=units/3|1} units for each kilowatt of panels.'
    },
    {
      id: 'tank', title: 'When will the tank be empty?', mark: '💧',
      blurb: 'Water level in an overhead tank every 5 minutes while it drains, to predict when it runs dry.',
      x: { sym: 't', name: 'Time since the first reading', unit: 'min' }, y: { sym: 'h', name: 'Water level above the outlet', unit: 'cm' },
      data: '0 93\n5 75\n10 59\n15 47\n20 36\n25 24\n30 16\n35 10',
      model: 'custom', formula: 'h_0*(1 - t/t_e)^2', compare: ['line', 'quad', 'decay'], xFromZero: true, yFromZero: true, extendTo: 50,
      note: 'Read from a scale marked on the side of a 1000 litre tank. Water drains faster when the tank is full, so the level follows h = h₀(1 − t/t_e)², where t_e is the time when the tank is empty (Torricelli’s law).',
      answers: [
        { id: 'te', name: 'Time when the tank is empty', unit: 'min', kind: 'expr', formula: 't_e' },
        { id: 'h45', name: 'Level after 45 minutes', unit: 'cm', kind: 'y_at', a: 45 }
      ],
      plain: 'The tank should run dry about {te|0} minutes after the first reading, very probably between {te.lo|0} and {te.hi|0} minutes. The level falls more slowly as the tank empties, because shallow water pushes out more gently, so a straight line through the first readings would give too early a time.'
    },
    {
      id: 'custom', title: 'Your own data', mark: '+',
      blurb: 'Start with an empty table and fit any model to your own readings.',
      x: { sym: 'x', name: '', unit: '' }, y: { sym: 'y', name: '', unit: '' },
      data: '', model: 'line', compare: [], answers: [], plain: ''
    }
  ];
  if (typeof module !== 'undefined' && module.exports) module.exports = T; else root.FLTemplates = T;
})(typeof self !== 'undefined' ? self : this);
