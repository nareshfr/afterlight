'use strict';

// Slashes separate spellings of the same answer. Pipes separate distinct answers.
const checkpointAnswers = text => text.split('|').map(group => group.split('/'));

const categoryDistractors = [
  'January|Winter', 'Monday|Spring', 'August|Rain', 'Left|Above',
  'Moon|Pluto', 'Joker|Ace', 'Dice|Checker', 'Brown|Pink',
  'Caspian|Mediterranean', 'Iron|Copper', 'Yellow|Magenta',
  'Rectangle with unequal adjacent sides|Regular hexagon', 'Ace|Ten',
  'B|F', 'Litre|Newton', 'Full moon|New moon'
];
const categoryQuestions = [
  ['day of the week', 'Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday', 'Name a day found in a typical Saturday–Sunday weekend.', 'Saturday|Sunday', 'Think of a weekly calendar.', 0],
  ['month of the year', 'January|February|March|April|May|June|July|August|September|October|November|December', 'Name a month with exactly 30 days.', 'April|June|September|November', 'Think of a yearly calendar.', 0],
  ['season in the four-season model', 'Spring|Summer|Autumn/Fall|Winter', 'Name a season starting with S.', 'Spring|Summer', 'Think of how the year is divided by weather.', 0],
  ['main compass direction (one of the four cardinal points)', 'North/N|East/E|South/S|West/W', 'Name the opposite direction.', '@opposite', 'Think of the four points on a basic compass.', 0],
  ['planet in our solar system', 'Mercury|Venus|Earth|Mars|Jupiter|Saturn|Uranus|Neptune', 'Name one of the four outer planets (beyond the asteroid belt).', 'Jupiter|Saturn|Uranus|Neptune', 'Earth is one of eight official planets.', 0],
  ['suit in a standard 52-card deck', 'Hearts/Heart|Diamonds/Diamond|Clubs/Club|Spades/Spade', 'Name the other suit of the same color.', '@suit', 'Two suits are normally red and two black.', 0],
  ['type of chess piece', 'King|Queen|Rook/Castle|Bishop|Knight|Pawn', 'Name a piece that can move any number of squares along a diagonal.', 'Bishop|Queen', 'Think of a chess set at the start of a game.', 1],
  ['traditional rainbow color (one of the seven)', 'Red|Orange|Yellow|Green|Blue|Indigo|Violet', 'Name one starting with a vowel.', 'Orange|Indigo', 'Think of a prism splitting white light.', 1],
  ['ocean in the five-ocean model', 'Pacific/Pacific Ocean|Atlantic/Atlantic Ocean|Indian/Indian Ocean|Southern/Southern Ocean/Antarctic/Antarctic Ocean|Arctic/Arctic Ocean', 'Name an ocean whose name starts with A (using Southern, rather than Antarctic).', 'Atlantic|Arctic', 'The Arctic and Southern are counted separately.', 1],
  ['medal color awarded at the Olympics', 'Gold|Silver|Bronze', 'What place earns bronze?', 'Third/3/3rd', 'Think of the podium.', 0],
  ['primary color of light in the RGB model', 'Red|Green|Blue', 'What color do red and green light make at equal full intensity?', 'Yellow', 'Check the initials in the question.', 1],
  ['regular polygon with three, four or five sides', 'Equilateral triangle/Regular triangle|Square/Regular quadrilateral|Regular pentagon', 'How many degrees are in each corner of a square?', '90/90 degrees/Ninety', 'A regular polygon has equal sides and equal angles.', 1],
  ['face card in a standard 52-card deck', 'Jack/Knave|Queen|King', 'Which face card traditionally ranks just below a queen?', 'Jack/Knave', 'There are three ranks with portraits.', 1],
  ['standard Roman numeral symbol', 'I|V|X|L|C|D|M', 'Give the single Roman numeral symbol for 50.', 'L', 'These are letters standing for numbers.', 2],
  ['SI base unit (give its name in English)', 'Metre/Meter|Kilogram|Second|Ampere/Amp|Kelvin|Mole|Candela', 'Name the SI base unit for amount of substance.', 'Mole/mol', 'Time, length and mass each have one.', 2],
  ['named phase when the Moon has exactly one half of its visible disk illuminated', 'First quarter/First quarter moon|Third quarter/Last quarter/Third quarter moon/Last quarter moon', 'Name the phase when its visible disk is fully lit.', 'Full moon/Full', 'It happens twice per cycle, about a week before and after a full moon.', 2]
].map(([category, answers, bonus, extra, hint, difficulty], index) => ({
  kind:'category', difficulty, prompt:'Name a '+category+'.', answers:checkpointAnswers(answers),
  distractors:categoryDistractors[index].split('|'), bonus, extra, hint
}));
// Fix articles independently of validation.
for (const question of categoryQuestions) {
  question.prompt = question.prompt.replace(/^Name a (ocean|SI\b)/, 'Name an $1');
}

