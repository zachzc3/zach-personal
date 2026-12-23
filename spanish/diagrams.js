/* Spanish by topic: labelled pictures for packs that have a place to point at.
   Each label: [text shown, card word it opens, label x, label y, point x, point y] */
(function(){
const W = 1000, H = 460;
const pill = (t, es, x, y, px, py) => {
  const w = Math.round(t.length * 11 + 28);
  const line = px == null ? "" : `<line class="lead" x1="${x}" y1="${y}" x2="${px}" y2="${py}"/><circle class="dot" cx="${px}" cy="${py}" r="5"/>`;
  return `${line}<g class="lbl" tabindex="0" role="button" data-es="${es}" aria-label="${t}"><rect x="${x - w/2}" y="${y - 17}" width="${w}" height="34" rx="17"/><text x="${x}" y="${y + 7}">${t}</text></g>`;
};
const players = (list, cls) => list.map(([x, y]) => cls === "x"
  ? `<path class="px" d="M${x-9} ${y-9}L${x+9} ${y+9}M${x+9} ${y-9}L${x-9} ${y+9}"/>`
  : `<circle class="po" cx="${x}" cy="${y}" r="11"/>`).join("");

const football = () => {
  let yl = "";
  const nums = ["10","20","30","40","50","40","30","20","10"];
  for (let i = 0; i <= 10; i++) { const x = 90 + i * 82; yl += `<line class="yl" x1="${x}" y1="0" x2="${x}" y2="${H}"/>`; }
  nums.forEach((n, i) => yl += `<text class="num" x="${172 + i * 82}" y="${H - 14}">${n}</text>`);
  return `<rect class="turf" width="${W}" height="${H}"/>
  <rect class="ez" width="90" height="${H}"/><rect class="ez" x="910" width="90" height="${H}"/>
  ${yl}
  <text class="eztext" transform="translate(52 ${H/2}) rotate(-90)">ZONA DE ANOTACIÓN</text>
  <text class="eztext" transform="translate(948 ${H/2}) rotate(90)">ZONA DE ANOTACIÓN</text>
  <line class="los" x1="522" y1="44" x2="522" y2="${H - 40}"/>
  ${players([[505,70],[505,195],[505,217],[505,240],[505,262],[505,285],[505,318],[455,240],[405,276],[505,400]], "o")}
  ${players([[545,205],[545,228],[545,252],[545,275],[612,170],[612,240],[612,310],[562,70],[562,400],[742,150],[742,330]], "x")}
  ${pill("receptor abierto","receptor abierto",230,70,494,70)}
  ${pill("línea ofensiva","línea ofensiva",230,160,494,195)}
  ${pill("mariscal de campo","mariscal de campo",230,222,444,238)}
  ${pill("corredor","corredor",230,290,394,278)}
  ${pill("ala cerrada","ala cerrada",230,350,494,320)}
  ${pill("receptor abierto","receptor abierto",230,410,494,400)}
  ${pill("línea de golpeo","línea de golpeo",522,24)}
  ${pill("esquinero","esquinero",820,70,575,70)}
  ${pill("apoyador","apoyador",820,130,624,168)}
  ${pill("línea defensiva","línea defensiva",820,205,558,214)}
  ${pill("profundo","profundo",820,290,752,322)}
  ${pill("yarda","yarda",500,435,500,412)}`;
};

const soccer = () => `<rect class="turf" width="${W}" height="${H}"/>
  <rect class="stripe" x="0" width="125" height="${H}"/><rect class="stripe" x="250" width="125" height="${H}"/><rect class="stripe" x="500" width="125" height="${H}"/><rect class="stripe" x="750" width="125" height="${H}"/>
  <g class="chalk"><rect x="6" y="6" width="988" height="448"/><line x1="500" y1="6" x2="500" y2="454"/><circle cx="500" cy="230" r="62"/>
  <rect x="6" y="100" width="150" height="260"/><rect x="6" y="170" width="56" height="120"/>
  <rect x="844" y="100" width="150" height="260"/><rect x="938" y="170" width="56" height="120"/>
  <path d="M994 30 A24 24 0 0 1 970 6"/></g>
  <line class="goal" x1="3" y1="198" x2="3" y2="262"/><line class="goal" x1="997" y1="198" x2="997" y2="262"/>
  <circle class="spot" cx="112" cy="230" r="4"/><circle class="spot" cx="888" cy="230" r="4"/>
  ${players([[36,230],[185,80],[185,180],[185,280],[185,380],[320,130],[320,230],[320,330],[465,110],[465,230],[465,350]], "o")}
  ${pill("portero","portero",60,436)}
  ${pill("defensas","defensa",185,436)}
  ${pill("mediocampistas","mediocampista",320,436)}
  ${pill("delanteros","delantero",480,436)}
  ${pill("medio campo","medio campo",590,30,500,60)}
  ${pill("área","área",760,130,846,150)}
  ${pill("punto penal","punto penal",770,300,884,234)}
  ${pill("portería","portería",880,400,993,258)}
  ${pill("tiro de esquina","tiro de esquina",820,40,984,16)}`;

const basketball = () => `<rect class="wood" width="${W}" height="${H}"/>
  <g class="chalk dark"><rect x="40" y="10" width="954" height="440"/><path d="M40 160 A70 70 0 0 1 40 300"/>
  <rect class="paint" x="770" y="165" width="224" height="130"/><path d="M770 165 A65 65 0 0 0 770 295"/>
  <path d="M994 40 L688 40 A300 300 0 0 0 688 420 L994 420"/></g>
  <line class="board" x1="948" y1="196" x2="948" y2="264"/><circle class="rim" cx="928" cy="230" r="13"/>
  ${players([[520,230],[640,112],[800,312],[640,348]], "o")}
  ${pill("cancha","cancha",200,230)}
  ${pill("base","base",520,188,520,218)}
  ${pill("alero","alero",640,74,640,100)}
  ${pill("pívot","pívot",720,385,792,320)}
  ${pill("línea de tres puntos","línea de tres puntos",420,40,686,52)}
  ${pill("línea de tiro libre","línea de tiro libre",635,262,770,250)}
  ${pill("pintura","pintura",860,200)}
  ${pill("tablero","tablero",880,120,948,198)}
  ${pill("canasta","canasta",880,340,926,244)}`;

const baseball = () => `<rect class="turf" width="${W}" height="${H}"/>
  <path class="dirt" d="M500 455 L330 290 Q500 60 670 290 Z"/>
  <path class="grass2" d="M500 400 L385 290 L500 175 L615 290 Z"/>
  <g class="chalk"><line x1="500" y1="440" x2="40" y2="-20"/><line x1="500" y1="440" x2="960" y2="-20"/></g>
  <circle class="mound" cx="500" cy="300" r="18"/>
  <rect class="bag" x="491" y="421" width="18" height="18" transform="rotate(45 500 430)"/>
  <rect class="bag" x="608" y="281" width="16" height="16" transform="rotate(45 616 289)"/>
  <rect class="bag" x="492" y="166" width="16" height="16" transform="rotate(45 500 174)"/>
  <rect class="bag" x="376" y="281" width="16" height="16" transform="rotate(45 384 289)"/>
  ${players([[500,300],[425,215],[470,425],[220,140],[500,70],[780,140]], "o")}
  ${pill("jardín izquierdo","jardín izquierdo",220,100,220,128)}
  ${pill("jardín central","jardín central",500,30,500,58)}
  ${pill("jardín derecho","jardín derecho",780,100,780,128)}
  ${pill("segunda base","segunda base",640,175,512,174)}
  ${pill("primera base","primera base",760,300,628,289)}
  ${pill("tercera base","tercera base",240,300,372,289)}
  ${pill("campocorto","campocorto",310,215,413,215)}
  ${pill("loma","loma",640,345,516,306)}
  ${pill("pícher","pícher",370,345,488,302)}
  ${pill("home","home",620,430,514,430)}
  ${pill("bateador","bateador",360,430,458,425)}`;

const home = () => {
  const room = (x, y, w, h, t, es, cls) => `<rect class="room ${cls||""}" x="${x}" y="${y}" width="${w}" height="${h}"/>${pill(t, es, x + w/2, y + 34)}`;
  const thing = (e, t, es, x, y) => `<g class="obj" data-es="${es}"><text class="emo" x="${x}" y="${y}">${e}</text></g>${pill(t, es, x, y + 40)}`;
  return `<rect class="floor" width="${W}" height="${H}"/>
  ${room(8,8,410,292,"sala","sala")}
  ${room(8,300,410,152,"balcón","balcón","out")}
  ${room(418,8,262,212,"cocina","cocina")}
  ${room(418,220,262,232,"comedor","comedor")}
  ${room(680,8,312,272,"recámara","recámara")}
  ${room(680,280,312,172,"baño","baño")}
  ${thing("🛋️","sillón","sillón",130,170)}
  ${thing("📺","tele","tele",310,170)}
  ${thing("🛌","cama","cama",836,165)}
  ${thing("🪑","silla","silla",549,340)}
  ${thing("🪟","ventana","ventana",210,385)}
  ${thing("🍳","estufa","estufa",549,125)}
  ${thing("🫧","lavadora","lavadora",836,370)}`;
};


const thing = (e, t, es, x, y, sz) => `<g class="obj" data-es="${es}"><text class="emo" x="${x}" y="${y}" style="font-size:${sz||42}px">${e}</text></g>${pill(t, es, x, y + 36)}`;

const kitchen = () => `<rect class="wall" width="${W}" height="290"/><rect class="tile2" y="150" width="840" height="110"/>
  <rect class="shelf" x="40" y="128" width="520" height="10"/>
  <rect class="counter" y="258" width="840" height="26"/><rect class="cab" y="284" width="840" height="176"/>
  <line class="cabline" x1="140" y1="290" x2="140" y2="460"/><line class="cabline" x1="280" y1="290" x2="280" y2="460"/><line class="cabline" x1="420" y1="290" x2="420" y2="460"/>
  <rect class="sink" x="300" y="262" width="110" height="18" rx="6"/>
  <rect class="stove" x="560" y="250" width="180" height="210"/>
  <rect class="fridge" x="850" y="30" width="140" height="430" rx="10"/><line class="cabline" x1="850" y1="170" x2="990" y2="170"/>
  ${thing("🍽️","plato","plato",100,110)}${thing("🥄","cuchara","cuchara",250,110)}${thing("🍴","tenedor","tenedor",400,110)}${thing("🧂","sal","sal",520,110,34)}
  ${thing("🔪","cuchillo","cuchillo",70,240)}${thing("🧅","cebolla","cebolla",190,240)}${thing("🥑","aguacate","aguacate",470,240)}
  ${thing("🍳","sartén","sartén",610,238)}${thing("🍲","olla","olla",700,238)}
  ${pill("fregadero","fregadero",355,330,355,272)}
  ${pill("estufa","estufa",650,400)}
  ${pill("refrigerador","refrigerador",920,110)}
  ${thing("🥛","leche","leche",900,280)}${thing("🧀","queso","queso",900,390,36)}`;

const stadium = () => `<rect class="sky" width="${W}" height="${H}"/>
  ${[0,1,2,3,4].map(i => `<rect class="row" y="${80 + i*26}" width="${W}" height="20"/>`).join("")}
  <rect class="turf" y="215" width="${W}" height="245"/>
  ${[1,2,3,4,5,6,7,8,9].map(i => `<line class="yl" x1="${i*100}" y1="215" x2="${i*100 - 60}" y2="460"/>`).join("")}
  <rect class="board" x="400" y="8" width="200" height="66" rx="6"/><text class="boardt" x="500" y="52">ND 21 · 17</text>
  ${pill("marcador","marcador",500,96,500,74)}
  ${pill("gradas","gradas",130,150)}
  ${thing("🗣️","afición","afición",330,150,34)}
  ${thing("🙋","sección estudiantil","sección estudiantil",800,150,34)}
  ${thing("🎺","banda de marcha","banda de marcha",200,300)}
  ${thing("🧑‍⚖️","árbitro","árbitro",500,280)}
  ${thing("🐾","mascota","mascota",780,300)}
  ${thing("📣","porristas","porristas",420,390)}
  ${thing("🏈","balón","balón",640,400,34)}`;

const table = () => `<rect class="floor" width="${W}" height="${H}"/>
  <circle class="tabletop" cx="500" cy="235" r="200"/>
  ${thing("🍽️","plato","plato",500,250,70)}<g class="obj" data-es="tacos"><text class="emo" x="500" y="236" style="font-size:34px">🌮</text></g>
  ${thing("🍴","tenedor","tenedor",355,240)}${thing("🔪","cuchillo","cuchillo",645,240)}
  ${thing("🥄","cuchara","cuchara",600,360,36)}${thing("🧻","servilleta","servilleta",395,360,36)}
  ${thing("🥤","vaso","vaso",640,110,38)}${thing("🍷","copa","copa",540,80,34)}${thing("🫙","salsa","salsa",390,105,36)}
  ${thing("📖","menú","menú",110,140)}${thing("🧑‍🍳","mesero","mesero",890,130,56)}
  ${thing("🧾","cuenta","cuenta",860,330)}${thing("💵","propina","propina",120,350)}`;

const desk = () => `<rect class="wall" width="${W}" height="300"/><rect class="desktop" y="290" width="${W}" height="170"/>
  <rect class="mon" x="330" y="30" width="340" height="200" rx="10"/><rect class="scr" x="345" y="45" width="310" height="170"/>
  ${[40,80,60,110,95,140].map((h,i) => `<rect class="bar" x="${370 + i*46}" y="${200 - h}" width="30" height="${h}"/>`).join("")}
  <rect class="stand" x="485" y="230" width="30" height="60"/>
  ${pill("hoja de cálculo","hoja de cálculo",500,95)}
  ${pill("monitor","monitor",600,262,560,232)}
  ${thing("💻","laptop","laptop",170,330,48)}${thing("☕","taza","taza",830,330)}
  ${thing("📄","reporte","reporte",340,395,36)}${thing("🧾","factura","factura",500,395,36)}${thing("⏰","fecha límite","fecha límite",680,395,36)}
  ${thing("📈","presupuesto","presupuesto",120,110)}${thing("📧","correo","correo",860,110)}`;

const controller = () => `<rect class="floor dark" width="${W}" height="${H}"/>
  <rect class="tv" x="300" y="14" width="400" height="190" rx="10"/><rect class="tvscr" x="314" y="26" width="372" height="166"/>
  ${thing("👾","jefe final","jefe final",500,110,50)}${thing("❤️","vida","vida",360,70,26)}
  ${pill("pantalla","pantalla",770,60,700,90)}
  <path class="pad" d="M330 270 Q340 235 400 235 L600 235 Q660 235 670 270 L705 400 Q712 440 670 440 Q640 440 620 400 L600 370 L400 370 L380 400 Q360 440 330 440 Q288 440 295 400 Z"/>
  <rect class="trig" x="355" y="216" width="70" height="22" rx="10"/><rect class="trig" x="575" y="216" width="70" height="22" rx="10"/>
  <circle class="stick" cx="420" cy="300" r="26"/><circle class="stick" cx="560" cy="340" r="24"/>
  <rect class="dpad" x="452" y="325" width="14" height="40"/><rect class="dpad" x="439" y="338" width="40" height="14"/>
  <circle class="btn" cx="620" cy="275" r="12"/><circle class="btn" cx="645" cy="300" r="12"/><circle class="btn" cx="595" cy="300" r="12"/><circle class="btn a" cx="620" cy="325" r="12"/>
  ${pill("gatillo","gatillo",800,210,646,226)}
  ${pill("palanca","palanca",200,260,394,300)}
  ${pill("botón","botón",800,330,633,325)}
  ${pill("control","control",500,415)}
  ${thing("🎧","audífonos","audífonos",130,370,44)}
  ${thing("🏆","logro","logro",880,370,34)}`;

window.DIAGRAMS = { football, soccer, basketball, baseball, home, kitchen, stadium, table, desk, controller };
window.drawDiagram = id => window.DIAGRAMS[id] ? `<svg viewBox="0 0 ${W} ${H}" class="dia dia-${id}" role="img" aria-label="Labelled picture. Tap a label to hear it.">${window.DIAGRAMS[id]()}</svg>` : "";
})();
