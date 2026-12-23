// Word Spies words, sorted so every board can be dealt on purpose:
//   themes  easy to link with each other (each board gets a few small clusters)
//   double  more than one meaning: great clues, and great traps
//   loners  everyone knows them, but they're hard to tie to anything
const w = (s) => s.trim().split(/\s+/);
module.exports = {
  themes: {
    sea: w('anchor whale ship shark pirate island octopus dolphin coral sail harbor submarine lighthouse mermaid'),
    space: w('moon rocket planet comet satellite galaxy astronaut telescope alien orbit meteor eclipse'),
    kitchen: w('oven knife kettle spoon fridge plate recipe toaster chef apron blender napkin'),
    sweet: w('honey chocolate cake candy sugar cookie syrup donut caramel cupcake marshmallow pudding'),
    fruit: w('apple banana cherry grape lemon mango coconut pineapple peach avocado watermelon olive'),
    farm: w('cow tractor barn sheep hay goat chicken scarecrow pig wheat rooster shepherd'),
    jungle: w('tiger monkey vine parrot gorilla snake elephant waterfall leopard explorer panther bamboo'),
    winter: w('snow ice scarf penguin sled igloo glacier mitten blizzard ski icicle reindeer'),
    castle: w('king knight dragon tower queen sword throne moat prince shield dungeon jester'),
    spooky: w('ghost witch vampire skeleton pumpkin zombie coffin werewolf haunted cobweb cauldron graveyard'),
    music: w('piano guitar violin trumpet choir concert flute melody orchestra microphone saxophone karaoke'),
    school: w('teacher homework chalk library exam pencil classroom textbook backpack detention blackboard professor'),
    hospital: w('doctor nurse bandage ambulance surgeon medicine syringe vaccine wheelchair stethoscope patient thermometer'),
    travel: w('airport passport suitcase hotel map tourist airplane luggage compass visa souvenir hostel'),
    wild: w('lion giraffe zebra safari camel hyena cheetah rhino kangaroo wolf bear fox'),
    sport: w('goal referee stadium trophy tennis marathon coach helmet medal cricket wrestling racket'),
    weather: w('storm thunder rainbow cloud umbrella tornado lightning fog hurricane drizzle sunshine frost'),
    crime: w('detective thief prison handcuffs evidence jury alibi lawyer robbery fingerprint ransom sheriff'),
    party: w('balloon confetti candle disco cocktail birthday costume fireworks invitation piñata champagne dance'),
    money: w('wallet coin tax salary casino treasure banker auction diamond millionaire receipt gold'),
    beach: w('sand towel sunglasses surfboard bikini lifeguard seashell hammock flipflop sandcastle crab sunburn'),
    circus: w('clown juggler acrobat magician tent popcorn trapeze unicycle ringmaster cannonball tightrope puppet'),
    garden: w('flower butterfly fountain lawn seed bee gnome shovel tulip hedge greenhouse caterpillar'),
    build: w('hammer brick ladder crane drill cement scaffold carpenter plumber architect toolbox bulldozer'),
    screen: w('actor camera popstar director oscar script stunt sequel trailer cartoon villain superhero'),
    computer: w('robot laptop password website keyboard hacker download printer email software headphones battery'),
  },
  double: w(`bat bank spring bark bow bolt organ seal match pitcher trunk nail palm park pen pilot pipe pool pound press pupil ring
    rock ruler scale screen shell note star stamp stick tie toast tap trip wave yard bar bill block board bug buckle cap card cast
    cell change charge check chest chip club cold court cross current date deck diamond draft duck fan fair file fly foot fork
    glass hook horn iron jam key kid king lap leaf letter light lock log lead mint model mole mouse mug net nut log paste
    pitch plant plot point port present punch racket record root row rose sentence set shot sink slip sole spell spot square
    staff stall stock strike suit swing table tank tick tip track turkey watch web will wing yarn band bass bridge brush button
    draw drum engine field fire ground hand head heart jet line march mark mass max mine page pass pitch plate rash ring sub`)
    .filter(x => !['max', 'sub', 'log'].includes(x)),
  loners: w(`carpet mirror tunnel pyramid spider candle blanket elevator onion statue mustache pillow fossil echo pepper zipper
    whistle sofa volcano ketchup tattoo wedding siren jacket feather shadow helicopter parachute noodle cactus ninja dentist
    bubble balcony potato mosquito yoga trampoline barber magnet necklace museum snail perfume lipstick diary bicycle desert
    freckle thumb sausage tractor passport cheese calendar beard maze puzzle curtain dinosaur velvet garlic telephone igloo
    secret silence tuesday twin luck nightmare yesterday gravity century accident gossip shortcut allergy hiccup rumour nap
    traffic salad ribbon sponge bruise crumb static fever mustard ladder penguin mud dust smoke corner knot rust echo`),
};