const estimateQuestions = [
  ['How long is a marathon?', 'km', 42.195, 2, 8, 'It is a little over 40 km.', 'Which is longer, a marathon or 25 miles?', 'Marathon/A marathon', 1],
  ['How tall was the Eiffel Tower after the 2022 antenna installation?', 'm', 330, 25, 85, 'It is taller than 250 m.', 'Which city is it in?', 'Paris', 1],
  ['What is the average distance from Earth to the Moon?', 'km', 384400, 40000, 115000, 'Think hundreds of thousands of kilometers.', 'What do we call the Moon when its visible disk is fully illuminated?', 'Full moon/Full', 2],
  ['At sea level, about what temperature does pure water boil?', '°C', 100, 5, 20, 'A Celsius reading in the low hundreds.', 'What is its freezing point in °C?', '0/Zero/0°C/0 °C', 0],
  ['How many keys does a standard full-size modern piano have?', 'keys', 88, 4, 18, 'It has more than 70 keys.', 'What color are most of its keys?', 'White', 1],
  ['How long is an Olympic competition swimming pool?', 'm', 50, 4, 15, 'It is twice the usual 25 m short-course length.', 'How many lengths make 200 m?', '4/Four', 0],
  ['How high is the top of a regulation basketball rim above the court?', 'm', 3.048, 0.2, 0.8, 'A standing adult usually cannot reach it.', 'How many points is a made free throw worth?', '1/One', 0],
  ['How far does light travel in a vacuum in one second?', 'km', 299792.458, 30000, 100000, 'The distance is in the hundreds of thousands of kilometers.', 'Does sound travel in a perfect vacuum? Answer yes or no.', 'No', 2],
  ['Approximately how long does Earth take to orbit the Sun once?', 'days', 365.25, 7, 45, 'Think of a calendar year.', 'How many days are in a Gregorian leap year?', '366/Three hundred sixty-six/Three hundred and sixty-six', 0],
  ['What is the nominal lap distance of a standard Olympic long-track speed skating oval?', 'm', 400, 35, 120, 'Its nominal lap distance matches a standard outdoor running track.', 'What hard frozen substance covers the track?', 'Ice', 2],
  ['What is the standard mass of the shot in the Olympic men’s shot put?', 'kg', 7.26, 0.75, 2.5, 'It is heavier than 5 kg.', 'What is the event called?', 'Shot put/The shot put', 2],
  ['Approximately how wide is Earth at its equator?', 'km', 12756, 1600, 4500, 'The equator is about 40,000 km around.', 'What is the imaginary line at zero degrees latitude called?', 'Equator/The equator', 2],
  ['About how long does a lunar phase cycle last, from new moon to new moon?', 'days', 29.53, 2.5, 8, 'It takes about one month.', 'What phase is opposite the new moon in the cycle?', 'Full moon/Full', 1],
  ['How many squares are on a standard chessboard?', 'squares', 64, 3, 16, 'A standard board has the same number of rows and columns, fewer than ten each.', 'How many pawns does a player start with?', '8/Eight', 0]
].map(([prompt, unit, target, full, partial, hint, bonus, extra, difficulty]) => ({
  kind:'estimate', difficulty, prompt, unit, target, full, partial, hint, bonus, extra
}));

// Each clue makes a familiar word or phrase in the specified order.
const connectionQuestions = [
  ['after', 'rain · cross · long', 'Bow', 'Gift wrapping', 'Coat|Road', 'What sport uses a bow and arrows?', 'Archery', 0],
  ['before', 'ball · man · flake', 'Snow', 'Winter precipitation', 'Base|Moon', 'What sport uses a snowboard?', 'Snowboarding/Snowboard', 0],
  ['before', 'light · beam · rise', 'Sun', 'The star nearest Earth', 'Head|Day', 'What do we call the moment the Sun appears above the horizon in the morning?', 'Sunrise/Dawn', 0],
  ['after', 'bed · bath · class', 'Room', 'Part of a building', 'House|Hall', 'Name the room where meals are usually cooked.', 'Kitchen', 0],
  ['before', 'board · hole · chain', 'Key', 'Something you turn in a lock', 'Door|Lock', 'What instrument named in the first clue is used to type?', 'Keyboard/A keyboard', 0],
  ['after', 'star · sword · gold', 'Fish', 'An aquatic animal', 'Bird|Stone', 'What body part helps most fish breathe underwater?', 'Gills/Gill', 0],
  ['before', 'cake · pipe · handle', 'Pan', 'Something you cook in', 'Pot|Cup', 'What utensil often flips a pancake?', 'Spatula/Turner', 1],
  ['after', 'foot · basket · snow', 'Ball', 'A round object', 'Board|Shoe', 'What sport uses a net and hoop?', 'Basketball', 0],
  ['before', 'fly · proof · works', 'Fire', 'It gives off heat and light', 'Water|Wind', 'What is the common word for fire’s visible, glowing gas?', 'Flame/Flames', 1],
  ['after', 'news · wall · sand', 'Paper', 'Something a printer uses', 'Board|Glass', 'Which clue makes the word for an abrasive used on wood?', 'Sand/Sandpaper', 1],
  ['before', 'drop · ring · drum', 'Ear', 'Part of the body', 'Bell|Eye', 'How many ears does a person usually have?', '2/Two', 1],
  ['after', 'light · watch · town', 'Tower', 'A tall structure', 'House|Clock', 'What do you call a person tasked with keeping watch from a watchtower?', 'Lookout/Guard/Sentry/Watchman/Watcher', 2],
  ['before', 'work · chip · shed', 'Wood', 'A material from trees', 'School|Tool', 'What is the trade of building and repairing things with wood called?', 'Carpentry/Woodworking/Joinery', 2],
  ['after', 'cow · door · hand', 'Bell', 'It can ring', 'Knob|Horn', 'What is the part that strikes a traditional bell from inside called?', 'Clapper/Clapper tongue', 2],
  ['before', 'box · horn · lace', 'Shoe', 'Something you wear on your foot', 'Boot|Dance', 'What do we call the bottom surface of a shoe?', 'Sole/The sole/Outsole', 2]
].map(([side, clues, answer, hint, distractors, bonus, extra, difficulty]) => ({
  kind:'connection', difficulty, prompt:'What word goes '+side+' each clue?', clues,
  answers:[[answer]], hint, options:[answer,...distractors.split('|')], bonus, extra
}));

const sequenceQuestions = [
  ['Add the same amount each time.', '4 · 7 · 10 · 13', '16|15|17|19', 'The gap from 4 to 7 is 3.', 'What follows your answer?', '19/Nineteen', 0],
  ['Repeat the three-color cycle.', 'Red · Blue · Green · Red · Blue', 'Green|Yellow|Blue|Red', 'Look at the first three colors.', 'Which color is first in the cycle?', 'Red', 0],
  ['Move forward one day at each step.', 'Friday · Saturday · Sunday', 'Monday|Tuesday|Thursday|Saturday', 'The sequence crosses into a new week.', 'Which day follows your answer?', 'Tuesday', 0],
  ['Double each number.', '3 · 6 · 12 · 24', '48|36|42|54', 'Two groups of 24.', 'What is the first number in the sequence greater than 50?', '96/Ninety-six', 0],
  ['Alternate adding 2 and adding 5.', '1 · 3 · 8 · 10 · 15', '17|20|18|22', 'The next jump is the shorter one.', 'What follows your answer?', '22/Twenty-two', 1],
  ['Move backward through the alphabet, skipping one letter each time.', 'Z · X · V · T', 'R|Q|S|P', 'Skip S after T.', 'What letter follows your answer in this pattern?', 'P', 1],
  ['Use consecutive square numbers.', '4 · 9 · 16 · 25', '36|30|35|49', 'The displayed run starts with 2 × 2.', 'What follows your answer?', '49/Forty-nine', 1],
  ['Subtract one more each time.', '26 · 24 · 21 · 17 · 12', '6|7|8|5', 'The jumps so far are −2, −3, −4 and −5.', 'How much must be subtracted after your answer?', '7/Seven', 2],
  ['Make each number the sum of the previous two.', '2 · 5 · 7 · 12 · 19', '31|26|30|38', 'Add 12 and 19.', 'What follows your answer?', '50/Fifty', 2],
  ['Skip one more alphabet letter on each step.', 'A · C · F · J · O', 'U|T|V|W', 'The last jump advanced five places.', 'How many places does the final jump shown in your solution advance?', '6/Six', 2]
].map(([rule, clues, options, hint, bonus, extra, difficulty]) => ({
  kind:'sequence', difficulty, prompt:'What comes next? '+rule, clues,
  options:options.split('|'), answers:[[options.split('|')[0]]], hint, bonus, extra
}));

const oddSignalQuestions = [
  ['Which one is not a bird?', 'Bat|Penguin|Owl|Ostrich', 'Not every creature that flies is a bird.', 'What class of animal is the odd one out?', 'Mammal/A mammal', 0],
  ['Which one is not a direction?', 'Upwind speed|North|West|Southeast', 'Look for a quantity rather than a heading.', 'What main direction lies between northeast and southeast?', 'East/E', 0],
  ['Which one is not a unit of length?', 'Kilogram|Centimeter|Kilometer|Millimeter', 'One measures mass.', 'How many centimeters make one meter?', '100/One hundred', 0],
  ['Which shape has an odd number of sides?', 'Pentagon|Square|Hexagon|Octagon', 'Count the sides and look for a number that cannot be split evenly in two.', 'How many sides does the odd shape have?', '5/Five', 0],
  ['Which is not one of the five named oceans?', 'Caspian Sea|Arctic Ocean|Indian Ocean|Atlantic Ocean', 'One is a large inland body of water.', 'Which of the five oceans is the largest?', 'Pacific/Pacific Ocean/The Pacific', 0],
  ['Which planet does not have a ring system?', 'Earth|Saturn|Jupiter|Uranus', 'One is an inner rocky planet.', 'What is that planet’s natural satellite commonly called?', 'Moon/The Moon/Luna', 1],
  ['Which instrument does not make sound with vibrating strings?', 'Clarinet|Cello|Violin|Harp', 'One uses a reed.', 'What family does the clarinet belong to?', 'Woodwind/Woodwinds/A woodwind', 1],
  ['Which word contains no vowel from A, E, I, O or U?', 'Rhythm|Tonic|Signal|Tempo', 'Y is outside the specified set.', 'Which letter provides the vowel sound in the odd word?', 'Y', 1],
  ['Which measurement cannot be converted to watts?', 'Joules|Kilowatts|Megawatts|Milliwatts', 'One measures energy rather than power.', 'What is the SI unit for power?', 'Watt/Watts/W', 2],
  ['Which number is not prime?', '91|89|83|97', 'One is divisible by seven.', 'What other prime factor does that number have?', '13/Thirteen', 2]
].map(([prompt, options, hint, bonus, extra, difficulty]) => ({
  kind:'odd', difficulty, prompt,
  options:options.split('|'), answers:[[options.split('|')[0]]], hint, bonus, extra
}));

// Items are authored in solution order and shuffled only for display.
const routeOrderQuestions = [
  ['Order the metric lengths from shortest to longest.', 'Millimeter|Centimeter|Meter|Kilometer', 'What prefix means one thousand?', 'Kilo', 0],
  ['Order these stops from earliest to latest on a 24-hour clock.', '05:40|09:10|13:05|21:50', 'Which stop is closest to midnight on the following day?', '21:50/2150', 0],
  ['Order the planets from nearest to farthest from the Sun.', 'Mercury|Venus|Earth|Mars', 'Which planet comes just after Mars moving outward?', 'Jupiter', 0],
  ['Order these weekdays starting with Monday.', 'Monday|Wednesday|Friday|Sunday', 'Which day comes just before Friday?', 'Thursday', 0],
  ['Order these fractions from smallest to largest.', '1/8|1/4|1/2|3/4', 'What decimal sits halfway between 1/4 and 3/4?', 'Half/One half/0.5/50%', 1],
  ['Follow these repeating route codes from the lowest number to the highest.', 'A-02|A-09|B-14|B-23', 'What is the gap between stop 14 and stop 23?', '9/Nine', 0],
  ['Order the life stages of a butterfly from earliest to latest.', 'Egg|Caterpillar|Pupa|Adult', 'What other name is used for a caterpillar in this life cycle?', 'Larva/Larvae', 1],
  ['Order these Celsius readings from coldest to warmest.', '−20 °C|−5 °C|4 °C|18 °C', 'Which reading is closest to the freezing point of pure water?', '4/4 °C/4°C/Four', 1],
  ['Order the distances from shortest to longest.', '90 cm|1 m|120 cm|0.002 km', 'How many meters is 0.002 km?', '2/Two/2 m', 2],
  ['Order these times from shortest to longest.', '45 s|0.9 min|75 s|0.025 h', 'How many seconds is 0.025 hours?', '90/Ninety/90 s', 2]
].map(([prompt, items, bonus, extra, difficulty]) => ({
  kind:'order', difficulty, prompt, items:items.split('|'), hint:'First: '+items.split('|')[0]+'.',
  bonus, extra
}));

const checkpointGames = [
  {name:'Category Relay', intro:'Name something that fits a category.', questions:categoryQuestions},
  {name:'Signal Sequence', intro:'Read the pattern and select the next item.', questions:sequenceQuestions},
  {name:'Precision Estimate', intro:'Get close to a number. Closer earns more.', questions:estimateQuestions},
  {name:'Odd Signal', intro:'Pick the item that breaks the rule.', questions:oddSignalQuestions},
  {name:'Connection', intro:'Find the word that links three clues.', questions:connectionQuestions},
  {name:'Route Order', intro:'Select four items in the requested order.', questions:routeOrderQuestions},
];
